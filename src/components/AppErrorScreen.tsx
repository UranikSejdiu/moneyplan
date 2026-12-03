import { useMemo, useState } from "react";
import { Pressable, ScrollView, View, useColorScheme, type StyleProp, type ViewStyle } from "react-native";
import { vars } from "nativewind";
import { Text } from "./ui/Typography";
import { getThemeColors, getThemeVariables } from "../constants/theme";

interface AppErrorScreenProps {
  title: string;
  message: string;
  /** Technical detail, shown only when asked for. */
  details?: string;
  actionLabel: string;
  onAction: () => void;
  /** Theme variables when a ThemeProvider is available; otherwise the system scheme is used. */
  themeStyle?: StyleProp<ViewStyle>;
}

/**
 * Full-screen notice for failures that stop the app: startup and render errors.
 * Works without any provider, so the root error boundary can use it too.
 */
export function AppErrorScreen({ title, message, details, actionLabel, onAction, themeStyle }: AppErrorScreenProps) {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const fallbackStyle = useMemo(() => vars(getThemeVariables(getThemeColors(scheme))), [scheme]);
  const [showDetails, setShowDetails] = useState(false);

  return (
    <View className="flex-1 items-center justify-center bg-background px-6" style={themeStyle ?? fallbackStyle}>
      <Text accessibilityRole="header" className="text-center text-lg font-semibold text-foreground">{title}</Text>
      <Text accessibilityLiveRegion="polite" className="mt-2 text-center text-base text-muted-foreground">{message}</Text>
      <Pressable
        onPress={onAction}
        className="mt-6 min-h-12 justify-center rounded-full bg-primary px-6"
        accessibilityRole="button"
      >
        <Text className="text-base font-semibold text-primary-foreground">{actionLabel}</Text>
      </Pressable>
      {details ? (
        <>
          <Pressable
            onPress={() => setShowDetails(value => !value)}
            className="mt-3 min-h-12 justify-center px-4"
            accessibilityRole="button"
            accessibilityState={{ expanded: showDetails }}
          >
            <Text className="text-sm font-medium text-muted-foreground">{showDetails ? "Hide details" : "Show details"}</Text>
          </Pressable>
          {showDetails ? (
            <ScrollView className="mt-1 max-h-40 self-stretch">
              <Text selectable className="text-center text-xs text-muted-foreground">{details}</Text>
            </ScrollView>
          ) : null}
        </>
      ) : null}
    </View>
  );
}
