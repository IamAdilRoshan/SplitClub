// Checks the money questions answered on the phone: npx -y tsx scripts/test-ask.mjs
import assert from "node:assert/strict";
import { answer, periodOf } from "../src/lib/ask.ts";

// Monday 14 December 2026, 10:00.
const now = new Date(2026, 11, 14, 10).getTime();
const day = 86_400_000;
const ex = (id, note, amount, at) => ({ id, note, amount, createdAt: at });
// Two people share a ₹600 bill: my share is ₹300.
const bill = (code, restaurant, at, friendPaid = false) => ({
  code,
  restaurant,
  hostId: "me",
  hostName: "Me",
  createdAt: at,
  upi: "me@okhdfcbank",
  status: "open",
  taxAmount: 0,
  serviceCharge: 0,
  tip: 0,
  items: [{ id: "i", name: "Mandi", price: 600, portions: 1, wholeTable: true }],
  members: {
    me: { name: "Me", joinedAt: at, claims: {} },
    ravi: { name: "Ravi", joinedAt: at + 1, claims: {}, paid: friendPaid },
  },
  memberIds: ["me", "ravi"],
});
const dec = (d, h = 12) => new Date(2026, 11, d, h).getTime();
const nov = (d) => new Date(2026, 10, d, 12).getTime();
const data = {
  uid: "me",
  budget: 6000,
  bills: [
    bill("AAA111", "Paragon", dec(2)),
    bill("BBB222", "Paragon", dec(9)),
    bill("CCC333", "Rahmath", nov(20)),
  ],
  expenses: [
    ex("1", "Petrol", 500, dec(3)),
    ex("2", "Auto", 60, dec(13)),
    ex("3", "DMart", 1200, dec(14, 9)),
    ex("4", "Petrol", 400, nov(5)),
    ex("5", "Movie", 250, nov(6)),
  ],
  friends: [
    { key: "ravi", name: "Ravi", realName: "Ravi K", net: 600, bills: [] },
    { key: "sam", name: "", realName: "Sam", net: -150, bills: [] },
    { key: "zed", name: "Zed", realName: "Zed", net: 0, bills: [] },
  ],
  trips: [],
};
const ask = (q) => answer(q, data, now);

// Periods.
assert.equal(periodOf(" how much this month ", now).label, "this month");
assert.equal(periodOf(" last month ", now).from, new Date(2026, 10, 1).getTime());
assert.equal(periodOf(" in november ", now).label, "in November");
assert.equal(periodOf(" at the market ", now).said, false, "market is not March");
assert.equal(periodOf(" may i spend more ", now).said, false, "may as a verb is not May");
assert.equal(
  periodOf(" this week ", now).from,
  new Date(2026, 11, 14).getTime(),
  "weeks start Monday",
);

// December so far: bills 300 + 300, expenses 500 + 60 + 1200 = 2360.
assert.equal(
  ask("How much did I spend this month?"),
  "You spent ₹2,360 this month: ₹600 as your share of 2 bills and ₹1,760 in 3 expenses.",
);
assert.match(
  ask("Where does my money go?"),
  /^This month, most went on Groceries: ₹1,200, 51% of ₹2,360\./,
);
assert.match(ask("Where does my money go?"), /Your share of each bill counts as Food\.$/);
assert.match(
  ask("What was my biggest spend this month?"),
  /^Biggest spend this month: DMart on 14 Dec, ₹1,200\./,
);
assert.match(ask("How much on petrol last month?"), /^Fuel last month: ₹400 over 1 item\./);
assert.equal(ask("How much at Paragon?"), "Paragon in all: ₹600 over 2 times. Last on 9 Dec.");
assert.match(ask("Rahmath in november"), /^Rahmath in November: ₹300 over 1 time\./);
assert.equal(
  ask("Who owes me money?"),
  "1 person owes you ₹600: Ravi ₹600. You owe ₹150: Sam ₹150.",
);
// Budget 6000, spent 2360 → 3640 left; 17 days after today, so ₹3640 / 18 = ₹202 a day.
assert.equal(
  ask("How much budget is left?"),
  "₹3,640 left of your ₹6,000 budget this month: ₹202 a day, with 17 days left. Spent so far: ₹2,360.",
);
// November 1-14: petrol 400 + movie 250 = 650; December so far 2360.
assert.equal(
  ask("This month vs last month"),
  "This month so far: ₹2,360. The month before, same days: ₹650. That’s ₹1,710 (263%) more.",
);
assert.match(ask("Tell me a joke"), /^I can answer questions/);
assert.equal(
  answer("How much today?", { ...data, bills: [], expenses: [] }, now),
  "Nothing spent today.",
);
assert.equal(ask("Which trips?"), "You’re not on any trips yet.");
assert.equal(periodOf(" how much last year ", now).from, new Date(2025, 0, 1).getTime());
assert.equal(ask("How much did I spend last year?"), "Nothing spent last year.");
assert.equal(periodOf(" this year vs last year ", now).label, "this year");

console.log("ask: all passed");

// A button for the place I go most, by name; none when every place is new.
const { suggestions } = await import("../src/lib/ask.ts");
assert.equal(suggestions(data, now).at(-1), "How much at Paragon?");
assert.equal(suggestions({ ...data, bills: data.bills.slice(2) }, now).length, 6);
console.log("ask suggestions: all passed");
