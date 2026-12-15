import { useEffect } from "react";
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { jpeg } from "@/components/bill-camera";

/** A picture shared to SplitClub from another app (see ShareInPlugin.java). */
const SharedImage = registerPlugin<{
  addListener(
    event: "image",
    listener: (shared: { path?: string; error?: string }) => void,
  ): Promise<PluginListenerHandle>;
  /** Deletes the copy in the app’s cache. */
  clear(): Promise<void>;
}>("SharedImage");

let waiting: string | null = null;

/** The shared picture as a JPEG data URL, handed out once. Kept here, never in the URL. */
export function takeShared(): string | null {
  const photo = waiting;
  waiting = null;
  return photo;
}

/** A bill photo or payment screenshot shared from another app opens a new bill from it. */
export function useSharedImage() {
  const router = useRouter();
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = SharedImage.addListener("image", async ({ path, error }) => {
      try {
        if (!path) throw new Error(error);
        const file = await fetch(Capacitor.convertFileSrc(`file://${path}`));
        // Turned upright and sized like a photo from the bill camera.
        const picture = await createImageBitmap(await file.blob());
        waiting = jpeg(picture, picture.width, picture.height);
        // A new value each time, so a share while the bill screen is open is noticed too.
        void router.navigate({ to: "/create", search: { shared: String(Date.now()) } });
      } catch {
        toast.error("Couldn’t open that picture. Try another one.");
      } finally {
        // Read into memory now: the copy on disk isn't needed, and may hold names and UPI IDs.
        if (path) void SharedImage.clear().catch(() => {});
      }
    });
    return () => void handle.then((h) => h.remove());
  }, [router]);
}
