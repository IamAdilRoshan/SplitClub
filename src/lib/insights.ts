import { breakdown, monthLabel, payerOf, startOfMonth } from "./split";
import type { Bill, Expense } from "./types";

/** What I actually consumed on a bill (my share), in rupees. */
export function myShare(bill: Bill, uid: string): number {
  return breakdown(bill).people.find((p) => p.uid === uid)?.total ?? 0;
}

/** Net position on one bill: + they owe me, − I owe whoever paid, 0 settled. */
export function myBalanceOn(bill: Bill, uid: string): number {
  const b = breakdown(bill);
  if (payerOf(bill) === uid) return b.toCollect - b.collected;
  const me = b.people.find((p) => p.uid === uid);
  return me && !me.paid ? -me.total : 0;
}

export type FriendBalance = {
  /** Account id, or `n_<name>` for people added without a phone (they have no account). */
  key: string;
  /** Nickname if you gave one, else their own name. */
  name: string;
  /** The name they use themselves. */
  realName: string;
  /** + they owe me, − I owe them. */
  net: number;
  bills: { code: string; restaurant: string; amount: number; createdAt: number }[];
};

/** Stable id for a person on a bill: their account, or their name if the host added them. */
export function friendKey(bill: Bill, memberId: string, name: string): string {
  return bill.members[memberId]?.offline
    ? `n_${name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")}`
    : memberId;
}

/**
 * People I've shared bills with, one entry per account (so two "Meera"s stay apart and a
 * renamed friend stays one person), with what's still unpaid. `nicknames` are my private labels.
 */
export function friendBalances(
  bills: Bill[],
  uid: string,
  nicknames: Record<string, string> = {},
  added: Record<string, { name: string }> = {},
): FriendBalance[] {
  const map = new Map<string, FriendBalance>();
  const entry = (key: string, name: string, at: number) => {
    let f = map.get(key);
    if (!f) {
      f = { key, name: "", realName: name.trim(), net: 0, bills: [] };
      map.set(key, f);
    }
    // Keep the name from their latest bill.
    if (f.bills.every((x) => x.createdAt <= at)) f.realName = name.trim();
    return f;
  };

  for (const bill of bills) {
    const b = breakdown(bill);
    const payer = payerOf(bill);
    if (payer === uid) {
      for (const p of b.people) {
        if (p.isPayer) continue;
        const f = entry(friendKey(bill, p.uid, p.name), p.name, bill.createdAt);
        const owed = p.paid ? 0 : p.total;
        f.net += owed;
        f.bills.push({
          code: bill.code,
          restaurant: bill.restaurant,
          amount: owed,
          createdAt: bill.createdAt,
        });
      }
    } else {
      const me = b.people.find((p) => p.uid === uid);
      const payerName = bill.members[payer]?.name ?? bill.hostName;
      const f = entry(friendKey(bill, payer, payerName), payerName, bill.createdAt);
      const owe = me && !me.paid ? me.total : 0;
      f.net -= owe;
      f.bills.push({
        code: bill.code,
        restaurant: bill.restaurant,
        amount: -owe,
        createdAt: bill.createdAt,
      });
    }
  }
  // Friends added by hand show up even before you've split anything with them.
  for (const [key, f] of Object.entries(added)) {
    if (key !== uid && !map.has(key))
      map.set(key, { key, name: "", realName: f.name, net: 0, bills: [] });
  }
  for (const f of map.values()) f.name = nicknames[f.key]?.trim() || f.realName;
  // Most recent first: whoever you last shared a bill with is at the top.
  const latest = (f: FriendBalance) => Math.max(0, ...f.bills.map((x) => x.createdAt));
  return [...map.values()].sort((a, b) => latest(b) - latest(a) || a.name.localeCompare(b.name));
}

