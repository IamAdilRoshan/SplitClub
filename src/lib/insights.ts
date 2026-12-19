import { breakdown, claimOf, inr, matchUp, monthLabel, payerOf, r2, startOfMonth } from "./split";
import type { CategoryId } from "./categories";
import type { Bill, Expense, Profile, TripView } from "./types";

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
  /** `trip` marks a whole trip’s money as one line; `code` is then the trip’s. */
  bills: { code: string; restaurant: string; amount: number; createdAt: number; trip?: boolean }[];
};

/** What one bill leaves each person: + still to receive, − still to send. Sums to zero. */
export function billNet(bill: Bill): Record<string, number> {
  const b = breakdown(bill);
  // Typed payments that don’t add up to the bill can’t be netted until they’re fixed.
  if (b.settle) return b.settle.problem === "amounts" ? {} : b.settle.net;
  const payer = payerOf(bill);
  const net: Record<string, number> = { [payer]: b.toCollect - b.collected };
  for (const p of b.people) if (!p.isPayer) net[p.uid] = p.paid ? 0 : -p.total;
  return net;
}

/** A "Got it" that needs a second look: `counted` false means it’s left out of the totals. */
export type OddReceipt = { to: string; amount: number; counted: boolean };

/**
 * Takes trip "Got it" records off the balances. Anyone can join a trip and write their own, so one
 * from somebody who never put money in for anyone would just move a debt onto them: left out.
 * Receiving more than they put in is counted (an expense may have been changed since) but flagged.
 */
function countReceived(trip: TripView["trip"], bills: Bill[], net: Record<string, number>) {
  const put: Record<string, number> = {};
  const add = (id: string, n: number) => {
    if (n > 0) put[id] = (put[id] ?? 0) + n;
  };
  for (const bill of bills) {
    const b = breakdown(bill);
    const paidIn = b.settle?.paidIn ?? { [payerOf(bill)]: b.grandTotal };
    for (const [id, n] of Object.entries(paidIn))
      add(
        id,
        Math.min(
          n,
          b.people.reduce((s, p) => s + (p.uid === id ? 0 : p.total), 0),
        ),
      );
    if (b.settle) for (const d of b.settle.done) add(d.from, d.amount);
    else for (const p of b.people) if (!p.isPayer && p.paid) add(p.uid, p.total);
  }
  // Written by members themselves, so anything odd is ignored.
  let waiting = Object.entries(trip.members).flatMap(([to, m]) =>
    Object.entries(m.got ?? {})
      .filter(
        ([from, n]) =>
          from !== to &&
          Object.prototype.hasOwnProperty.call(net, from) &&
          Object.prototype.hasOwnProperty.call(net, to) &&
          Number.isFinite(n) &&
          n > 0,
      )
      .map(([from, amount]) => ({ from, to, amount })),
  );
  const received: Record<string, number> = {};
  // Sending trip money is putting money in too, so a refund of it counts: go round until settled.
  for (let more = true; more;) {
    const ready = waiting.filter((r) => put[r.to]);
    waiting = waiting.filter((r) => !put[r.to]);
    for (const r of ready) {
      net[r.from]! += r.amount;
      net[r.to]! -= r.amount;
      add(r.from, r.amount);
      received[r.to] = (received[r.to] ?? 0) + r.amount;
    }
    more = ready.length > 0;
  }
  const odd: OddReceipt[] = waiting.map((r) => ({ to: r.to, amount: r.amount, counted: false }));
  for (const [to, amount] of Object.entries(received))
    if (amount > put[to]! + 1) odd.push({ to, amount, counted: true });
  return odd;
}

/** The whole trip as one ledger: every bill’s balances, less trip money received, then matched. */
export function tripSettle({ trip, bills }: TripView) {
  const net: Record<string, number> = {};
  for (const id of trip.memberIds) net[id] = 0;
  for (const bill of bills)
    for (const [id, n] of Object.entries(billNet(bill))) net[id] = (net[id] ?? 0) + n;
  const odd = countReceived(trip, bills, net);
  for (const id in net) net[id] = r2(net[id]!);
  const transfers = matchUp(net).map((t) => {
    // "I’ve paid" is a running total, so it clears itself once the receiver’s total catches up.
    const said =
      (trip.members[t.from]?.sent?.[t.to] ?? 0) - (trip.members[t.to]?.got?.[t.from] ?? 0);
    return { ...t, said: Number.isFinite(said) && said > 0 ? said : 0 };
  });
  return {
    net,
    transfers,
    odd,
    /** Bills with items nobody has ticked: until then the payer carries them. */
    unpicked: bills.filter((b) => breakdown(b).unclaimed >= 0.5),
    /** Bills whose "who paid" amounts don’t match the total, left out until fixed. */
    broken: bills.filter((b) => breakdown(b).settle?.problem === "amounts"),
  };
}

