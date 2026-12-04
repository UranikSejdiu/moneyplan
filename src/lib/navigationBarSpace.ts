import { useSyncExternalStore } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Shared by MoneyPlan, My Notes, Tasks and Dhikr. Keep the four copies identical.
//
// The navigation bar floats over the tab screens, so content scrolls behind and
// around it. The bar reports its measured height here, and each tab screen adds
// that much space at the end of its scrolling content so the last item can
// scroll clear of the bar.

/** One tab row (52) plus the track's padding (2 × 4) and border (2 × 1), plus 8 below. */
const ESTIMATED_BAR_HEIGHT = 70;
/** Room between the last item and the top of the bar. */
const GAP = 12;

let measuredHeight = 0;
const listeners = new Set<() => void>();

export function setNavigationBarHeight(height: number): void {
  if (Math.abs(height - measuredHeight) < 1) return;
  measuredHeight = height;
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function getMeasuredHeight(): number {
  return measuredHeight;
}

/** Bottom space a tab screen leaves so its content can scroll clear of the floating bar. */
export function useNavigationBarSpace(): number {
  const { bottom } = useSafeAreaInsets();
  const measured = useSyncExternalStore(subscribe, getMeasuredHeight, getMeasuredHeight);
  // Before the first layout, estimate so the first frame does not jump.
  return (measured || ESTIMATED_BAR_HEIGHT + bottom) + GAP;
}
