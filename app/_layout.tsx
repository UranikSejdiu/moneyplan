import { useCallback, useEffect, useRef, useState } from "react";
import { Stack, SplashScreen, useRouter, usePathname } from "expo-router";
import type { ErrorBoundaryProps } from "expo-router";
import { AppErrorScreen } from "../src/components/AppErrorScreen";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { BackHandler, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { AppAlerts } from "../src/components/AppAlerts";
import { useFonts } from "expo-font";
import { KeyboardProvider } from "react-native-keyboard-controller";
import "../global.css";
import { ThemeProvider, useTheme, useThemeVariables } from "../src/lib/theme";
import { initializeAppData } from "../src/lib/bootstrap";
import { ConfirmDialog } from "../src/components/ConfirmDialog";
import { UpdateProvider } from "../src/lib/UpdateContext";

void SplashScreen.preventAutoHideAsync().catch(() => {
  // Already hidden or unsupported — safe to ignore.
});

function RootLayoutInner() {
  const { resolvedTheme } = useTheme();
  const themeVariables = useThemeVariables();
  const router = useRouter();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);
  const [showExitDialog, setShowExitDialog] = useState(false);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (pathnameRef.current.includes("/settings")) return false;
        if (router.canGoBack()) return false;
        setShowExitDialog(true);
        return true;
      }
    );
    return () => subscription.remove();
  }, [router]);

  return (
    <View
      className="flex-1 bg-background"
      style={themeVariables}
    >
      <StatusBar style={resolvedTheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(budget)" />
      </Stack>
      <AppAlerts />
      <ConfirmDialog
        visible={showExitDialog}
        title="Exit app?"
        message="Are you sure you want to leave the app?"
        confirmLabel="Exit"
        cancelLabel="Cancel"
        destructive
        onClose={() => setShowExitDialog(false)}
        onConfirm={() => BackHandler.exitApp()}
      />
    </View>
  );
}

function BootstrapGate() {
  const themeVariables = useThemeVariables();
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await initializeAppData();
        if (!cancelled) setDbReady(true);
      } catch (err) {
        if (!cancelled) {
          setDbError(err instanceof Error ? err.message : String(err));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if ((dbReady) || dbError) {
      void SplashScreen.hideAsync().catch(() => {
        // Already hidden — safe to ignore.
      });
    }
  }, [dbReady, dbError]);

  const retryDb = useCallback(() => {
    setDbError(null);
    setDbReady(false);
    void initializeAppData()
      .then(() => setDbReady(true))
      .catch((err: unknown) => {
        setDbError(err instanceof Error ? err.message : String(err));
      });
  }, []);

  if (dbError) {
    return (
      <AppErrorScreen
        title="Couldn't open your data"
        message="Nothing has been deleted. Try again, and restart the phone if this keeps happening."
        details={dbError}
        actionLabel="Try again"
        onAction={retryDb}
        themeStyle={themeVariables}
      />
    );
  }

  if (!dbReady) return null;

  // Mount the update checker with the screen that displays its launch notice.
  return (
    <UpdateProvider>
      <RootLayoutInner />
    </UpdateProvider>
  );
}

/** Shown instead of closing the app when a screen fails to render. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <AppErrorScreen
      title="Something went wrong"
      message="Your saved data is safe. Try again to go back to the app."
      details={error.message}
      actionLabel="Try again"
      onAction={() => void retry()}
    />
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Urbanist: require("../assets/fonts/Urbanist-Regular.ttf"),
    "Urbanist-Regular": require("../assets/fonts/Urbanist-Regular.ttf"),
    "Urbanist-Medium": require("../assets/fonts/Urbanist-Medium.ttf"),
    "Urbanist-SemiBold": require("../assets/fonts/Urbanist-SemiBold.ttf"),
    "Urbanist-Bold": require("../assets/fonts/Urbanist-Bold.ttf"),
    Uicons: require("../assets/fonts/uicons-regular-rounded.ttf"),
  });

  useEffect(() => {
    if (fontError) {
      // Fall back to system fonts instead of blocking the splash forever.
      console.warn("[fonts] failed to load custom fonts:", fontError);
    }
  }, [fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <SafeAreaProvider>
          <ThemeProvider>
            <BootstrapGate />
          </ThemeProvider>
        </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
