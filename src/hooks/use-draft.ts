import { useEffect, useState } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { loadDraft, saveDraft } from "@/lib/draft";

/** The draft found when the screen opened, and keeps `value` saved after that (null: nothing). */
export function useDraft<T>(name: string, value: T | null) {
  const json = JSON.stringify(value);
  useEffect(() => {
    saveDraft(name, JSON.parse(json) as T | null);
  }, [name, json]);
}

export function useSavedDraft<T>(name: string): T | undefined {
  return useState(() => loadDraft<T>(name)?.value)[0];
}

/** Today's date, re-checked when the app comes back, so a screen left for days isn't stale. */
export function useToday(): string {
  const [today, setToday] = useState(() => new Date().toDateString());
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") setToday(new Date().toDateString());
    };
    document.addEventListener("visibilitychange", check);
    // The Android app says so itself too.
    const sub = Capacitor.isNativePlatform() ? App.addListener("resume", check) : null;
    return () => {
      document.removeEventListener("visibilitychange", check);
      void sub?.then((s) => s.remove());
    };
  }, []);
  return today;
}
