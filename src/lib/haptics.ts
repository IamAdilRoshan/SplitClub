import { Capacitor, registerPlugin } from "@capacitor/core";

/** tick: something was picked. tap: a big button. success, error: how it turned out. */
export type Feel = "tick" | "tap" | "success" | "error";

const Haptic = registerPlugin<{ play(o: { kind: Feel }): Promise<void> }>("Haptic");

// The website on Android can only switch the motor on and off. iPhones give websites nothing.
const BUZZ: Record<Feel, number | number[]> = {
  tick: 8,
  tap: 14,
  success: [14, 70, 22],
  error: [28, 60, 28, 60, 28],
};

export function haptic(kind: Feel) {
  // Older APKs have no such plugin; a missing buzz is never worth an error.
  if (Capacitor.isNativePlatform()) void Haptic.play({ kind }).catch(() => {});
  else navigator.vibrate?.(BUZZ[kind]);
}

const TAP = "[data-haptic=tap]";
const TICK =
  "[aria-pressed], [aria-checked], [aria-expanded], [type=checkbox], nav[aria-label=Main] a:not([aria-current])";

/** One listener for the whole app: anything that switches, picks or commits is felt as it happens. */
export function startHaptics() {
  document.addEventListener(
    "click",
    (e) => {
      // A label passes its click on to its box, which arrives here by itself.
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest(TAP)) haptic("tap");
      else if (el?.closest(TICK)) haptic("tick");
    },
    true,
  );
}
