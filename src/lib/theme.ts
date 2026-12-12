import { useSyncExternalStore } from "react";

/** "system" follows the phone's setting. Stored per device, not in the profile. */
export type ThemePref = "system" | "dark" | "light";

const KEY = "splitclub-theme";
const COLORS = { dark: "#0b0b0d", light: "#efedf6" };

/**
 * Runs inline in <head> before first paint so the page never flashes the wrong theme.
 * Keep in sync with `resolve`/`apply` below.
 */
export const THEME_BOOT = `try{var p=localStorage.getItem("${KEY}");var t=p==="light"||p==="dark"?p:matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";document.documentElement.dataset["theme"]=t}catch(e){}`;

const listeners = new Set<() => void>();
let chosen: ThemePref | null = null; // wins when storage is blocked

function read(): ThemePref {
  if (chosen) return chosen;
  try {
    const p = localStorage.getItem(KEY);
    return p === "light" || p === "dark" ? p : "system";
  } catch {
    return "system";
  }
}

function resolve(pref: ThemePref): "dark" | "light" {
  if (pref !== "system") return pref;
  return matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

/** The browser and status bar take the theme's colour. */
function paintBar(theme: "dark" | "light") {
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COLORS[theme]);
}

function apply() {
  const theme = resolve(read());
  document.documentElement.dataset["theme"] = theme;
  paintBar(theme);
  listeners.forEach((l) => l());
}

export function setThemePref(pref: ThemePref) {
  chosen = pref;
  try {
    if (pref === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, pref);
  } catch {
    // Private mode: the switch still works until reload.
  }
  apply();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  // The boot script runs before the tag exists, so light mode needs painting here.
  paintBar(resolve(read()));
  const mq = matchMedia("(prefers-color-scheme: light)");
  mq.addEventListener("change", apply);
  return () => {
    listeners.delete(cb);
    mq.removeEventListener("change", apply);
  };
}

/** The saved choice and the theme actually showing. */
export function useTheme() {
  const pref = useSyncExternalStore(subscribe, read, () => "system" as const);
  const theme = useSyncExternalStore(
    subscribe,
    (): "dark" | "light" =>
      document.documentElement.dataset["theme"] === "light" ? "light" : "dark",
    () => "dark" as const,
  );
  return { pref, theme };
}
