import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { Fingerprint } from "lucide-react";
import { openSheets } from "@/hooks/use-android-back";
import { lockOn, ScreenLock, shouldLock } from "@/lib/lock";
import { Button } from "./kit";

/** Covers the app until the phone’s owner unlocks it. The screen underneath stays as it was. */
export function AppLock() {
  const [locked, setLocked] = useState(false);
  const asking = useRef(false);
  const covered = useRef(false);
  covered.current = locked;
  const dialog = useRef<HTMLDialogElement>(null);

  const unlock = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      // Phone lock removed since: nothing to ask with, and refusing would shut them out for good.
      if ((await ScreenLock.secure()).secure) await ScreenLock.unlock();
      setLocked(false);
    } catch {
      /* backed out: stays locked, the button asks again */
    } finally {
      asking.current = false;
    }
  }, []);

  useLayoutEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    if (lockOn()) setLocked(true);
    let leftAt: number | null = null;
    const sub = App.addListener("appStateChange", ({ isActive }) => {
      if (!isActive) {
        // The passcode screen itself takes the app away; that isn’t leaving.
        if (!asking.current) leftAt = Date.now();
        return;
      }
      // Came back to a cover that’s already up: ask again, unless we only just asked.
      if (covered.current) {
        if (leftAt !== null) void unlock();
      } else if (lockOn() && shouldLock(leftAt, Date.now())) setLocked(true);
      leftAt = null;
    });
    return () => void sub.then((s) => s.remove());
  }, [unlock]);

  useEffect(() => {
    if (!locked) return;
    // A modal dialog sits above every sheet and toast, and nothing behind it can be touched.
    dialog.current?.showModal();
    const leave = () => void App.minimizeApp();
    openSheets.push(leave); // Android back leaves the app, not the screen behind
    void unlock();
    return () => {
      const i = openSheets.lastIndexOf(leave);
      if (i >= 0) openSheets.splice(i, 1);
    };
  }, [locked, unlock]);

  if (!locked) return null;
  return (
    <dialog
      ref={dialog}
      aria-labelledby="locked-title"
      onCancel={(e) => e.preventDefault()}
      className="fixed inset-0 m-0 flex h-dvh max-h-none w-screen max-w-none flex-col items-center justify-center gap-5 bg-background p-6 text-foreground"
    >
      <span className="pop pop-lav flex h-24 w-24 items-center justify-center" aria-hidden>
        <Fingerprint className="h-12 w-12" />
      </span>
      <h1 id="locked-title" className="text-xl font-bold">
        SplitClub is locked
      </h1>
      <Button onClick={() => void unlock()}>Unlock</Button>
    </dialog>
  );
}
