import { useEffect, useState } from "react";
import { AppState, Linking, Pressable, View } from "react-native";
import { Text } from "./ui/Typography";
import { Button } from "./ui/Button";
import { REMINDER_DAYS, reminderDay, setReminderDay, syncBillReminders } from "../lib/billReminders";

/** Refreshes the reminders when the app opens and when it is left, after any changes. */
export function useBillReminders() {
  useEffect(() => {
    void syncBillReminders();
    const subscription = AppState.addEventListener("change", state => { if (state !== "inactive") void syncBillReminders(); });
    return () => subscription.remove();
  }, []);
}

export function BillReminders({ disabled }: { disabled: boolean }) {
  const [day, setDay] = useState(reminderDay);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<"blocked" | "failed" | null>(null);

  const choose = async (next: number | null) => {
    setBusy(true);
    setProblem(null);
    try {
      if (await setReminderDay(next)) setDay(next);
      else setProblem("blocked");
    } catch {
      setProblem("failed");
    } finally {
      setBusy(false);
    }
  };

  return <View className="gap-3 rounded-[24px] border border-border bg-surface p-4">
    <Text accessibilityRole="header" className="text-base font-semibold text-foreground">Bill reminders</Text>
    <Text className="text-sm text-muted-foreground">Once a month at 10:00, on the day you pick, if bills or loan payments are unpaid.</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel="Reminder day" className="flex-row flex-wrap gap-2">
      {([null, ...REMINDER_DAYS] as const).map(value => {
        const selected = day === value;
        return <Pressable key={value ?? "off"} disabled={disabled || busy} onPress={() => void choose(value)}
          accessibilityRole="radio" accessibilityLabel={value === null ? "Off" : `Day ${value}`}
          accessibilityState={{ checked: selected, disabled: disabled || busy }}
          className={`min-h-[48px] min-w-[52px] items-center justify-center rounded-full border px-3 active:opacity-70 ${selected ? "border-transparent bg-secondary-container" : "border-border bg-background"}`}>
          <Text className={`text-label-large ${selected ? "font-semibold text-on-secondary-container" : "font-medium text-muted-foreground"}`}>{value ?? "Off"}</Text>
        </Pressable>;
      })}
    </View>
    {problem === "blocked" && <>
      <Text accessibilityRole="alert" className="text-sm text-destructive">Notifications are off for Monthly.</Text>
      <Button variant="secondary" label="Open Android settings" onPress={() => { void Linking.openSettings().catch(() => setProblem("failed")); }} />
    </>}
    {problem === "failed" && <Text accessibilityRole="alert" className="text-sm text-destructive">Could not change reminders.</Text>}
  </View>;
}
