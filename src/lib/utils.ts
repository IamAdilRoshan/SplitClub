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

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
