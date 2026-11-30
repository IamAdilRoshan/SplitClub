import type { Bill, Item } from "./types";

export const inr = (n: number, opts: { decimals?: boolean } = {}) =>
  `₹${n.toLocaleString("en-IN", {
    minimumFractionDigits: opts.decimals ? 2 : 0,
    maximumFractionDigits: opts.decimals ? 2 : 0,
  })}`;

const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const CODE_DIGITS = "23456789";

export function makeRoomCode(): string {
  const pick = (s: string) => s.charAt(Math.floor(Math.random() * s.length));
  return (
    pick(CODE_LETTERS) +
    pick(CODE_LETTERS) +
    pick(CODE_LETTERS) +
    pick(CODE_DIGITS) +
    pick(CODE_DIGITS) +
    pick(CODE_DIGITS)
  );
}

export const isUpi = (s: string) => /^[\w.-]{2,}@[a-z]{2,}$/i.test(s.trim());

export const isRoomCode = (s: string) => /^[A-Z0-9]{6}$/.test(s);

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** Portions of an item claimed by everyone. */
export function claimedPortions(bill: Bill, itemId: string): number {
  let n = 0;
  for (const id of bill.memberIds) n += bill.members[id]?.claims?.[itemId] ?? 0;
  return n;
}

/** How many more portions `uid` may claim on an item (Infinity for shared items). */
export function portionsLeft(bill: Bill, item: Item, uid: string): number {
  if (item.portions <= 1) return Infinity;
  const mine = bill.members[uid]?.claims?.[item.id] ?? 0;
  return item.portions - (claimedPortions(bill, item.id) - mine);
}

export type PersonShare = {
  uid: string;
  name: string;
  isHost: boolean;
  food: number;
  extras: number;
  /** Whole rupees. Non-hosts are rounded; the host absorbs the rounding. */
  total: number;
  paid: boolean;
};

export type Breakdown = {
  foodTotal: number;
  extras: number;
  grandTotal: number;
  people: PersonShare[];
  unclaimed: number;
  toCollect: number;
  collected: number;
};

/**
 * Who pays what.
 * - Claimed items split by portions claimed; whole-table items split equally.
 * - Unclaimed and host-only items fall to the host (they paid the restaurant).
 * - Tax, service and tip are shared in proportion to each person's food.
 */
export function breakdown(bill: Bill): Breakdown {
  const ids = [bill.hostId, ...bill.memberIds.filter((id) => id !== bill.hostId)];
  const food: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
  let foodTotal = 0;
  let unclaimed = 0;

  for (const item of bill.items) {
    foodTotal += item.price;
    if (item.hostOnly) {
      food[bill.hostId]! += item.price;
      continue;
    }
    if (item.wholeTable) {
      for (const id of ids) food[id]! += item.price / ids.length;
      continue;
    }
    const total = claimedPortions(bill, item.id);
    if (total === 0) {
      unclaimed += item.price;
      food[bill.hostId]! += item.price;
      continue;
    }
    for (const id of ids) {
      const n = bill.members[id]?.claims?.[item.id] ?? 0;
      if (n > 0) food[id]! += (item.price * n) / total;
    }
  }

  const extras = (bill.taxAmount || 0) + (bill.serviceCharge || 0) + (bill.tip || 0);
  const grandTotal = Math.round(foodTotal + extras);

  const people: PersonShare[] = ids.map((uid) => {
    const f = food[uid] ?? 0;
    const e = foodTotal > 0 ? (extras * f) / foodTotal : extras / ids.length;
    const isHost = uid === bill.hostId;
    return {
      uid,
      name: bill.members[uid]?.name ?? (isHost ? bill.hostName : "Guest"),
      isHost,
      food: f,
      extras: e,
      total: Math.round(f + e),
      paid: isHost || Boolean(bill.members[uid]?.paid),
    };
  });

  const others = people.filter((p) => !p.isHost);
  const host = people[0]!;
  host.total = Math.max(0, grandTotal - others.reduce((s, p) => s + p.total, 0));

  return {
    foodTotal,
    extras,
    grandTotal,
    people,
    unclaimed,
    toCollect: others.reduce((s, p) => s + p.total, 0),
    collected: others.filter((p) => p.paid).reduce((s, p) => s + p.total, 0),
  };
}

export function shareOf(bill: Bill, uid: string): PersonShare | undefined {
  return breakdown(bill).people.find((p) => p.uid === uid);
}

export function upiLink(upi: string, amount: number, note: string): string {
  const params = new URLSearchParams({
    pa: upi,
    am: amount.toFixed(2),
    cu: "INR",
    tn: note.slice(0, 50),
  });
  return `upi://pay?${params.toString()}`;
}

/** Friendly relative month label, e.g. "Nov". */
export const monthLabel = (d: Date) => d.toLocaleDateString("en-IN", { month: "short" });

export function startOfMonth(d = new Date()): number {
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}
