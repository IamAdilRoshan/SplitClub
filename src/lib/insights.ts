import { breakdown, inr, monthLabel, payerOf, startOfMonth } from "./split";
import type { Bill, Expense } from "./types";

/** What I actually consumed on a bill (my share), in rupees. */
export function myShare(bill: Bill, uid: string): number {
  return breakdown(bill).people.find((p) => p.uid === uid)?.total ?? 0;
}

/** Net position on one bill: + they owe me, − I owe whoever paid, 0 settled. */
export function myBalanceOn(bill: Bill, uid: string): number {
  const b = breakdown(bill);
  if (b.settle) return b.settle.problem ? 0 : (b.settle.net[uid] ?? 0);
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
    if (b.settle) {
      // Payers see everyone; the rest see the payers. Amounts come from the payments between us.
      const { paidIn, transfers } = b.settle;
      const with_ = new Set(paidIn[uid] ? bill.memberIds : Object.keys(paidIn));
      for (const t of transfers) {
        if (t.from === uid) with_.add(t.to);
        if (t.to === uid) with_.add(t.from);
      }
      with_.delete(uid);
      for (const id of with_) {
        const name = bill.members[id]?.name ?? "Guest";
        const f = entry(friendKey(bill, id, name), name, bill.createdAt);
        const amount = transfers.reduce(
          (n, t) =>
            n +
            (t.from === id && t.to === uid ? t.amount : 0) -
            (t.from === uid && t.to === id ? t.amount : 0),
          0,
        );
        f.net += amount;
        f.bills.push({
          code: bill.code,
          restaurant: bill.restaurant,
          amount,
          createdAt: bill.createdAt,
        });
      }
    } else if (payer === uid) {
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
  for (const f of map.values()) {
    // Older entries saved a username as the name; people are shown by name, never "@handle".
    f.realName = f.realName.replace(/^@+/, "") || f.realName;
    f.name = nicknames[f.key]?.trim() || f.realName;
  }
  // Most recent first: whoever you last shared a bill with is at the top.
  const latest = (f: FriendBalance) => Math.max(0, ...f.bills.map((x) => x.createdAt));
  return [...map.values()].sort((a, b) => latest(b) - latest(a) || a.name.localeCompare(b.name));
}

/** WhatsApp message listing what they still owe me, in their own name, not my nickname. */
export function reminderLink(friend: FriendBalance, myName: string) {
  const text = [
    `Hi ${friend.realName.split(" ")[0]}! Quick reminder from ${myName || "SplitClub"}:`,
    ...friend.bills.filter((b) => b.amount > 0).map((b) => `• ${b.restaurant}: ${inr(b.amount)}`),
    `Total ${inr(friend.net)}. You can pay from the bill link — thanks!`,
  ].join("\n");
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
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

/** My latest bills (quick splits included) and expenses. Friends joining or paying isn't here. */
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
      detail: mine ? "Your bill" : `${bill.hostName}'s bill`,
      amount: -myShare(bill, uid),
      code: bill.code,
    });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, limit);
}

/**
 * What I usually spend on: a note I've saved on 3 or more different days in the last 30, with
 * the amount I pay for it most often. Nothing is suggested until my own history shows it.
 */
export function usualExpenses(expenses: Expense[], now = Date.now()) {
  const groups = new Map<string, Expense[]>();
  for (const e of expenses) {
    const key = e.note.trim().toLowerCase();
    // Statement rows (st_…) aren't habits I typed, so they never become one-tap suggestions.
    if (!key || e.id.startsWith("st_") || e.createdAt < now - 30 * 86_400_000) continue;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const hour = new Date(now).getHours();
  return [...groups.values()]
    .map((list) => {
      const days = new Set(list.map((e) => new Date(e.createdAt).toDateString())).size;
      const times = new Map<number, number>();
      for (const e of list) times.set(e.amount, (times.get(e.amount) ?? 0) + 1);
      const amount = [...times].sort((a, b) => b[1] - a[1])[0]![0];
      // Habits that happen around this time of day come first.
      const near = list.filter((e) => Math.abs(new Date(e.createdAt).getHours() - hour) <= 2);
      return { note: list[0]!.note.trim(), amount, days, score: days + near.length * 2 };
    })
    .filter((g) => g.days >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
}

/** Days left in the calendar month after today: on 3 December, 28. */
export function daysLeftInMonth(now = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();
}

export { startOfMonth };