export function totals(friends: FriendBalance[]) {
  let owedToMe = 0;
  let iOwe = 0;
  for (const f of friends) {
    if (f.net > 0) owedToMe += f.net;
    else iOwe -= f.net;
  }
  return { owedToMe, iOwe };
}

/** My spend (bill shares + personal expenses) between two timestamps. */
export function spendBetween(
  bills: Bill[],
  expenses: Expense[],
  uid: string,
  from: number,
  to: number,
) {
  let total = 0;
  for (const b of bills) if (b.createdAt >= from && b.createdAt < to) total += myShare(b, uid);
  for (const e of expenses) if (e.createdAt >= from && e.createdAt < to) total += e.amount;
  return total;
}

/** Last `n` months of spend, oldest first. */
export function monthlySeries(bills: Bill[], expenses: Expense[], uid: string, n = 6) {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1);
    const from = d.getTime();
    const to = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
    return { label: monthLabel(d), from, amount: spendBetween(bills, expenses, uid, from, to) };
  });
}

export type SpendLine = {
  id: string;
  title: string;
  amount: number;
  createdAt: number;
  kind: "bill" | "expense";
  code?: string;
};

/** Every spend line in a period, biggest first. */
export function spendLines(
  bills: Bill[],
  expenses: Expense[],
  uid: string,
  from: number,
  to: number,
): SpendLine[] {
  const lines: SpendLine[] = [];
  for (const b of bills) {
    if (b.createdAt < from || b.createdAt >= to) continue;
    const amount = myShare(b, uid);
    if (amount > 0)
      lines.push({
        id: b.code,
        title: b.restaurant,
        amount,
        createdAt: b.createdAt,
        kind: "bill",
        code: b.code,
      });
  }
  for (const e of expenses) {
    if (e.createdAt >= from && e.createdAt < to) {
      lines.push({
        id: e.id,
        title: e.note || "Expense",
        amount: e.amount,
        createdAt: e.createdAt,
        kind: "expense",
      });
    }
  }
  return lines.sort((a, b) => b.amount - a.amount);
}

export type Activity = {
  id: string;
  at: number;
  title: string;
  detail: string;
  /** Shown on the right; + money coming to me, − money I spent. */
  amount: number;
  code?: string;
};

/** Latest things that happened: my expenses, bills I hosted or joined, friends joining my tables. */
export function recentActivity(
  bills: Bill[],
  expenses: Expense[],
  uid: string,
  limit = 5,
): Activity[] {
  const out: Activity[] = expenses.map((e) => ({
    id: `e-${e.id}`,
    at: e.createdAt,
    title: e.note || "Expense",
    detail: "Expense",
    amount: -e.amount,
  }));
  for (const bill of bills) {
    const mine = bill.hostId === uid;
    out.push({
      id: `b-${bill.code}`,
      at: mine ? bill.createdAt : (bill.members[uid]?.joinedAt ?? bill.createdAt),
      title: bill.restaurant,
      detail: mine ? "You hosted" : `You joined ${bill.hostName}'s table`,
      amount: -myShare(bill, uid),
      code: bill.code,
    });
    // Friends paying you only makes sense on bills you paid for.
    if (!mine || payerOf(bill) !== uid) continue;
    const people = breakdown(bill).people;
    for (const [id, m] of Object.entries(bill.members)) {
      if (id === uid) continue;
      out.push({
        id: `j-${bill.code}-${id}`,
        at: m.joinedAt,
        // No payment time is stored, so a paid friend shows at their join time.
        title: `${m.name} ${m.paid ? "paid you" : "joined"}`,
        detail: bill.restaurant,
        amount: m.paid ? (people.find((p) => p.uid === id)?.total ?? 0) : 0,
        code: bill.code,
      });
    }
  }
  return out.sort((a, b) => b.at - a.at).slice(0, limit);
}

export function daysLeftInMonth(now = new Date()): number {
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return Math.ceil((end.getTime() - now.getTime()) / 86_400_000);
}

export { startOfMonth };
