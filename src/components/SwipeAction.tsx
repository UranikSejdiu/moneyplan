import { useRef, type ComponentType, type ReactNode } from "react";
import { View } from "react-native";
import ReanimatedSwipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { Text } from "./ui/Typography";
import type { AppIconProps } from "./AppIcons";
import { useThemeColors } from "../lib/theme";

/** Hidden until the row moves, so it never shows behind or around a resting row. */
function Reveal({ translation, children }: { translation: SharedValue<number>; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: translation.get() > 0 ? 1 : 0 }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/**
 * Swipe a row to the right to run its main action.
 * A shortcut only: the same action stays reachable from the row's own controls.
 * The row needs a solid background, or the panel shows through it while swiping.
 */
export function SwipeAction({ label, icon: Icon, onSwipe, disabled = false, className = "", children }: {
  label: string;
  icon: ComponentType<AppIconProps>;
  onSwipe: () => void;
  disabled?: boolean;
  /** Margin and corners of the row, so the revealed panel matches it. */
  className?: string;
  children: ReactNode;
}) {
  const colors = useThemeColors();
  const row = useRef<SwipeableMethods>(null);
  return <ReanimatedSwipeable ref={row} enabled={!disabled} overshootLeft={false} leftThreshold={72} dragOffsetFromLeft={24}
    onSwipeableWillOpen={() => { row.current?.close(); onSwipe(); }}
    renderLeftActions={(_, translation) => <Reveal translation={translation}>
      <View accessible={false} importantForAccessibility="no-hide-descendants"
        className={`w-28 flex-1 items-center justify-center gap-1 bg-primary ${className}`}>
        <Icon size={20} color={colors.primaryForeground} />
        <Text className="text-label-medium font-semibold text-primary-foreground">{label}</Text>
      </View>
    </Reveal>}>
    {children}
  </ReanimatedSwipeable>;
}
