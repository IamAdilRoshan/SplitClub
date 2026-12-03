import { useEffect } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { toast } from "sonner";
import { PUBLIC_URL } from "@/lib/firebase";

/**
 * The app is sideloaded, so it tells people itself when a newer APK is out. public/version.json
 * on the website holds the newest versionCode and the download link; no link, no notice.
 */
export function useUpdateNotice() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    void (async () => {
      try {
        const res = await fetch(`${PUBLIC_URL}/version.json`, { cache: "no-store" });
        const latest = (await res.json()) as { build?: number; url?: string };
        const { build } = await App.getInfo();
        const url = latest.url;
        if (!url?.startsWith("https://") || !(Number(latest.build) > Number(build))) return;
        toast("A new version of SplitClub is out", {
          duration: Infinity,
          action: { label: "Update", onClick: () => window.open(url, "_blank") },
        });
      } catch {
        /* offline or no version file: say nothing */
      }
    })();
  }, []);
}
