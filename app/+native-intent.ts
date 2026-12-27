import { currentMonth } from "../src/lib/budget";

/** Turns the long-press shortcuts on the app icon into screens. A fresh stamp lets the same one work twice. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  if (path.includes("shortcut/add-expense")) return `/(budget)/budget?month=${currentMonth()}&addExpense=1`;
  return path;
}
