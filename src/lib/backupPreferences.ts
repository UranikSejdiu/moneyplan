import { getPreferenceSync, setPreference } from "./preferences";
import { getCurrency, isSupportedCurrency, setCurrency } from "./currency";

export interface BackupPreferences {
  theme?: "light" | "dark";
  haptics?: boolean;
  /** ISO 4217 code used to format amounts. Absent in Hub and older MoneyPlan backups. */
  currency?: string;
  notes?: { viewMode: "grid" | "list"; sort: "updated" | "created" | "title" };
}

export function validateBackupPreferences(value: unknown): BackupPreferences | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid backup preferences");
  const source = value as Record<string, unknown>;
  if (source.theme !== undefined && source.theme !== "light" && source.theme !== "dark") throw new Error("Invalid theme preference");
  if (source.haptics !== undefined && typeof source.haptics !== "boolean") throw new Error("Invalid vibration preference");
  // Any well-formed code is accepted so a backup from a newer version with more
  // currencies still imports; unsupported codes are ignored when applied.
  if (source.currency !== undefined && (typeof source.currency !== "string" || !/^[A-Z]{3}$/.test(source.currency))) throw new Error("Invalid currency preference");
  if (source.notes !== undefined) {
    const notes = source.notes as Record<string, unknown>;
    if (!notes || !["grid", "list"].includes(String(notes.viewMode)) || !["updated", "created", "title"].includes(String(notes.sort))) throw new Error("Invalid Notes preferences");
  }
  return source as BackupPreferences;
}

export async function readBackupPreferences(): Promise<BackupPreferences> {
  const preferences: BackupPreferences = {};
  try {
    const theme = getPreferenceSync("app_theme");
    if (theme === "light" || theme === "dark") preferences.theme = theme;
  } catch { /* Optional preferences must not prevent a record backup. */ }
  try {
    preferences.currency = getCurrency();
  } catch { /* Optional preferences must not prevent a record backup. */ }
  return preferences;
}

/** Record imports are already committed; report preference failures separately. */
export async function applyBackupPreferences(preferences: BackupPreferences | undefined): Promise<boolean> {
  if (!preferences) return true;
  try {
    if (preferences.theme) await setPreference("app_theme", preferences.theme);
    if (isSupportedCurrency(preferences.currency)) await setCurrency(preferences.currency);
    // Accept legacy haptics fields when importing, but this app no longer uses them.
    return true;
  } catch { return false; }
}
