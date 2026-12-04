import type { ComponentType } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Rect } from "react-native-svg";
import type { AppIconProps } from "./AppIcons";
import { Text } from "./ui/Typography";
import { setNavigationBarHeight } from "../lib/navigationBarSpace";
import { useThemeColors } from "../lib/theme";
import { cn } from "../lib/utils";

// Shared by MoneyPlan, My Notes, Tasks and Dhikr. Keep the four copies identical;
// each app only passes its own page gutter.
//
// The bar floats over the screen: only the pill has a background, so content
// stays visible around it. Tab screens leave room for it with
// useNavigationBarSpace().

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

export function NavigationBar({ tabs, activeTabId, onTabPress, gutter = 20 }: NavigationBarProps) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardState((state) => state.isVisible);

  if (keyboardVisible) return null;

  return (
    <View
      // Touches around the pill reach the content behind it.
      pointerEvents="box-none"
      onLayout={(event) => setNavigationBarHeight(event.nativeEvent.layout.height)}
      style={[styles.bar, {
        paddingBottom: insets.bottom + 8,
        paddingLeft: insets.left + gutter,
        paddingRight: insets.right + gutter,
      }]}
    >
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
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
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
