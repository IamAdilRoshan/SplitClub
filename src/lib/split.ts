import type { Bill, Item } from "./types";

/** Round to paise (2 decimals). The only rounding money goes through. */
/** The most one amount can be: ₹1 crore. Past it, it’s a typing slip. */
export const MAX_RUPEES = 10_000_000;

export const r2 = (n: number) => Math.round(n * 100) / 100;

/** Paise are shown whenever there are any; `decimals: true` forces them (₹120.00). */
export const inr = (n: number, opts: { decimals?: boolean } = {}) => {
  const d = opts.decimals || r2(n) % 1 !== 0 ? 2 : 0;
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
};

// No 0/O or 1/I. 32 characters in any position: about a billion codes, so guessing one is slow.
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function makeRoomCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => CODE_CHARS[n % 32]).join("");
}

export const isUpi = (s: string) => /^[\w.-]{2,}@[a-z]{2,}$/i.test(s.trim());

export const isRoomCode = (s: string) => /^[A-Z0-9]{6}$/.test(s);

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/**
 * What one person ticked on an item. People write their own claims and the database rules can’t
 * check each one, so only a whole number counts, up to the item’s pieces (1 if it’s shared).
 */
export function claimOf(bill: Bill, item: Item, uid: string): number {
  const n = bill.members[uid]?.claims?.[item.id] ?? 0;
  return Number.isInteger(n) && n > 0 ? Math.min(n, Math.max(1, item.portions)) : 0;
}

/** Portions of an item claimed by everyone. */
export function claimedPortions(bill: Bill, itemId: string): number {
  const item = bill.items.find((i) => i.id === itemId);
  if (!item) return 0;
  return bill.memberIds.reduce((n, id) => n + claimOf(bill, item, id), 0);
}

/** How many more portions `uid` may claim on an item (Infinity for shared items). */
export function portionsLeft(bill: Bill, item: Item, uid: string): number {
  if (item.portions <= 1) return Infinity;
  return item.portions - (claimedPortions(bill, item.id) - claimOf(bill, item, uid));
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
  /** Their part of the bill’s discount. */
  off: number;
  /** GST + service + tip + fees. */
  extras: number;
  /** Whole rupees. Non-hosts are rounded; the host absorbs the rounding. */
  total: number;
  paid: boolean;
  /** True when `total` is the amount recorded at payment, not today’s calculation. */
  frozen: boolean;
};

export type Breakdown = {
  foodTotal: number;
  /** Total GST on the bill (per-item rates plus the general rate). */
  taxTotal: number;
  /** Fees split equally (delivery, packaging, platform). */
  feesTotal: number;
  /** Discount actually applied: never more than the bill. */
  discountTotal: number;
  extras: number;
  grandTotal: number;
  people: PersonShare[];
  unclaimed: number;
  toCollect: number;
  collected: number;
  /** Set when the host alone didn’t pay: who sends what to whom. */
  settle?: Settlement;
};

export type Transfer = { from: string; to: string; amount: number };

export type Settlement = {
  /** What each person put down at the counter. */
  paidIn: Record<string, number>;
  /** + still to receive, − still to send. */
  net: Record<string, number>;
  transfers: Transfer[];
  /** Already confirmed. `ticked` ones are old "Mark paid" ticks. */
  done: (Transfer & { ticked?: boolean })[];
  /** Why there are no transfers yet: something not picked, or payments not matching the total. */
  problem: null | "unclaimed" | "amounts";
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
  // More pieces claimed than exist (only possible by tampering) never adds up past the price.
  const each = item.price / (item.portions > 1 ? Math.max(item.portions, claimed) : claimed);
  const parts: [string, number][] = [];
  for (const id of ids) {
    const n = claimOf(bill, item, id);
    if (n > 0) parts.push([id, each * n]);
  }
  const left = item.portions > 1 ? each * Math.max(0, item.portions - claimed) : 0;
  if (left > 0) parts.push([bill.hostId, left]);
  return { parts, left };
}

