import { registerPlugin } from "@capacitor/core";

/** The Android app lock: a setting kept on this phone, asked with the phone’s own screen lock. */
const KEY = "splitclub:lock";
/** Away this long and it asks again, so a quick hop to a UPI app or for a code doesn’t. */
export const GRACE = 60_000;

export const ScreenLock = registerPlugin<{
  secure(): Promise<{ secure: boolean }>;
  unlock(): Promise<void>;
}>("ScreenLock");

export const lockOn = () => localStorage.getItem(KEY) === "1";
export const saveLock = (on: boolean) =>
  on ? localStorage.setItem(KEY, "1") : localStorage.removeItem(KEY);

/** A clock turned back while away locks too. */
export const shouldLock = (leftAt: number | null, now: number) =>
  leftAt !== null && (now - leftAt >= GRACE || now < leftAt);
