import type { ComponentType } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AppIconProps } from "./AppIcons";
import { Text } from "./ui/Typography";
import { setNavigationBarHeight } from "../lib/navigationBarSpace";
import { useThemeColors } from "../lib/theme";
import { cn } from "../lib/utils";

// Shared by MoneyPlan, My Notes, Tasks and Dhikr. Keep the four copies identical.
//
// A flat bar docked to the bottom edge: full width, solid background and a
// hairline on top, so scrolling content disappears cleanly behind it and
// nothing shows through below it. Tab screens leave room for it with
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
}

export function NavigationBar({ tabs, activeTabId, onTabPress }: NavigationBarProps) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardState((state) => state.isVisible);

  if (keyboardVisible) return null;

  return (
    <View
      onLayout={(event) => setNavigationBarHeight(event.nativeEvent.layout.height)}
      style={[styles.bar, {
        backgroundColor: colors.background,
        borderTopColor: colors.border,
        paddingBottom: insets.bottom,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }]}
    >
      <View accessibilityRole="tablist" style={styles.row}>
        {tabs.map(({ id, label, icon: Icon }) => {
          const selected = id === activeTabId;
          // Selection is shown by weight and contrast only, like the icons in
          // most social apps; solid fills stay reserved for actions.
          const color = selected ? colors.foreground : colors.mutedForeground;
          return (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              onPress={() => onTabPress(id)}
              className="active:opacity-60"
              style={styles.tab}
            >
              <Icon size={24} color={color} />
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
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  row: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 480,
    flexDirection: "row",
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
});