/** Who paid the bill: `paidBy` if they’re still at the table, else the host. */
export const payerOf = (bill: Bill): string =>
  bill.paidBy && Object.prototype.hasOwnProperty.call(bill.members, bill.paidBy)
    ? bill.paidBy
    : bill.hostId;

/**
 * The simple case, the host paid alone, is ticked off person by person. Anything else
 * (someone else paid, several paid, or a receipt is already confirmed) is worked out.
 */
export const isShared = (bill: Bill): boolean =>
  Boolean(bill.payments) ||
  payerOf(bill) !== bill.hostId ||
  Object.values(bill.members).some((m) => Object.values(m.got ?? {}).some((n) => n > 0));

/** Where to pay someone on a bill, or "" if they haven’t given a usable UPI ID. */
export function upiOf(bill: Bill, id: string): string {
  const upi = bill.members[id]?.upi || (id === bill.hostId ? bill.upi : "");
  return isUpi(upi) ? upi.trim() : "";
}

/**
 * Turn balances (+ to receive, − to send) into payments. People who match exactly pay each
 * other first; the rest are filled in order, biggest first.
 * shortcut: at most one payment fewer than people involved, not always the true minimum;
 * search for zero-sum groups if a table ever gets big enough to care.
 */
export function matchUp(net: Record<string, number>): Transfer[] {
  const side = (sign: 1 | -1) =>
    Object.entries(net)
      .map(([id, n]) => ({ id, left: n * sign }))
      .filter((p) => p.left > 0)
      .sort((a, b) => b.left - a.left || (a.id < b.id ? -1 : 1));
  const from = side(-1);
  const to = side(1);
  const out: Transfer[] = [];
  const pay = (f: (typeof from)[number], t: (typeof to)[number]) => {
    const amount = Math.min(f.left, t.left);
    out.push({ from: f.id, to: t.id, amount });
    f.left = r2(f.left - amount);
    t.left = r2(t.left - amount);
  };
  for (const f of from) {
    const twin = to.find((t) => t.left === f.left);
    if (twin) pay(f, twin);
  }
  for (const f of from) {
    for (const t of to) if (f.left > 0 && t.left > 0) pay(f, t);
  }
  return out;
}

/** `total` split `n` ways to the paisa; the first few carry what doesn’t divide. */
export function splitEvenly(total: number, n: number): number[] {
  const paise = Math.round(total * 100);
  const each = Math.floor(paise / n);
  return Array.from({ length: n }, (_, i) => (each + (i < paise - each * n ? 1 : 0)) / 100);
}

/** Fill the last untyped "who paid how much" box with whatever is left of the total. */
export function fillAmounts(ids: string[], typed: Record<string, string>, total: number) {
  const amounts: Record<string, number> = {};
  for (const id of ids) amounts[id] = Number(typed[id]) || 0;
  const used = r2(ids.reduce((s, id) => s + amounts[id]!, 0));
  const blank = ids.filter((id) => !typed[id]);
  const auto = blank.length === 1 && used < total ? blank[0]! : null;
  if (auto) amounts[auto] = r2(total - used);
  const left = r2(total - ids.reduce((s, id) => s + amounts[id]!, 0));
  return { amounts, auto, left, ok: left === 0 && ids.every((id) => amounts[id]! > 0) };
}

