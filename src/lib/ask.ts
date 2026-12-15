/**
 * Answers to questions about my own money, worked out on the phone from the same figures the
 * Money screen shows: nothing is sent anywhere. Questions are matched by their words
 * ("most", "food", "last month", "owe"…), so the numbers are always exact.
 * shortcut: keyword matching, not a language model; it answers the kinds of question in
 * SUGGESTED and says so for anything else. Upgrade to a cloud model only on a paid plan,
 * whose terms allow personal data.
 */
import { CATEGORIES, categoryOf, type CategoryId } from "./categories";
import {
  daysLeftInMonth,
  myShare,
  spendBetween,
  spendLines,
  totals,
  type FriendBalance,
  type SpendLine,
} from "./insights";
import { inr, monthLabel } from "./split";
import type { Bill, Expense, TripView } from "./types";

export type AskData = {
  bills: Bill[];
  expenses: Expense[];
  uid: string;
  budget: number;
  friends: FriendBalance[];
  trips: TripView[];
};

type Period = {
  from: number;
  to: number;
  label: string;
  kind: "day" | "week" | "month" | "year" | "days" | "all";
  /** The question named it; otherwise it’s this month by default. */
  said: boolean;
};

const DAY = 86_400_000;
const rupees = (n: number) => inr(Math.round(n));
const dayName = (t: number) =>
  new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Whole names or exact short forms, so "market" isn't March; "may" only as a month ("in May").
const MONTH =
  /\b(january|jan|february|feb|march|mar|april|apr|june|jun|july|jul|august|aug|september|sept?|october|oct|november|nov|december|dec)\b|\b(?:in|of|during|for|last)\s+(may)\b/;
const MONTH_AT = ["ja", "f", "mar", "ap", "may", "jun", "jul", "au", "s", "o", "n", "d"];

/** The time a question is about; this month when it doesn’t say. */
export function periodOf(q: string, now = Date.now()): Period {
  const d = new Date(now);
  const today = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const month = (y: number, m: number) => new Date(y, m, 1).getTime();
  const week = today - ((d.getDay() + 6) % 7) * DAY; // weeks start on Monday
  const p = (from: number, to: number, label: string, kind: Period["kind"]): Period => ({
    from,
    to,
    label,
    kind,
    said: true,
  });
  const days = /\b(?:last|past)\s+(\d{1,3})\s+days?\b/.exec(q);
  if (days) {
    const n = Math.max(1, Number(days[1]));
    return p(today - (n - 1) * DAY, now + 1, `in the last ${n} days`, "days");
  }
  if (/\btoday\b/.test(q)) return p(today, now + 1, "today", "day");
  if (/\byesterday\b/.test(q)) return p(today - DAY, today, "yesterday", "day");
  // "This week vs last week" is about this week, compared with the one before.
  if (/\blast week\b/.test(q) && !/\bthis week\b/.test(q))
    return p(week - 7 * DAY, week, "last week", "week");
  if (/\bweek\b/.test(q)) return p(week, now + 1, "this week", "week");
  if (/\blast month\b/.test(q) && !/\bthis month\b/.test(q))
    return p(
      month(d.getFullYear(), d.getMonth() - 1),
      month(d.getFullYear(), d.getMonth()),
      "last month",
      "month",
    );
  if (/\blast year\b/.test(q) && !/\bthis year\b/.test(q))
    return p(month(d.getFullYear() - 1, 0), month(d.getFullYear(), 0), "last year", "year");
  if (/\byear\b/.test(q)) return p(month(d.getFullYear(), 0), now + 1, "this year", "year");
  if (/\b(ever|all time|in total|overall|altogether)\b/.test(q))
    return p(0, now + 1, "in all", "all");
  const named = MONTH.exec(q);
  if (named) {
    const word = named[1] ?? named[2]!;
    const m = MONTH_AT.findIndex((s) => word.startsWith(s));
    // The latest one: November asked in December is last month, not next year’s.
    const y = m > d.getMonth() ? d.getFullYear() - 1 : d.getFullYear();
    const from = month(y, m);
    const name = new Date(from).toLocaleDateString("en-IN", { month: "long" });
    return p(from, month(y, m + 1), `in ${name}`, "month");
  }
  return {
    ...p(
      month(d.getFullYear(), d.getMonth()),
      month(d.getFullYear(), d.getMonth() + 1),
      "this month",
      "month",
    ),
    said: false,
  };
}

