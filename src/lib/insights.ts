import { breakdown, monthLabel, startOfMonth } from "./split";
import type { Bill, Expense } from "./types";

/** What I actually consumed on a bill (my share), in rupees. */
export function myShare(bill: Bill, uid: string): number {
  return breakdown(bill).people.find((p) => p.uid === uid)?.total ?? 0;
}

/** Net position on one bill: + they owe me, − I owe the host, 0 settled. */
export function myBalanceOn(bill: Bill, uid: string): number {
  const b = breakdown(bill);
  if (bill.hostId === uid) return b.toCollect - b.collected;
  const me = b.people.find((p) => p.uid === uid);
  return me && !me.paid ? -me.total : 0;
}

export type FriendBalance = {
  key: string;
  name: string;
  /** + they owe me, − I owe them. */
  net: number;
  bills: { code: string; restaurant: string; amount: number; createdAt: number }[];
};

/** People I've shared bills with, grouped by name, with what's still unpaid. */
export function friendBalances(bills: Bill[], uid: string): FriendBalance[] {
  const map = new Map<string, FriendBalance>();
  const entry = (name: string) => {
    const key = name.trim().toLowerCase();
    let f = map.get(key);
    if (!f) {
      f = { key, name: name.trim(), net: 0, bills: [] };
      map.set(key, f);
    }
    return f;
  };

  for (const bill of bills) {
    const b = breakdown(bill);
    if (bill.hostId === uid) {
      for (const p of b.people) {
        if (p.isHost) continue;
        const f = entry(p.name);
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
      const f = entry(bill.hostName);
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
  return [...map.values()].sort(
    (a, b) => Math.abs(b.net) - Math.abs(a.net) || a.name.localeCompare(b.name),
  );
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

export function daysLeftInMonth(now = new Date()): number {
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return Math.ceil((end.getTime() - now.getTime()) / 86_400_000);
}

export { startOfMonth };
