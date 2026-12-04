import type { ComponentType } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import type { AppIconProps } from "./AppIcons";
import { Text } from "./ui/Typography";
import { useThemeColors } from "../lib/theme";
import { cn } from "../lib/utils";

// Shared by MoneyPlan, My Notes, Tasks and Dhikr. Keep the four copies identical;
// each app only passes its own page gutter.

export interface NavigationDestination {
  id: string;
  label: string;
  icon: ComponentType<AppIconProps>;
}

interface NavigationBarProps {
  tabs: readonly NavigationDestination[];
  activeTabId: string;
  onTabPress: (tabId: string) => void;
  /** The screen's side margin, so the bar lines up with the content above it. */
  gutter?: number;
}

const FADE_HEIGHT = 28;

export function NavigationBar({ tabs, activeTabId, onTabPress, gutter = 20 }: NavigationBarProps) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardState((state) => state.isVisible);

  if (keyboardVisible) return null;

  return (
    <View
      style={{
        backgroundColor: colors.background,
        paddingTop: 4,
        paddingBottom: insets.bottom + 8,
        paddingLeft: insets.left + gutter,
        paddingRight: insets.right + gutter,
      }}
    >
      {/* Content scrolling toward the bar fades out instead of stopping at a hard edge. */}
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={styles.fade}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="navigation-fade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.background} stopOpacity={0} />
              <Stop offset="1" stopColor={colors.background} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#navigation-fade)" />
        </Svg>
      </View>
      <View
        accessibilityRole="tablist"
        style={[styles.track, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        {tabs.map(({ id, label, icon: Icon }) => {
          const selected = id === activeTabId;
          // Selected uses the same quiet fill as chips and segmented controls;
          // solid primary stays reserved for actions.
          const color = selected ? colors.onSecondaryContainer : colors.mutedForeground;
          return (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              onPress={() => onTabPress(id)}
              className="active:opacity-70"
              style={styles.tab}
            >
              {selected && (
                <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
                  <Svg width="100%" height="100%">
                    <Rect width="100%" height="100%" rx={28} ry={28} fill={colors.secondaryContainer} />
                  </Svg>
                </View>
              )}
              <Icon size={20} color={color} />
              <Text className={cn("text-center text-label-medium", selected ? "font-semibold" : "font-medium")} style={{ color }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fade: {
    position: "absolute",
    left: 0,
    right: 0,
    top: -FADE_HEIGHT,
    height: FADE_HEIGHT,
  },
  track: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 408,
    flexDirection: "row",
    gap: 4,
    padding: 4,
    borderWidth: 1,
    borderRadius: 36,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    paddingVertical: 5,
  },
});
