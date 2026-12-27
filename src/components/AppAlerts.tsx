import { View, type ViewProps } from "react-native";
import { toast, Toaster } from "sonner-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FadeInUp, FadeOutUp, ReduceMotion } from "react-native-reanimated";
import { useTheme, useThemeColors } from "../lib/theme";
import { CircleCheck, XCircle, Info, CircleHelp } from "./AppIcons";
import { Button } from "./ui/Button";

/** Same alert store and styling in the app and every native modal window. */
function AlertSurface({ toastId: _toastId, style, ...props }: ViewProps & { toastId: string | number }) {
  // Sonner positions its toast absolutely, so the wrapper needs its own width.
  return <View {...props} style={[{ width: "100%", maxWidth: 360 }, style]}
    accessibilityRole="alert" accessibilityLiveRegion="polite" />;
}

export function showUndoAlert(message: string, onUndo: () => void, duration = 8000) {
  const id = toast.success(message, {
    duration,
    action: <Button label="Undo" variant="text" onPress={() => {
      toast.dismiss(id);
      onUndo();
    }} />,
  });
}

export function AppAlerts() {
  const { resolvedTheme } = useTheme();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  return (
      <Toaster
        fullWindowOverlay={false}
        ToastWrapper={AlertSurface}
        position="top-center"
        offset={insets.top + 8}
        positionerStyle={{ width: "auto", left: insets.left + 16, right: insets.right + 16 }}
        theme={resolvedTheme}
        visibleToasts={1}
        duration={1000}
        closeButton={false}
        autoWiggleOnUpdate="never"
        swipeToDismissDirection="up"
        animation={{
          enter: FadeInUp.duration(180).reduceMotion(ReduceMotion.System),
          exit: FadeOutUp.duration(140).reduceMotion(ReduceMotion.System),
        }}
        icons={{
          success: <CircleCheck size={18} color={colors.success} />,
          error: <XCircle size={18} color={colors.destructive} />,
          info: <Info size={18} color={colors.mutedForeground} />,
          warning: <CircleHelp size={18} color={colors.mutedForeground} />,
        }}
        toastOptions={{
          style: {
            marginHorizontal: 0,
            paddingStart: 12,
            paddingEnd: 8,
            paddingVertical: 4,
            minHeight: 52,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surfaceContainerHigh,
            shadowColor: "#000000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.08,
            shadowRadius: 8,
            elevation: 3,
          },
          toastContentStyle: { gap: 8, alignItems: "center" },
          textContainerStyle: { minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8 },
          buttonsStyle: { marginTop: 0, marginStart: "auto", flexWrap: "wrap", gap: 8 },
          titleStyle: { flexGrow: 1, flexShrink: 1, flexBasis: 144, color: colors.foreground, fontSize: 14, lineHeight: 20, fontFamily: "Urbanist-SemiBold", fontWeight: "normal" },
          descriptionStyle: { flexBasis: "100%", color: colors.mutedForeground, fontSize: 13, lineHeight: 18, fontFamily: "Urbanist-Regular", fontWeight: "normal" },
          cancelButtonStyle: { minHeight: 48, minWidth: 48, justifyContent: "center", paddingHorizontal: 12 },
          cancelButtonTextStyle: { color: colors.primary, fontFamily: "Urbanist-SemiBold", fontWeight: "normal" },
        }}
      />
  );
}