/**
 * The bills I paid on a trip, newest first, and whether each is cleared. Trip money isn’t paid
 * bill by bill, so what I’m still owed is taken to belong to the newest ones.
 */
export function myTripBills(view: TripView, uid: string) {
  let owed = Math.max(0, tripSettle(view).net[uid] ?? 0);
  return view.bills
    .filter((b) => (billNet(b)[uid] ?? 0) > 0)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((bill) => {
      const cleared = owed <= 0;
      owed -= Math.max(0, billNet(bill)[uid] ?? 0);
      return { bill, cleared };
    });
}

/** Someone’s name on a trip: the room’s, else whatever a bill calls them. */
export function tripName({ trip, bills }: TripView, id: string): string {
  return trip.members[id]?.name ?? bills.find((b) => b.members[id])?.members[id]!.name ?? "Guest";
}

/**
 * Why I can't leave this trip, or null when I can. Leaving takes my entry and payment notes with
 * it, so only someone on none of its expenses may leave; for the trip's maker, leaving means
 * deleting it, which needs them alone on it. `waiting` holds my expenses not sent yet.
 */
export function leaveProblem(
  { trip, bills }: TripView,
  uid: string,
  waiting: ReadonlySet<string> = new Set(),
): string | null {
  const on = new Set(waiting);
  for (const b of bills)
    if (b.hostId === uid || b.memberIds.includes(uid) || b.members[uid]) on.add(b.code);
  const host = trip.hostId === uid;
  const alone = trip.memberIds.every((id) => id === uid);
  const many = on.size === 1 ? "1 expense" : `${on.size} expenses`;
  if (on.size && host && alone) return `Delete its ${many} first, then you can delete the trip.`;
  if (on.size)
    return `You’re on ${many} here, so you stay on the trip to keep everyone’s sums right.`;
  if (host && !alone) return "You made this trip, so you stay on it while friends are on it.";
  return null;
}

/** None of the trip’s money is waiting on me: I owe nothing and am owed nothing there. */
const clearForMe = (view: TripView, uid: string) =>
  tripSettle(view).transfers.every((t) => t.from !== uid && t.to !== uid);

/**
 * A trip I hid from my list. It comes back by itself if money involving me turns up in it
 * again, such as a new expense I share.
 */
export function isHiddenTrip(
  view: TripView,
  uid: string,
  hidden?: Profile["hiddenTrips"],
): boolean {
  return Boolean(hidden?.[view.trip.code]) && clearForMe(view, uid);
}

/** Why I can’t hide this trip yet, or null when I can: only once I’m settled up in it. */
export function hideProblem(
  view: TripView,
  uid: string,
  waiting: ReadonlySet<string> = new Set(),
): string | null {
  if (waiting.size || !clearForMe(view, uid))
    return "Once you’re settled up here, you can hide this trip from your list.";
  return null;
}

/** A typed trip expense is a one-item bill; a scanned or itemised one has more to pick. */
export const isTypedExpense = (bill: Bill) => Boolean(bill.trip) && bill.items.length === 1;

/** A plain amount shared by the ticked people: what the Edit expense sheet can change safely. */
export function canEditExpense(bill: Bill): boolean {
  const item = bill.items[0];
  return (
    isTypedExpense(bill) &&
    !item!.wholeTable &&
    !item!.hostOnly &&
    item!.portions <= 1 &&
    !(bill.taxAmount || bill.serviceCharge || bill.tip || bill.equalFees)
  );
}

export type TripNews = {
  id: string;
  at: number;
  trip: string;
  tripName: string;
  kind: "confirm" | "pick" | "added" | "changed" | "waiting" | "joined";
  title: string;
  detail: string;
  /** The bill it’s about; money confirmations are about the trip. */
  bill?: Bill;
  /** Still asking something of me, so it counts on the bell however old it is. */
  open: boolean;
};

