import { useEffect } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useRouter } from "@tanstack/react-router";
import { OLD_URL, PUBLIC_URL } from "@/lib/firebase";
import { billCodeFrom, tripCodeFrom } from "@/lib/links";

let launched = false;

/** A bill link or QR opened by the phone lands on that bill inside the app. */
export function useAppLinks() {
  const router = useRouter();
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const open = (url: string) => {
      const code = billCodeFrom(url, PUBLIC_URL, OLD_URL);
      if (code) void router.navigate({ to: "/bill/$code", params: { code } });
      const trip = tripCodeFrom(url, PUBLIC_URL, OLD_URL);
      if (trip) void router.navigate({ to: "/trips/$code", params: { code: trip } });
    };
    const handle = App.addListener("appUrlOpen", ({ url }) => open(url));
    // A link that started the app from closed. Once per start, so Back doesn't bounce to it.
    if (!launched) {
      launched = true;
      void App.getLaunchUrl().then((l) => l?.url && open(l.url));
    }
    return () => void handle.then((h) => h.remove());
  }, [router]);
}
