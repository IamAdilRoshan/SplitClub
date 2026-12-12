import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { toast } from "sonner";

/** Close functions of the sheets that are open now, newest last. Back closes the top one. */
export const openSheets: (() => void)[] = [];

let lastHomeBack = 0;

/**
 * Android back button / edge swipe in the app, in this order:
 * 1. an open sheet (+ menu, Add friend…) closes;
 * 2. otherwise go to the previous screen, or Home when there’s nothing behind;
 * 3. on Home, the first back only warns; a second one within 2 seconds closes the app.
 * Without this, Android closes the app from every screen.
 */
export function useAndroidBack() {
  const router = useRouter();
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const sub = App.addListener("backButton", () => {
      const close = openSheets.at(-1);
      if (close) return close();
      if (router.state.location.pathname !== "/") {
        if (router.history.canGoBack()) router.history.back();
        else void router.navigate({ to: "/" });
        return;
      }
      if (Date.now() - lastHomeBack < 2000) return void App.exitApp();
      lastHomeBack = Date.now();
      toast("Swipe back again to close SplitClub", { duration: 2000 });
    });
    return () => void sub.then((s) => s.remove());
  }, [router]);
}