/** What my trips want me to know, newest first. Worked out from the bills; nothing is sent. */
export function tripNews(
  trips: TripView[],
  uid: string,
  hidden?: Profile["hiddenTrips"],
): TripNews[] {
  const out: TripNews[] = [];
  for (const view of trips) {
    if (isHiddenTrip(view, uid, hidden)) continue;
    const { trip, bills } = view;
    const base = { trip: trip.code, tripName: trip.name };
    for (const t of tripSettle(view).transfers)
      if (t.to === uid && t.said > 0)
        out.push({
          ...base,
          id: `c-${trip.code}-${t.from}`,
          at: Date.now(),
          kind: "confirm",
          title: `${tripName(view, t.from)} says they paid you`,
          detail: `${inr(t.said)} · check, then tap Mark received`,
          open: true,
        });
    const mine = trip.members[uid];
    if (mine?.addedBy && mine.addedBy !== uid)
      out.push({
        ...base,
        id: `j-${trip.code}`,
        at: mine.joinedAt,
        kind: "joined",
        title: `${tripName(view, mine.addedBy)} added you to the trip`,
        detail: "Tap to see it",
        open: false,
      });
    for (const bill of bills) {
      const me = bill.members[uid];
      const id = bill.code;
      if (bill.hostId !== uid && me && isTypedExpense(bill)) {
        if (bill.editedAt && bill.editedAt > me.joinedAt)
          out.push({
            ...base,
            id: `${id}-edit`,
            bill,
            at: bill.editedAt,
            kind: "changed",
            title: `${bill.hostName} changed an expense`,
            detail: `${bill.restaurant} · your share ${inr(myShare(bill, uid))}`,
            open: false,
          });
        else if (claimOf(bill, bill.items[0]!, uid))
          out.push({
            ...base,
            id,
            bill,
            at: me.joinedAt,
            kind: "added",
            title: `${bill.hostName} added you`,
            detail: `${bill.restaurant} · your share ${inr(myShare(bill, uid))}`,
            open: false,
          });
      } else if (
        !me &&
        !isTypedExpense(bill) &&
        bill.status === "open" &&
        bill.createdAt >= (trip.members[uid]?.joinedAt ?? Infinity)
      ) {
        out.push({
          ...base,
          id,
          bill,
          at: bill.createdAt,
          kind: "pick",
          title: `${bill.hostName} added a bill`,
          detail: `${bill.restaurant} · pick what you had`,
          // Not everyone ate: it counts until seen, then ages out.
          open: false,
        });
      } else if (bill.hostId === uid && breakdown(bill).unclaimed >= 0.5) {
        out.push({
          ...base,
          id,
          bill,
          at: bill.createdAt,
          kind: "waiting",
          title: "Not everything is picked",
          detail: `${bill.restaurant} · ${inr(r2(breakdown(bill).unclaimed))} still on you`,
          open: false,
        });
      }
    }
  }
  return out.sort((a, b) => b.at - a.at);
}

/** Bills that aren’t netted inside a trip I’m on. */
export function looseBills(bills: Bill[], trips: TripView[]): Bill[] {
  const codes = new Set(trips.map((t) => t.trip.code));
  return bills.filter((b) => !b.trip || !codes.has(b.trip));
}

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
 * People I’ve shared bills with, one entry per account (so two "Meera"s stay apart and a
 * renamed friend stays one person), with what’s still unpaid. `nicknames` are my private labels.
 */
export function friendBalances(
  bills: Bill[],
  uid: string,
  nicknames: Record<string, string> = {},
  added: Record<string, { name: string }> = {},
  trips: TripView[] = [],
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

  // A trip is one ledger: only its fewest-payments plan says who owes whom.
  for (const view of trips) {
    if (view.bills.length === 0) continue;
    const { transfers } = tripSettle(view);
    const at = Math.max(...view.bills.map((b) => b.createdAt));
    const everyone = new Set([...view.trip.memberIds, ...view.bills.flatMap((b) => b.memberIds)]);
    everyone.delete(uid);
    for (const id of everyone) {
      const name = tripName(view, id);
      const on = view.trip.members[id] ? undefined : view.bills.find((b) => b.members[id]);
      const f = entry(on ? friendKey(on, id, name) : id, name, at);
      const amount = transfers.reduce(
        (n, t) =>
          n +
          (t.from === id && t.to === uid ? t.amount : 0) -
          (t.from === uid && t.to === id ? t.amount : 0),
        0,
      );
      f.net += amount;
      f.bills.push({
        code: view.trip.code,
        restaurant: view.trip.name,
        amount,
        createdAt: at,
        trip: true,
      });
    }
  }

  for (const bill of looseBills(bills, trips)) {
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
  // Friends added by hand show up even before you’ve split anything with them.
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
  /** An expense’s hand-picked category. */
  category?: CategoryId;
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
        ...(e.category ? { category: e.category } : {}),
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

/** My latest bills (quick splits included) and expenses. Friends joining or paying isn’t here. */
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
      detail: mine ? "Your bill" : `${bill.hostName}’s bill`,
      amount: -myShare(bill, uid),
      code: bill.code,
    });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, limit);
}

/**
 * What I usually spend on: a note I’ve saved on 3 or more different days in the last 30, with
 * the amount I pay for it most often. Nothing is suggested until my own history shows it.
 */
export function usualExpenses(expenses: Expense[], now = Date.now()) {
  const groups = new Map<string, Expense[]>();
  for (const e of expenses) {
    const key = e.note.trim().toLowerCase();
    // Statement rows (st_…) aren’t habits I typed, so they never become one-tap suggestions.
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
