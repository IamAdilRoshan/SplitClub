import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

/**
 * Android back button / edge swipe in the app: from any screen it goes to Home, and on Home it
 * closes the app. Without this, Android closes the app from every screen.
 */
export function useAndroidBack() {
  const router = useRouter();
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const sub = App.addListener("backButton", () => {
      if (router.state.location.pathname === "/") void App.exitApp();
      else void router.navigate({ to: "/" });
    });
    return () => void sub.then((s) => s.remove());
  }, [router]);
}
