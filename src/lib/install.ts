import { useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";

/** Chrome’s offer to install the website as an app. Safari has none. */
type Offer = Event & { prompt(): Promise<unknown> };

/** How this browser can install the website: its own window, or steps the person follows. */
type Way = Offer | "iphone" | "android" | null;

let way: Way = null;
const listeners = new Set<() => void>();
const set = (next: Way) => {
  way = next;
  listeners.forEach((l) => l());
};

/** The browsers that need steps. Computers without Chrome’s offer get nothing. */
function steps(): Way {
  const nav = navigator as Navigator & { standalone?: boolean };
  // Opened from the Home Screen: it is installed already.
  if (nav.standalone || window.matchMedia("(display-mode: standalone)").matches) return null;
  // An iPad says it is a Mac, but only iPhone and iPad have both `standalone` and touch.
  if (/iPhone|iPad/.test(nav.userAgent) || ("standalone" in nav && nav.maxTouchPoints > 0))
    return "iphone";
  return /Android/.test(nav.userAgent) ? "android" : null;
}

/** Called once at start: the offer comes early, often before the screen that shows it. */
export function startWebApp() {
  if (Capacitor.isNativePlatform()) return;
  set(steps());
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // our own button instead of Chrome’s bar
    set(e as Offer);
  });
  window.addEventListener("appinstalled", () => set(null));
  // Later, so keeping a copy of the app doesn’t slow down its first opening.
  if (import.meta.env.PROD && "serviceWorker" in navigator)
    setTimeout(() => void navigator.serviceWorker.register("/sw.js").catch(() => {}), 5000);
}

/** Opens Chrome’s install window, or names the steps to show; null when installed or impossible. */
export function useInstall(): (() => void) | "iphone" | "android" | null {
  const now = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => way,
    () => null,
  );
  if (!now || typeof now === "string") return now;
  // An offer works once; after a no, the steps still work.
  return () => void now.prompt().finally(() => way === now && set(steps()));
}