/** The questions it answers, offered as buttons. */
export const SUGGESTED = [
  "Where does my money go?",
  "How much did I spend this month?",
  "What was my biggest spend this month?",
  "This month vs last month",
  "Who owes me money?",
  "How much budget is left?",
];

const CATEGORY_WORDS: [CategoryId, RegExp][] = [
  ["food", /\b(food|eat\w*|restaurants?|meals?|dining|lunch|dinner|breakfast|snacks?)\b/],
  ["groceries", /\b(grocer\w*|vegetables?|supermarket)\b/],
  ["transport", /\b(transport|travel|auto|cab|uber|ola|bus|train|metro)\b/],
  ["fuel", /\b(fuel|petrol|diesel)\b/],
  ["fun", /\b(fun|movies?|entertainment|games?|outings?)\b/],
  ["shopping", /\b(shopping|clothes|amazon|flipkart)\b/],
  ["bills", /\b(rent|electricity|recharge|wifi|subscriptions?|emi)\b/],
];

/** The buttons to offer, plus one for the place I go most, by its own name. */
export function suggestions(data: AskData, now = Date.now()): string[] {
  const shares = spendLines(data.bills, data.expenses, data.uid, 0, now + 1).filter(
    (l) => l.kind === "bill",
  );
  const top = topPlace(shares);
  // A place called "Food Court" would be answered as Food, so it gets no button.
  const plain = top && !CATEGORY_WORDS.some(([, w]) => w.test(` ${top.title.toLowerCase()} `));
  return top && top.times > 1 && plain ? [...SUGGESTED, `How much at ${top.title}?`] : SUGGESTED;
}

/** One reply to one question. */
export function answer(question: string, data: AskData, now = Date.now()): string {
  const q = ` ${question.toLowerCase().replace(/’/g, "'")} `;
  const p = periodOf(q, now);
  const lines = spendLines(data.bills, data.expenses, data.uid, p.from, p.to);

  if (/\b(owe|owes|owed|owing|get back|lent|lend|borrow\w*|settle\w*|dues?|pending)\b/.test(q))
    return owing(data.friends);
  if (/\b(budget|left to spend|left|remaining|afford|per day|daily|can i spend)\b/.test(q))
    return budgetLeft(data, now);
  if (/\b(compare\w*|vs|versus|than|more|less|change|difference)\b/.test(q))
    return compare(data, p, now);
  if (/\b(biggest|largest|most expensive|highest|costliest|max\w*)\b/.test(q))
    return biggest(lines, p);
  if (/\btrips?\b/.test(q)) return tripShares(data);
  const category = CATEGORY_WORDS.find(([, words]) => words.test(q))?.[0];
  if (category) return inCategory(lines, category, p);
  const place = placeAsked(q, data, now);
  if (place) {
    // "How much at Paragon?" means ever, unless it names a time.
    const at = p.said ? p : periodOf(" ever ", now);
    return atPlace(spendLines(data.bills, data.expenses, data.uid, at.from, at.to), place, at);
  }
  if (/\b(most|top|where|which|mostly|go(es)?|went|habits?|breakdown)\b/.test(q))
    return where(lines, p);
  if (/\b(average|avg|typical\w*|normally|usual\w*|per month|a month)\b/.test(q))
    return average(data, now);
  if (/\b(how much|spent|spend\w*|total|expenses?|cost)\b/.test(q)) return total(lines, p);
  return "I can answer questions about your own spending, like the ones below. It’s worked out on your phone from your bills and expenses.";
}

const sum = (ls: SpendLine[]) => ls.reduce((s, l) => s + l.amount, 0);

function total(lines: SpendLine[], p: Period) {
  if (!lines.length) return `Nothing spent ${p.label}.`;
  const shares = lines.filter((l) => l.kind === "bill");
  const own = lines.filter((l) => l.kind === "expense");
  const parts = [
    shares.length && `${rupees(sum(shares))} as your share of ${count(shares.length, "bill")}`,
    own.length && `${rupees(sum(own))} in ${count(own.length, "expense")}`,
  ].filter(Boolean);
  return `You spent ${rupees(sum(lines))} ${p.label}: ${parts.join(" and ")}.`;
}

