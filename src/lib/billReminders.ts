import * as Notifications from "expo-notifications";
import Storage from "expo-sqlite/kv-store";
import { addMonths, currentMonth, listExpenses, loadBudget } from "./budget";
import { listRepaymentPlans, paidRepaymentIds, repaymentForMonth } from "./repaymentPlans";
import { monthLabel } from "./monthLabel";

// One reminder a month, on a day the user picks, while bills are still unpaid.
const DAY = "bill_reminder_day";
const PREFIX = "bill-reminder-";
const CHANNEL = "bill-reminders";
const HOUR = 10;
/** Scheduled this far ahead, so reminders keep coming if the app stays closed. */
const MONTHS_AHEAD = 6;

// eslint-disable-next-line import/namespace -- the rule cannot follow expo-notifications' re-exports.
const createChannel = () => Notifications.setNotificationChannelAsync(CHANNEL, { name: "Bill reminders", importance: Notifications.AndroidImportance.DEFAULT });

export const REMINDER_DAYS = [1, 5, 10, 15, 20, 25] as const;

export function reminderDay(): number | null {
  const day = Number(Storage.getItemSync(DAY));
  return (REMINDER_DAYS as readonly number[]).includes(day) ? day : null;
}

/** The reminder text for a month, or null when everything in it is already paid. */
async function reminderBody(month: string): Promise<string | null> {
  const [budget, plans, paid] = await Promise.all([loadBudget(month), listRepaymentPlans(), paidRepaymentIds(month)]);
  const expenses = budget ? await listExpenses(budget.id) : [];
  const unpaid = expenses.filter(expense => !expense.paid).length
    + plans.filter(plan => repaymentForMonth(plan, month) > 0 && !paid.has(plan.id)).length;
  if (unpaid > 0) return `${unpaid} unpaid ${unpaid === 1 ? "bill" : "bills"} in ${monthLabel(month)}.`;
  // A month that is not set up yet may still have bills to add.
  return budget ? null : `Check your bills for ${monthLabel(month)}.`;
}

async function schedule(now: Date): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const request of scheduled) {
    if (request.identifier.startsWith(PREFIX)) await Notifications.cancelScheduledNotificationAsync(request.identifier);
  }
  const day = reminderDay();
  if (day === null || !(await Notifications.getPermissionsAsync()).granted) return;
  await createChannel();
  for (let ahead = 0; ahead < MONTHS_AHEAD; ahead++) {
    const month = addMonths(currentMonth(), ahead);
    const [year, number] = month.split("-").map(Number);
    const date = new Date(year, number - 1, day, HOUR);
    if (date <= now) continue;
    const body = await reminderBody(month);
    if (!body) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: `${PREFIX}${month}`,
      content: { title: "Bill reminder", body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
    });
  }
}

let queue: Promise<void> = Promise.resolve();

/** Rebuild the scheduled reminders from the current data. Calls run one at a time and never throw. */
export function syncBillReminders(): Promise<void> {
  queue = queue.then(() => schedule(new Date())).catch(error => { console.warn("[bill reminders]", error); });
  return queue;
}

/** Turn reminders on for a day of the month, or off with null. False means notifications are not allowed. */
export async function setReminderDay(day: number | null): Promise<boolean> {
  if (day !== null) {
    // Android 13 only asks once a channel exists.
    await createChannel();
    if (!(await Notifications.requestPermissionsAsync()).granted) return false;
  }
  Storage.setItemSync(DAY, day === null ? "" : String(day));
  await syncBillReminders();
  return true;
}