function settle(bill: Bill, people: PersonShare[], total: number, unclaimed: number): Settlement {
  const payer = payerOf(bill);
  const paidIn: Record<string, number> = {};
  for (const [id, n] of Object.entries(bill.payments ?? { [payer]: total }))
    if (Object.prototype.hasOwnProperty.call(bill.members, id) && n > 0) paidIn[id] = n;

  const net: Record<string, number> = {};
  for (const p of people) net[p.uid] = r2((paidIn[p.uid] ?? 0) - p.total);
  const amounts = r2(Object.values(paidIn).reduce((s, n) => s + n, 0)) !== total;

  const done: Settlement["done"] = [];
  const record = (from: string, to: string, amount: number, ticked?: boolean) => {
    // Written by members themselves, so anything odd is ignored.
    if (
      from === to ||
      !Object.prototype.hasOwnProperty.call(net, from) ||
      !(Number.isFinite(amount) && amount > 0)
    )
      return;
    net[from] = r2(net[from]! + amount);
    net[to] = r2(net[to]! - amount);
    done.push({ from, to, amount, ...(ticked && { ticked }) });
  };
  for (const p of people) {
    const m = bill.members[p.uid];
    for (const [from, amount] of Object.entries(m?.got ?? {})) record(from, p.uid, amount);
    if (m?.paid && p.uid !== payer) record(p.uid, payer, m.paidAmount ?? p.total, true);
  }

  const problem = amounts ? "amounts" : unclaimed >= 0.005 ? "unclaimed" : null;
  return { paidIn, net, done, problem, transfers: problem ? [] : matchUp(net) };
}

/**
 * Who pays what.
 * - Claimed items split by portions claimed; whole-table items split equally.
 * - Unclaimed items and untaken pieces fall to the host (they paid the restaurant).
 * - GST follows each item: an item with its own rate (e.g. 18%) is taxed at that rate on the
 *   share each person had of it; the rest of the bill’s GST spreads over the other items in
 *   proportion to what each person ate of them.
 * - Service charge and tip are shared in proportion to each person’s food.
 * - Delivery, packaging and platform fees are split equally between everyone at the table.
 */
export function breakdown(bill: Bill): Breakdown {
  const payer = payerOf(bill);
  const ids = [payer, ...bill.memberIds.filter((id) => id !== payer)];
  const zero = () => Object.fromEntries(ids.map((id) => [id, 0])) as Record<string, number>;
  const food = zero();
  const ownRateTax = zero(); // tax from items with their own GST rate
  const otherFood = zero(); // food from items that use the bill’s general GST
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

  // The bill’s GST beyond what per-item rates explain is spread over the other items.
  const restTax = restFood > 0 ? Math.max(0, (bill.taxAmount || 0) - explicitTax) : 0;
  const taxTotal = explicitTax + restTax;
  const serviceTip = (bill.serviceCharge || 0) + (bill.tip || 0);
  // Delivery, packaging and platform fees: everyone at the table pays the same.
  const feesTotal = bill.equalFees || 0;
  const feesEach = ids.length > 0 ? feesTotal / ids.length : 0;
  const extras = taxTotal + serviceTip + feesTotal;
  // A discount shrinks every share by the same fraction, so nobody can end up below zero.
  // shortcut: per-item GST rates are still worked out on the price before the discount.
  const gross = foodTotal + extras;
  const asked = Number.isFinite(bill.discount) ? (bill.discount as number) : 0;
  const discountTotal = Math.min(Math.max(0, asked), gross);
  const cut = gross > 0 ? discountTotal / gross : 0;
  const grandTotal = r2(gross - discountTotal);

  const shared = isShared(bill);
  const people: PersonShare[] = ids.map((uid) => {
    const f = food[uid] ?? 0;
    const tax = ownRateTax[uid]! + (restFood > 0 ? (restTax * otherFood[uid]!) / restFood : 0);
    const st = foodTotal > 0 ? (serviceTip * f) / foodTotal : serviceTip / ids.length;
    const e = tax + st + feesEach;
    const isPayer = uid === payer;
    const m = bill.members[uid];
    // Once paid, a share is what they actually paid; the payer absorbs any later change.
    const frozen =
      !shared && !isPayer && m?.paid && typeof m.paidAmount === "number" ? m.paidAmount : null;
    const off = (f + e) * cut;
    const total = frozen ?? r2(f + e - off);
    return {
      uid,
      name: m?.name ?? (uid === bill.hostId ? bill.hostName : "Guest"),
      isPayer,
      food: f,
      tax,
      fees: feesEach,
      off,
      extras: e,
      total,
      // Someone who owes nothing counts as paid, so they never hold a bill open.
      paid: isPayer || Boolean(m?.paid) || total === 0,
      frozen: frozen !== null,
    };
  });

  const others = people.filter((p) => !p.isPayer);
  const host = people[0]!;
  host.total = Math.max(0, r2(grandTotal - others.reduce((s, p) => s + p.total, 0)));

  if (shared) {
    // Rounding can overshoot when the first person owes nothing; shares must add up exactly.
    const over = r2(people.reduce((s, p) => s + p.total, 0) - grandTotal);
    if (over) {
      const top = [...people].sort((a, b) => b.total - a.total)[0]!;
      top.total = r2(top.total - over);
    }
    const s = settle(bill, people, grandTotal, unclaimed);
    for (const p of people) {
      p.isPayer = (s.paidIn[p.uid] ?? 0) > 0;
      p.paid = !s.problem && s.net[p.uid]! >= 0;
    }
    const toCollect = people.reduce((n, p) => n + Math.max(0, (s.paidIn[p.uid] ?? 0) - p.total), 0);
    const waiting = Object.values(s.net).reduce((n, v) => n + Math.max(0, v), 0);
    return {
      foodTotal,
      taxTotal,
      feesTotal,
      discountTotal,
      extras,
      grandTotal,
      people,
      unclaimed,
      toCollect,
      collected: s.problem ? 0 : Math.max(0, toCollect - waiting),
      settle: s,
    };
  }

  return {
    foodTotal,
    taxTotal,
    feesTotal,
    discountTotal,
    extras,
    grandTotal,
    people,
    unclaimed,
    toCollect: others.reduce((s, p) => s + p.total, 0),
    collected: others.filter((p) => p.paid).reduce((s, p) => s + p.total, 0),
  };
}

