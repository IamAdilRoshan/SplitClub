/**
 * What someone typed, kept on this phone, so a swipe back, a phone call or Android closing the
 * app doesn't lose it. Never put passwords in here.
 */
const KEY = "splitclub:draft:";
const KEEP = 7 * 86_400_000;

export type Draft<T> = { value: T; at: number };

export function loadDraft<T>(name: string, now = Date.now()): Draft<T> | null {
  try {
    const d = JSON.parse(localStorage.getItem(KEY + name) ?? "null") as Draft<T> | null;
    return d && now - d.at < KEEP ? d : null;
  } catch {
    return null; // no storage (server render, private mode) or a broken entry
  }
}

/** On sign-out, so the next person on this phone doesn't see what was typed. */
export function clearDrafts(): void {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(KEY)) localStorage.removeItem(k);
  } catch {
    /* no storage: nothing was kept */
  }
}

export function saveDraft<T>(name: string, value: T | null): void {
  try {
    if (value === null) localStorage.removeItem(KEY + name);
    else localStorage.setItem(KEY + name, JSON.stringify({ value, at: Date.now() }));
  } catch {
    /* storage full or blocked: the form still works, it just isn't kept */
  }
}
