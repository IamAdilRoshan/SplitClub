/**
 * Trip expenses added but not yet confirmed by the server. Firestore keeps and sends the writes
 * itself; this note is so the app can say "not sent yet", and notice one that never arrived.
 */
import type { Bill } from "./types";

export type Queued = {
  code: string;
  trip: string;
  note: string;
  amount: number;
  /** Who shares it, so "Add again" can fill the form back in. */
  sharers: string[];
  at: number;
  /** The server turned it down, or never got it. */
  failed?: boolean;
};

/** A write on a good connection lands well inside this, so it never flashes as "queued". */
export const GRACE = 2500;

export const expenseDraftKey = (uid: string, trip: string) => `trip-expense:${uid}:${trip}`;

const key = (uid: string) => `splitclub:outbox:${uid}`;
const cache = new Map<string, Queued[]>();
const listeners = new Set<() => void>();

export function readOutbox(uid: string): Queued[] {
  let list = cache.get(uid);
  if (!list) {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key(uid)) ?? "[]");
      list = Array.isArray(saved) ? (saved as Queued[]) : [];
    } catch {
      list = []; // no storage or a broken entry
    }
    cache.set(uid, list);
  }
  return list;
}

function write(uid: string, list: Queued[]) {
  cache.set(uid, list);
  try {
    if (list.length) localStorage.setItem(key(uid), JSON.stringify(list));
    else localStorage.removeItem(key(uid));
  } catch {
    // Storage full or blocked: remembered until the app closes.
  }
  listeners.forEach((l) => l());
}

export function onOutbox(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const putQueued = (uid: string, q: Queued) =>
  write(uid, [...readOutbox(uid).filter((x) => x.code !== q.code), q]);

/** Changes one that's still noted; one already sent or dismissed stays gone. */
export function patchQueued(uid: string, code: string, patch: Partial<Queued>) {
  const list = readOutbox(uid);
  if (list.some((x) => x.code === code))
    write(
      uid,
      list.map((x) => (x.code === code ? { ...x, ...patch } : x)),
    );
}

export function dropQueued(uid: string, code: string) {
  const list = readOutbox(uid);
  if (list.some((x) => x.code === code))
    write(
      uid,
      list.filter((x) => x.code !== code),
    );
}

export const forgetOutbox = (uid: string) => write(uid, []);

/** The ones to show as not sent yet. */
export const stillWaiting = (list: Queued[], now: number, online: boolean) =>
  list.filter((q) => !q.failed && (!online || now - q.at >= GRACE));

/** What the server holds for a noted expense. `half`: the bill arrived, its sharers didn't. */
export function arrived(bill: Bill | null, uid: string, trip: string): "sent" | "half" | "lost" {
  if (!bill || bill.hostId !== uid || bill.trip !== trip) return "lost";
  const ticked = Object.values(bill.members).some((m) => Object.keys(m.claims ?? {}).length > 0);
  return bill.memberIds.length === 1 && !ticked ? "half" : "sent";
}
