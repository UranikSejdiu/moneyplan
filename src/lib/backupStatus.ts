import { Directory, File } from "expo-file-system";
import Storage from "expo-sqlite/kv-store";

// When the last backup was saved, and the optional weekly copy to a folder the user picks.
const LAST_EXPORT = "backup_last_exported_at";
const FOLDER = "backup_auto_folder";
const FILES = "backup_auto_files";
const AUTO_AT = "backup_auto_exported_at";
const AUTO_ERROR = "backup_auto_error";
const DAY_MS = 24 * 60 * 60 * 1000;
const KEEP = 2;

const read = (key: string) => Storage.getItemSync(key) || null;
const write = (key: string, value: string) => Storage.setItemSync(key, value);

export function recordExport(now = new Date()): void {
  // The backup is already saved, so a preference failure must not report the export as failed.
  try { write(LAST_EXPORT, now.toISOString()); } catch { /* Only the "last exported" line is stale. */ }
}

export function lastExportedLabel(now = new Date()): string {
  const saved = read(LAST_EXPORT);
  const at = saved ? new Date(saved) : null;
  if (!at || Number.isNaN(at.getTime())) return "Never exported";
  const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const days = Math.max(0, Math.round((day(now) - day(at)) / DAY_MS));
  return days === 0 ? "Last exported today" : days === 1 ? "Last exported yesterday" : `Last exported ${days} days ago`;
}

export function autoExportState(): { on: boolean; error: string | null } {
  return { on: read(FOLDER) !== null, error: read(AUTO_ERROR) };
}

export function turnOffAutoExport(): void {
  write(FOLDER, "");
  write(FILES, "");
  write(AUTO_AT, "");
  write(AUTO_ERROR, "");
}

async function saveCopy(folder: string, prefix: string, buildJson: () => Promise<string>, now: Date): Promise<void> {
  const json = await buildJson();
  const name = `${prefix}-auto-${now.toISOString().replace(/[:.]/g, "-")}.json`;
  const file = new Directory(folder).createFile(name, "application/json");
  try {
    file.write(json);
  } catch (error) {
    try { file.delete(); } catch { /* Preserve the write error. */ }
    throw error;
  }
  // Remember our own files by address: a document provider need not put names in it.
  const files = [...JSON.parse(read(FILES) ?? "[]") as string[], file.uri];
  for (const stale of files.splice(0, Math.max(0, files.length - KEEP))) {
    try { new File(stale).delete(); } catch { /* Already moved or deleted by the user. */ }
  }
  write(FILES, JSON.stringify(files));
  write(AUTO_AT, now.toISOString());
  write(AUTO_ERROR, "");
  recordExport(now);
}

/** Pick a folder and save the first copy there. False means the picker was cancelled. */
export async function turnOnAutoExport(prefix: string, buildJson: () => Promise<string>): Promise<boolean> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (error instanceof Error && /cancell?ed/i.test(error.message)) return false;
    throw error;
  }
  turnOffAutoExport();
  await saveCopy(folder.uri, prefix, buildJson, new Date());
  write(FOLDER, folder.uri);
  return true;
}

let running = false;

/** Called when the app opens. Saves a copy if the last one is a week old; never throws. */
export async function runAutoExport(prefix: string, buildJson: () => Promise<string>, now = new Date()): Promise<void> {
  if (running) return;
  running = true;
  try {
    const folder = read(FOLDER);
    const last = read(AUTO_AT);
    if (folder && (!last || now.getTime() - new Date(last).getTime() >= 7 * DAY_MS)) {
      await saveCopy(folder, prefix, buildJson, now);
    }
  } catch {
    try { write(AUTO_ERROR, "The last automatic copy could not be saved. Choose the folder again."); } catch { /* Retried on the next launch. */ }
  } finally {
    running = false;
  }
}
