import { useSyncExternalStore } from "react";
import { getPreferenceSync, setPreference } from "./preferences";

export const DEFAULT_CURRENCY = "EUR";

/** Currencies offered in Settings. Amounts are stored as plain numbers, so switching only changes labels. */
export const SUPPORTED_CURRENCIES = [
  { code: "EUR", name: "Euro" },
  { code: "USD", name: "US dollar" },
  { code: "GBP", name: "British pound" },
  { code: "CHF", name: "Swiss franc" },
  { code: "ALL", name: "Albanian lek" },
  { code: "MKD", name: "Macedonian denar" },
  { code: "RSD", name: "Serbian dinar" },
  { code: "BAM", name: "Bosnia-Herzegovina mark" },
  { code: "TRY", name: "Turkish lira" },
  { code: "PLN", name: "Polish złoty" },
  { code: "CZK", name: "Czech koruna" },
  { code: "HUF", name: "Hungarian forint" },
  { code: "RON", name: "Romanian leu" },
  { code: "SEK", name: "Swedish krona" },
  { code: "NOK", name: "Norwegian krone" },
  { code: "DKK", name: "Danish krone" },
  { code: "CAD", name: "Canadian dollar" },
  { code: "AUD", name: "Australian dollar" },
  { code: "JPY", name: "Japanese yen" },
] as const;

export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number]["code"];

export function isSupportedCurrency(value: unknown): value is CurrencyCode {
  return typeof value === "string" && SUPPORTED_CURRENCIES.some(currency => currency.code === value);
}

let current: CurrencyCode | null = null;
let formatter: Intl.NumberFormat | null = null;
const listeners = new Set<() => void>();

export function getCurrency(): CurrencyCode {
  if (current === null) {
    let stored: string | null = null;
    try { stored = getPreferenceSync("app_currency"); } catch { /* Fall back to the default. */ }
    current = isSupportedCurrency(stored) ? stored : DEFAULT_CURRENCY;
  }
  return current;
}

/** Constructing an Intl formatter is expensive; reuse one until the currency changes. */
export function currencyFormatter(): Intl.NumberFormat {
  formatter ??= new Intl.NumberFormat("en", { style: "currency", currency: getCurrency() });
  return formatter;
}

/** The symbol shown in amount labels, e.g. "€" or "CHF". */
export function currencySymbol(): string {
  return currencyFormatter().format(0).replace(/[\d\s., -]/g, "") || getCurrency();
}

export async function setCurrency(code: CurrencyCode): Promise<void> {
  if (!isSupportedCurrency(code)) throw new Error("Unsupported currency");
  await setPreference("app_currency", code);
  if (code === current) return;
  current = code;
  formatter = null;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Re-renders the caller when the currency preference changes. */
export function useCurrency(): CurrencyCode {
  return useSyncExternalStore(subscribe, getCurrency, getCurrency);
}