function where(lines: SpendLine[], p: Period) {
  if (!lines.length) return `Nothing spent ${p.label}.`;
  const byCat = new Map<CategoryId, number>();
  for (const l of lines) byCat.set(categoryOf(l), (byCat.get(categoryOf(l)) ?? 0) + l.amount);
  const cats = [...byCat].sort((a, b) => b[1] - a[1]);
  const [topId, topAmount] = cats[0]!;
  const pct = Math.round((topAmount / sum(lines)) * 100);
  let reply = `${cap(p.label)}, most went on ${CATEGORIES[topId].label}: ${rupees(topAmount)}, ${pct}% of ${rupees(sum(lines))}.`;
  const next = cats.slice(1, 3).map(([id, n]) => `${CATEGORIES[id].label} ${rupees(n)}`);
  if (next.length) reply += ` Then ${next.join(" and ")}.`;
  // Only bills have a real place; an expense note like "Groceries" is not one.
  const place = topPlace(lines.filter((l) => l.kind === "bill"));
  if (place && place.times > 1)
    reply += ` Top place: ${place.title}, ${rupees(place.amount)} over ${count(place.times, "time")}.`;
  if (lines.some((l) => l.kind === "bill")) reply += " Your share of each bill counts as Food.";
  return reply;
}

function biggest(lines: SpendLine[], p: Period) {
  if (!lines.length) return `Nothing spent ${p.label}.`;
  const [top, ...rest] = lines; // biggest first
  let reply = `Biggest spend ${p.label}: ${top!.title} on ${dayName(top!.createdAt)}, ${rupees(top!.amount)}.`;
  const next = rest.slice(0, 2).map((l) => `${l.title} ${rupees(l.amount)}`);
  if (next.length) reply += ` Then ${next.join(" and ")}.`;
  return reply;
}

function inCategory(lines: SpendLine[], id: CategoryId, p: Period) {
  const mine = lines.filter((l) => categoryOf(l) === id);
  const label = CATEGORIES[id].label;
  if (!mine.length) return `Nothing on ${label} ${p.label}.`;
  let reply = `${label} ${p.label}: ${rupees(sum(mine))} over ${count(mine.length, "item")}. Biggest: ${mine[0]!.title}, ${rupees(mine[0]!.amount)}.`;
  if (id === "food" && mine.some((l) => l.kind === "bill"))
    reply += " That includes your share of every bill.";
  return reply;
}

function atPlace(lines: SpendLine[], place: string, p: Period) {
  const mine = lines.filter((l) => l.title.toLowerCase() === place);
  if (!mine.length) return `Nothing at ${cap(place)} ${p.label}.`;
  const last = Math.max(...mine.map((l) => l.createdAt));
  return `${mine[0]!.title} ${p.label}: ${rupees(sum(mine))} over ${count(mine.length, "time")}. Last on ${dayName(last)}.`;
}

