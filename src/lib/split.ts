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
  /** Paid the bill: the host, or `bill.paidBy`. Everyone else owes them. */
  isPayer: boolean;
  food: number;
  /** Their GST, part of `extras`. */
  tax: number;
  /** Their equal part of delivery/packaging/platform fees, part of `extras`. */
  fees: number;
  /** GST + service + tip + fees. */
  extras: number;
  /** Whole rupees. Non-hosts are rounded; the host absorbs the rounding. */
  total: number;
  paid: boolean;
  /** True when `total` is the amount recorded at payment, not today's calculation. */
  frozen: boolean;
};

export type Breakdown = {
  foodTotal: number;
  /** Total GST on the bill (per-item rates plus the general rate). */
  taxTotal: number;
  /** Fees split equally (delivery, packaging, platform). */
  feesTotal: number;
  extras: number;
  grandTotal: number;
  people: PersonShare[];
  unclaimed: number;
  toCollect: number;
  collected: number;
};

/** Who ate how much of one item, in rupees. Leftovers go to the host. */
function allocate(
  bill: Bill,
  item: Item,
  ids: string[],
): { parts: [string, number][]; left: number } {
  if (item.hostOnly) return { parts: [[bill.hostId, item.price]], left: 0 };
  if (item.wholeTable) return { parts: ids.map((id) => [id, item.price / ids.length]), left: 0 };
  const claimed = claimedPortions(bill, item.id);
  if (claimed === 0) return { parts: [[bill.hostId, item.price]], left: item.price };
  // Fixed pieces: each piece costs price/portions; pieces nobody took fall to the host.
  // Shared items (portions = 1): split equally between everyone who ticked it.
  const each = item.portions > 1 ? item.price / item.portions : item.price / claimed;
  const parts: [string, number][] = [];
  for (const id of ids) {
    const n = bill.members[id]?.claims?.[item.id] ?? 0;
    if (n > 0) parts.push([id, each * n]);
  }
  const left = item.portions > 1 ? each * Math.max(0, item.portions - claimed) : 0;
  if (left > 0) parts.push([bill.hostId, left]);
  return { parts, left };
}

/**
 * Who pays what.
 * - Claimed items split by portions claimed; whole-table items split equally.
 * - Unclaimed items and untaken pieces fall to the host (they paid the restaurant).
 * - GST follows each item: an item with its own rate (e.g. 18%) is taxed at that rate on the
 *   share each person had of it; the rest of the bill's GST spreads over the other items in
 *   proportion to what each person ate of them.
 * - Service charge and tip are shared in proportion to each person's food.
 * - Delivery, packaging and platform fees are split equally between everyone at the table.
 */
/** Who paid the bill: `paidBy` if they're still at the table, else the host. */
export const payerOf = (bill: Bill): string =>
  bill.paidBy && bill.members[bill.paidBy] ? bill.paidBy : bill.hostId;

export function breakdown(bill: Bill): Breakdown {
  const payer = payerOf(bill);
  const ids = [payer, ...bill.memberIds.filter((id) => id !== payer)];
  const zero = () => Object.fromEntries(ids.map((id) => [id, 0])) as Record<string, number>;
  const food = zero();
  const ownRateTax = zero(); // tax from items with their own GST rate
  const otherFood = zero(); // food from items that use the bill's general GST
  let foodTotal = 0;
  let unclaimed = 0;
  let explicitTax = 0;
  let restFood = 0;

  for (const item of bill.items) {
    foodTotal += item.price;
    const { parts, left } = allocate(bill, item, ids);
    unclaimed += left;
    const rate = typeof item.taxRate === "number" ? item.taxRate / 100 : null;
    if (rate !== null) explicitTax += item.price * rate;
    else restFood += item.price;
    for (const [id, amt] of parts) {
      food[id]! += amt;
      if (rate !== null) ownRateTax[id]! += amt * rate;
      else otherFood[id]! += amt;
    }
  }

  // The bill's GST beyond what per-item rates explain is spread over the other items.
  const restTax = restFood > 0 ? Math.max(0, (bill.taxAmount || 0) - explicitTax) : 0;
  const taxTotal = explicitTax + restTax;
  const serviceTip = (bill.serviceCharge || 0) + (bill.tip || 0);
  // Delivery, packaging and platform fees: everyone at the table pays the same.
  const feesTotal = bill.equalFees || 0;
  const feesEach = ids.length > 0 ? feesTotal / ids.length : 0;
  const extras = taxTotal + serviceTip + feesTotal;
  const grandTotal = Math.round(foodTotal + extras);

  const people: PersonShare[] = ids.map((uid) => {
    const f = food[uid] ?? 0;
    const tax = ownRateTax[uid]! + (restFood > 0 ? (restTax * otherFood[uid]!) / restFood : 0);
    const st = foodTotal > 0 ? (serviceTip * f) / foodTotal : serviceTip / ids.length;
    const e = tax + st + feesEach;
    const isPayer = uid === payer;
    const m = bill.members[uid];
    // Once paid, a share is what they actually paid; the payer absorbs any later change.
    const frozen = !isPayer && m?.paid && typeof m.paidAmount === "number" ? m.paidAmount : null;
    const total = frozen ?? Math.round(f + e);
    return {
      uid,
      name: m?.name ?? (uid === bill.hostId ? bill.hostName : "Guest"),
      isPayer,
      food: f,
      tax,
      fees: feesEach,
      extras: e,
      total,
      // Someone who owes nothing counts as paid, so they never hold a bill open.
      paid: isPayer || Boolean(m?.paid) || total === 0,
      frozen: frozen !== null,
    };
  });

  const others = people.filter((p) => !p.isPayer);
  const host = people[0]!;
  host.total = Math.max(0, grandTotal - others.reduce((s, p) => s + p.total, 0));

  return {
    foodTotal,
    taxTotal,
    feesTotal,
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

export function upiLink(upi: string, amount: number, note: string, payeeName: string): string {
  const params = new URLSearchParams({
    pa: upi,
    // Payee name: some UPI apps warn or refuse when it's missing.
    pn: payeeName.slice(0, 40),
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
