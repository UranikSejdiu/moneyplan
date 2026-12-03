import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";
import { currencyFormatter } from "./currency";

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["title-large", "body-medium", "label-large", "label-medium"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Formats an amount in the currency chosen in Settings (EUR by default). */
export function formatCurrency(value: number): string {
  return currencyFormatter().format(Number.isFinite(value) ? value : 0);
}

const MONTH_ONLY = /^([1-9]\d{3})-(0[1-9]|1[0-2])$/;
const DAY = /^([1-9]\d{3})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Readable form of a stored YYYY-MM-DD date ("3 Nov 2026"). Month-only dates
 * from older backups show as "Nov 2026"; anything else is returned unchanged.
 */
export function formatDate(value: string): string {
  const day = DAY.exec(value);
  if (day) return `${Number(day[3])} ${SHORT_MONTHS[Number(day[2]) - 1]} ${day[1]}`;
  const month = MONTH_ONLY.exec(value);
  if (month) return `${SHORT_MONTHS[Number(month[2]) - 1]} ${month[1]}`;
  return value;
}

const HSL_RE = /hsl\((\d+),\s*([\d.]+)%,\s*([\d.]+)%\)/;

export function withAlpha(color: string, alpha: number): string {
  if (color.startsWith("#")) {
    const hex = Math.round(alpha * 255).toString(16).padStart(2, "0");
    return color + hex;
  }
  const match = HSL_RE.exec(color);
  if (match) {
    return `hsla(${match[1]}, ${match[2]}%, ${match[3]}%, ${alpha})`;
  }
  return color;
}