/** A place or note from my own spending that the question names. Longest name wins. */
function placeAsked(q: string, data: AskData, now: number) {
  const titles = new Set(
    spendLines(data.bills, data.expenses, data.uid, 0, now + 1).map((l) => l.title.toLowerCase()),
  );
  titles.delete("expense"); // the title of an expense saved without a note
  // Whole words only, so a note called "Auto" isn't found in "automatic".
  const words = (s: string) => ` ${s.replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  const asked = words(q);
  return [...titles]
    .filter((t) => t.length >= 3 && asked.includes(words(t)))
    .sort((a, b) => b.length - a.length)[0];
}

function topPlace(lines: SpendLine[]) {
  const map = new Map<string, { title: string; amount: number; times: number }>();
  for (const l of lines) {
    const k = l.title.toLowerCase();
    const e = map.get(k) ?? { title: l.title, amount: 0, times: 0 };
    e.amount += l.amount;
    e.times += 1;
    map.set(k, e);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount)[0];
}

function compare(data: AskData, p: Period, now: number) {
  if (p.kind === "all")
    return total(spendLines(data.bills, data.expenses, data.uid, p.from, p.to), p);
  // The same stretch of the period before; one still running is compared up to today.
  const end = Math.min(p.to, now + 1);
  const length = end - p.from;
  const d = new Date(p.from);
  const start =
    p.kind === "month"
      ? new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime()
      : p.kind === "year"
        ? new Date(d.getFullYear() - 1, 0, 1).getTime()
        : p.from - length;
  const before = { from: start, to: Math.min(start + length, p.from) };
  const nowSpent = spendBetween(data.bills, data.expenses, data.uid, p.from, end);
  const thenSpent = spendBetween(data.bills, data.expenses, data.uid, before.from, before.to);
  const running = p.to >= now + 1;
  const prior = {
    day: "the day before",
    week: "the week before",
    month: "the month before",
    year: "the year before",
    days: `the ${Math.round(length / DAY)} days before`,
  }[p.kind];
  // A month, week or year under way is set against the same days of the one before.
  const was =
    running && p.kind !== "day" && p.kind !== "days" ? `${cap(prior)}, same days` : cap(prior);
  if (!thenSpent) return `${cap(p.label)}: ${rupees(nowSpent)}. ${was}: nothing.`;
  const diff = nowSpent - thenSpent;
  const pct = Math.round((Math.abs(diff) / thenSpent) * 100);
  const how =
    Math.abs(diff) < 1
      ? "the same"
      : `${rupees(Math.abs(diff))} (${pct}%) ${diff > 0 ? "more" : "less"}`;
  return `${cap(p.label)}${running ? " so far" : ""}: ${rupees(nowSpent)}. ${was}: ${rupees(thenSpent)}. That’s ${how}.`;
}

function budgetLeft(data: AskData, now: number) {
  const d = new Date(now);
  const from = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  // The same sums as the Money screen’s "a day · days left" line, so the two always agree.
  const spent = spendBetween(data.bills, data.expenses, data.uid, from, Infinity);
  const left = data.budget - spent;
  if (left < 0)
    return `You’re ${rupees(-left)} over your ${rupees(data.budget)} budget this month. Spent so far: ${rupees(spent)}.`;
  const days = daysLeftInMonth(d);
  const pace =
    days === 0
      ? "today is the last day of the month"
      : `${inr(Math.floor(left / (days + 1)))} a day, with ${count(days, "day")} left`;
  return `${rupees(left)} left of your ${rupees(data.budget)} budget this month: ${pace}. Spent so far: ${rupees(spent)}.`;
}

function owing(friends: FriendBalance[]) {
  const { owedToMe, iOwe } = totals(friends);
  const list = (fs: FriendBalance[]) =>
    fs
      .slice(0, 4)
      .map((f) => `${f.name || f.realName} ${rupees(Math.abs(f.net))}`)
      .join(", ");
  const theyOwe = friends.filter((f) => f.net >= 1).sort((a, b) => b.net - a.net);
  const iDo = friends.filter((f) => f.net <= -1).sort((a, b) => a.net - b.net);
  const parts: string[] = [];
  if (theyOwe.length)
    parts.push(
      `${theyOwe.length === 1 ? "1 person owes" : `${theyOwe.length} people owe`} you ${rupees(owedToMe)}: ${list(theyOwe)}.`,
    );
  if (iDo.length) parts.push(`You owe ${rupees(iOwe)}: ${list(iDo)}.`);
  return parts.join(" ") || "All settled: nobody owes you, and you owe nobody.";
}

function tripShares(data: AskData) {
  if (!data.trips.length) return "You’re not on any trips yet.";
  const shares = [...data.trips]
    .sort((a, b) => b.trip.createdAt - a.trip.createdAt)
    .slice(0, 4)
    .map((v) => `${v.trip.name} ${rupees(v.bills.reduce((s, b) => s + myShare(b, data.uid), 0))}`);
  return `Your share of each trip: ${shares.join(", ")}.`;
}

function average(data: AskData, now: number) {
  // The six full months before this one; the month under way would pull it down.
  const d = new Date(now);
  const months = Array.from({ length: 6 }, (_, i) => {
    const from = new Date(d.getFullYear(), d.getMonth() - 6 + i, 1);
    const to = new Date(d.getFullYear(), d.getMonth() - 5 + i, 1).getTime();
    return {
      label: monthLabel(from),
      amount: spendBetween(data.bills, data.expenses, data.uid, from.getTime(), to),
    };
  }).filter((m) => m.amount > 0);
  if (!months.length) return "Not enough months yet to work out an average.";
  const avg = months.reduce((s, m) => s + m.amount, 0) / months.length;
  const high = [...months].sort((a, b) => b.amount - a.amount)[0]!;
  return `On average you spend ${rupees(avg)} a month, over ${count(months.length, "month")}. Highest: ${high.label}, ${rupees(high.amount)}.`;
}
