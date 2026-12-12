import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Without this the merger reads "text-title" as a colour and drops the real one.
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ["compact", "body", "title", "display", "amount"] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