/**
 * False for a bill that would break a screen. Anyone can put you on a bill, and the database
 * rules can’t look inside each item or person, so a damaged one is left out instead.
 */
export function isSound(bill: Bill): boolean {
  try {
    const text = (v: unknown) => typeof v === "string";
    const maybeText = (v: unknown) => v === undefined || text(v);
    const maybeNum = (v: unknown) => v === undefined || Number.isFinite(v);
    const time = (v: number) => Number.isFinite(v) && !Number.isNaN(new Date(v).getTime());
    // "toString" and friends as an id would be found on every object.
    const id = (v: unknown) => typeof v === "string" && !(v in Object.prototype);
    return (
      [bill.code, bill.restaurant, bill.hostName].every(text) &&
      maybeText(bill.upi) &&
      maybeText(bill.paidBy) &&
      id(bill.hostId) &&
      time(bill.createdAt) &&
      [
        bill.taxAmount,
        bill.serviceCharge,
        bill.tip,
        bill.equalFees,
        bill.discount,
        bill.editedAt,
      ].every(maybeNum) &&
      bill.items.every(
        (i) =>
          text(i.name) && Number.isFinite(i.price) && maybeNum(i.portions) && maybeNum(i.taxRate),
      ) &&
      bill.memberIds.every(id) &&
      Object.entries(bill.members).every(
        ([k, m]) =>
          id(k) && text(m.name) && maybeText(m.upi) && time(m.joinedAt) && maybeNum(m.paidAmount),
      ) &&
      Object.entries(bill.payments ?? {}).every(([k, n]) => id(k) && Number.isFinite(n)) &&
      Number.isFinite(breakdown(bill).grandTotal)
    );
  } catch {
    return false;
  }
}

/** Friendly relative month label, e.g. "Nov". */
export const monthLabel = (d: Date) => d.toLocaleDateString("en-IN", { month: "short" });

export function startOfMonth(d = new Date()): number {
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}
