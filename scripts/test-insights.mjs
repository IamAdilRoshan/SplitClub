import assert from "node:assert";
import { recentActivity, usualExpenses } from "../src/lib/insights.ts";

const now = new Date(2026, 11, 3, 10).getTime();
const day = 86_400_000;
const ex = (id, note, amount, daysAgo) => ({ id, note, amount, createdAt: now - daysAgo * day });
const list = [
  ex("1", "Tea", 12, 1),
  ex("2", "tea", 12, 2),
  ex("3", "Tea ", 15, 3),
  ex("4", "Auto", 40, 1),
  ex("5", "Auto", 40, 1),
  ex("6", "Auto", 40, 1), // one day only
  ex("7", "Movie", 200, 40),
  ex("8", "Movie", 200, 41),
  ex("9", "Movie", 200, 42), // too old
];
assert.deepEqual(
  usualExpenses(list, now).map((u) => [u.note, u.amount]),
  [["Tea", 12]],
);
assert.deepEqual(usualExpenses([], now), []);

const bill = {
  code: "AAA111",
  restaurant: "Cafe",
  hostId: "me",
  hostName: "Me",
  createdAt: now,
  upi: "a@b",
  status: "open",
  taxAmount: 0,
  serviceCharge: 0,
  tip: 0,
  items: [{ id: "i", name: "x", price: 100, portions: 1, wholeTable: true }],
  members: {
    me: { name: "Me", joinedAt: now, claims: {} },
    you: { name: "You", joinedAt: now + 1, claims: {}, paid: true },
  },
  memberIds: ["me", "you"],
};
const act = recentActivity([bill], list, "me");
assert.equal(act.length, 5);
assert.ok(
  act.every((a) => !/joined|paid you/.test(a.title)),
  "no joins or payments",
);
console.log("insights ok");
