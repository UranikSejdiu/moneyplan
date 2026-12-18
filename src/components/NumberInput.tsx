import { TextInput, Text } from "./ui/Typography";
import { useState, useCallback } from "react";
import { View } from "react-native";
import { cn } from "../lib/utils";
import { useThemeColors } from "../lib/theme";
import { parseNumberInput } from "../lib/numberInput";

interface NumberInputProps {
  value: number;
  onChange: (value: number) => void;
  placeholder?: string;
  min?: number;
  max?: number;
  decimals?: number;
  suffix?: string;
  className?: string;
  accessibilityLabel?: string;
  autoFocus?: boolean;
  onBlur?: () => void;
  onSubmitEditing?: () => void;
  onValidityChange?: (valid: boolean) => void;
}

/** Why a typed value is not accepted, or null when it is. Out-of-range values are flagged, never silently changed. */
function numberError(num: number | null, min: number, max: number, decimals: number): string | null {
  if (num === null) return decimals > 0 ? `Invalid number. Use up to ${decimals} decimal places, or 1,200.50 or 1.200,50 for grouped amounts.` : "Invalid number. Use whole numbers only.";
  if (num > max) return `Must be ${max.toLocaleString("en-US")} or less.`;
  if (num < min) return `Must be at least ${min.toLocaleString("en-US")}.`;
  return null;
}

export function NumberInput({
  value,
  onChange,
  placeholder = "0",
  min = -Infinity,
  max = Infinity,
  decimals = 0,
  suffix,
  className,
  accessibilityLabel,
  autoFocus,
  onBlur,
  onSubmitEditing,
  onValidityChange,
}: NumberInputProps) {
  const [text, setText] = useState(value === 0 ? "" : String(value));
  const [isFocused, setIsFocused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invalid = error !== null;
  const colors = useThemeColors();

  const displayText = isFocused || invalid ? text : value === 0 ? "" : String(value);

  const handleFocus = useCallback(() => {
    if (!invalid) setText(value === 0 ? "" : String(value));
    setIsFocused(true);
  }, [invalid, value]);

  const handleChange = useCallback(
    (input: string) => {
      setText(input);
      const num = parseNumberInput(input, decimals);
      const message = numberError(num, min, max, decimals);
      setError(message);
      onValidityChange?.(message === null);
      if (num !== null && message === null) onChange(Number(num.toFixed(decimals)));
    },
    [min, max, decimals, onChange, onValidityChange]
  );

  const handleBlur = useCallback(() => {
    setIsFocused(false);
    const num = parseNumberInput(text, decimals);
    const message = numberError(num, min, max, decimals);
    setError(message);
    onValidityChange?.(message === null);
    if (num === null || message !== null) return;
    onChange(Number(num.toFixed(decimals)));
    setText(Number(num.toFixed(decimals)).toString());
    onBlur?.();
  }, [text, min, max, decimals, onChange, onBlur, onValidityChange]);

  return (
    <View className={className}>
      <View className="flex-row items-center gap-1">
      <TextInput
        autoFocus={autoFocus}
        onSubmitEditing={() => { if (!invalid) onSubmitEditing?.(); }}
        accessibilityLabel={accessibilityLabel}
        value={displayText}
        onChangeText={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        placeholder={placeholder}
        keyboardType="decimal-pad"
        className={cn(
          "min-h-[42px] min-w-0 flex-1 rounded-lg border bg-card px-2.5 py-1 text-base text-foreground",
          invalid ? "border-destructive" : isFocused ? "border-primary" : "border-outline"
        )}
        placeholderTextColor={colors.mutedForeground}
      />
      {suffix && (
        <Text className="text-sm text-muted-foreground">{suffix}</Text>
      )}
      </View>
      {error ? <Text accessibilityRole="alert" className="mt-1 text-xs text-destructive">{error}</Text> : null}
    </View>
  );
}
