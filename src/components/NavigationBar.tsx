import type { ComponentType } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AppIconProps } from "./AppIcons";
import { setNavigationBarHeight } from "../lib/navigationBarSpace";
import { useThemeColors } from "../lib/theme";
import { withAlpha } from "../lib/utils";

// Shared by Monthly, My Notes, Tasks and Dhikr. Keep the four copies identical.
//
// A compact, icon-only pill that floats above the bottom edge, in the style of
// Instagram's newer navigation. It follows the theme: a light grey pill in light
// mode and a dark grey pill in dark mode, never the inverse of the page. The
// selected icon sits on a soft round highlight at full strength; the others are
// muted. Each tab keeps its name for
// screen readers. Tab screens leave room for the pill with useNavigationBarSpace().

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
      // Touches around the pill reach the content behind it.
      pointerEvents="box-none"
      onLayout={(event) => setNavigationBarHeight(event.nativeEvent.layout.height)}
      style={[styles.bar, { paddingBottom: insets.bottom + 12, paddingLeft: insets.left, paddingRight: insets.right }]}
    >
      <View accessibilityRole="tablist" style={[styles.pill, { backgroundColor: colors.surfaceContainerHigh, borderColor: colors.border }]}>
        {tabs.map(({ id, label, icon: Icon }) => {
          const selected = id === activeTabId;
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
              {/* A tint of the text colour, so it is lighter than the pill in dark mode and darker in light mode. */}
              <View style={[styles.highlight, selected && { backgroundColor: withAlpha(colors.foreground, 0.1) }]}>
                <Icon size={selected ? 24 : 22} color={selected ? colors.foreground : colors.mutedForeground} />
              </View>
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
    alignItems: "center",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    // A soft lift so the pill reads as floating over content.
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  tab: {
    width: 72,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
  },
  highlight: {
    width: 60,
    height: 44,
    borderRadius: 999,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
});
