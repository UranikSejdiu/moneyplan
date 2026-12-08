import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useColorScheme } from "react-native";
import { toast } from "sonner-native";
import { colorScheme, vars } from "nativewind";
import { getPreference, getPreferenceSync, setPreference } from "./preferences";
import {
  getThemeColors,
  getThemeVariables,
  type ThemeName,
  type ThemeColors,
} from "../constants/theme";

const THEME_KEY = "app_theme";

/** What the person picked: a fixed theme, or follow the phone. */
export type ThemePreference = ThemeName | "system";

interface ThemeContextValue {
  /** The theme in use now. */
  theme: ThemeName;
  /** The saved choice, which may be "system". */
  preference: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  resolvedTheme: "light" | "dark";
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>(() => {
    try {
      const stored = getPreferenceSync(THEME_KEY);
      if (stored === "light" || stored === "dark" || stored === "system") return stored;
    } catch {
      // Preference storage unavailable — follow the phone.
    }
    return "system";
  });
  const theme: ThemeName = preference === "system" ? (systemScheme === "dark" ? "dark" : "light") : preference;

  // Copy the existing preference into portable storage after mounting.
  useEffect(() => {
    void getPreference(THEME_KEY).catch((err) => {
      console.warn("[theme] failed to migrate preference:", err);
    });
  }, []);
  // Keep NativeWind's dark: variants aligned with the app's saved preference.
  // Pass "system" through: forcing the resolved value calls
  // Appearance.setColorScheme, which overrides the phone's scheme app-wide, so
  // useColorScheme() would never report the real device setting again.
  useEffect(() => {
    colorScheme.set(preference);
  }, [preference]);

  const setTheme = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    void setPreference(THEME_KEY, next).catch((err) => {
      // Non-critical: theme applies in-memory; persist failure only affects restart.
      console.warn("[theme] failed to persist theme:", err);
      toast.error("Theme changed for this session only.");
    });
  }, []);

  const resolvedTheme: "light" | "dark" =
    theme === "light" ? "light" : "dark";

  const value = useMemo(
    () => ({ theme, preference, setTheme, resolvedTheme }),
    [theme, preference, setTheme, resolvedTheme]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within a ThemeProvider.");
  return ctx;
}

export type { ThemeColors } from "../constants/theme";

export function useThemeColors(): ThemeColors {
  const { theme } = useTheme();
  return useMemo(
    () => getThemeColors(theme),
    [theme]
  );
}

export function useThemeVariables() {
  const colors = useThemeColors();
  return useMemo(() => vars(getThemeVariables(colors)), [colors]);
}
