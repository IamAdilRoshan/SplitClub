import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Without this the merger reads "text-title" as a colour and drops the real one.
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ["compact", "body", "title", "display", "amount"] } },
});

/**
 * How much the phone enlarges text (1 = normal). Android grows the letters but not the boxes
 * around them, so the few fixed boxes need to know.
 */
export const textZoom = () =>
  typeof document === "undefined"
    ? 1
    : parseFloat(getComputedStyle(document.body).fontSize) / 16 || 1;

/** A sum short enough for a tiny pill: ₹654, ₹1.3k, ₹12.5L, ₹1.2Cr. */
export const shortInr = (n: number) =>
  n >= 1e7
    ? `₹${(n / 1e7).toFixed(1)}Cr`
    : n >= 1e5
      ? `₹${(n / 1e5).toFixed(1)}L`
      : n >= 1000
        ? `₹${(n / 1000).toFixed(1)}k`
        : `₹${Math.round(n)}`;

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
