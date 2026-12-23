import { useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";

/** Chrome’s offer to install the website as an app. Safari has none. */
type Offer = Event & { prompt(): Promise<unknown> };

let offer: Offer | null = null;
const listeners = new Set<() => void>();
const set = (next: Offer | null) => {
  offer = next;
  listeners.forEach((l) => l());
};

/** Called once at start: the offer comes early, often before the screen that shows it. */
export function startWebApp() {
  if (Capacitor.isNativePlatform()) return;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // our own button instead of Chrome’s bar
    set(e as Offer);
  });
  window.addEventListener("appinstalled", () => set(null));
  // Later, so keeping a copy of the app doesn’t slow down its first opening.
  if (import.meta.env.PROD && "serviceWorker" in navigator)
    setTimeout(() => void navigator.serviceWorker.register("/sw.js").catch(() => {}), 5000);
}

/** Opens Chrome’s install window; null when it can’t (installed already, or another browser). */
export function useInstall(): (() => void) | null {
  const now = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => offer,
    () => null,
  );
  // An offer works once.
  return now && (() => void now.prompt().finally(() => set(null)));
}
