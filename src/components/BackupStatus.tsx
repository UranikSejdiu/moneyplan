import { useEffect, useState } from "react";
import { AppState, View } from "react-native";
import { Text } from "./ui/Typography";
import { Button } from "./ui/Button";
import { autoExportState, lastExportedLabel, turnOffAutoExport } from "../lib/backupStatus";

/** Runs the weekly copy when the app opens or returns to the front. */
export function useAutoExport(run: () => Promise<void>) {
  useEffect(() => {
    void run();
    const subscription = AppState.addEventListener("change", state => { if (state === "active") void run(); });
    return () => subscription.remove();
  }, [run]);
}

export function BackupStatus({ disabled, onTurnOn }: { disabled: boolean; onTurnOn: () => Promise<boolean> }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // Storage is read on every render; this only asks for another one after a change.
  const [, setRevision] = useState(0);
  const { on, error } = autoExportState();

  const toggle = async () => {
    setBusy(true);
    setFailure(null);
    try {
      if (on) turnOffAutoExport();
      else await onTurnOn();
    } catch (caught) {
      setFailure(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
      setRevision(value => value + 1);
    }
  };

  return <View className="gap-2">
    <Text className="text-sm text-muted-foreground">{lastExportedLabel()}</Text>
    {on && <Text className="text-sm text-muted-foreground">Once a week, when you open the app, a copy is saved to your folder. The last two are kept.</Text>}
    <Button variant="secondary" label={on ? "Turn off weekly auto-export" : "Turn on weekly auto-export"} busy={busy} disabled={disabled} onPress={() => void toggle()} />
    {(failure ?? error) && <Text accessibilityRole="alert" className="text-sm text-destructive">{failure ?? error}</Text>}
  </View>;
}
