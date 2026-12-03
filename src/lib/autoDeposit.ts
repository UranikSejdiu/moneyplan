import { currentMonth, loadBudget, loadSavingsGoal } from "./budget";
import { ensureMonthlyAutoDeposit } from "./savings";

let pending: { month: string; promise: Promise<void> } | null = null;

/**
 * Credits this month's savings target once. Screens await this before reading
 * savings totals, so the first screen of a new month never shows last month's
 * balance. Runs once per month; a failure is retried on the next call.
 */
export function ensureCurrentAutoDeposit(): Promise<void> {
  const month = currentMonth();
  if (pending?.month === month) return pending.promise;
  const promise = Promise.all([loadSavingsGoal(), loadBudget(month)]).then(async ([goal, budget]) => {
    const target = budget?.savings_goal ?? goal.goal_amount;
    if (target > 0) await ensureMonthlyAutoDeposit(target);
  });
  pending = { month, promise };
  promise.catch(() => { if (pending?.promise === promise) pending = null; });
  return promise;
}
