// Data other people can save must never break my screens or my totals.
// Run: npx -y tsx scripts/test-hostile.mjs
import assert from "node:assert";
import { breakdown, isSound, upiOf } from "../src/lib/split.ts";
import {
  friendBalances,
  looseBills,
  myBalanceOn,
  recentActivity,
  spendBetween,
  totals,
  tripNews,
  tripSettle,
} from "../src/lib/insights.ts";

const good = () => ({
  code: "AAA222",
  restaurant: "Cafe",
  upi: "host@upi",
  hostId: "h",
  hostName: "Host",
  createdAt: 1_790_000_000_000,
  status: "open",
  taxAmount: 0,
  serviceCharge: 0,
  tip: 0,
  items: [{ id: "i", name: "Tea", price: 100, portions: 1 }],
  members: {
    h: { name: "Host", joinedAt: 1, claims: {} },
    me: { name: "Me", joinedAt: 2, claims: { i: 1 } },
  },
  memberIds: ["h", "me"],
});

const junk = [null, "5", "x", -1, NaN, Infinity, true, [], [null], {}, { x: "5" }, { toString: 5 }];

/** Every value in the sample, as a path. */
function paths(v, at = []) {
  const out = at.length ? [at] : [];
  if (v && typeof v === "object")
    for (const k of Object.keys(v)) out.push(...paths(v[k], [...at, k]));
  return out;
}
function put(bill, path, value) {
  let o = bill;
  for (const k of path.slice(0, -1)) o = o[k];
  o[path.at(-1)] = value;
  return bill;
}

const extra = [
  ["paidBy"],
  ["payments"],
  ["discount"],
  ["equalFees"],
  ["editedAt"],
  ["trip"],
  ["members", "h", "got"],
  ["members", "h", "sent"],
  ["members", "me", "paidAmount"],
  ["members", "me", "paid"],
  ["items", "0", "taxRate"],
];

/** What the app does with the bills it lets through. */
function screens(bill) {
  const mine = [bill].filter(isSound);
  if (!mine.length) return;
  const b = breakdown(bill);
  const view = {
    trip: {
      code: "TRP222",
      name: "t",
      hostId: "h",
      createdAt: 1,
      memberIds: ["h", "me"],
      members: { h: { name: "Host", joinedAt: 1 }, me: { name: "Me", joinedAt: 1 } },
    },
    bills: mine,
  };
  for (const trips of [[], [view]]) {
    const friends = friendBalances(looseBills(mine, trips), "me", {}, {}, trips);
    const t = totals(friends);
    for (const n of [t.owedToMe, t.iOwe]) assert.ok(Number.isFinite(n), `total ${n}`);
  }
  assert.ok(Number.isFinite(myBalanceOn(bill, "me")), "my balance");
  assert.ok(Number.isFinite(spendBetween(mine, [], "me", 0, Infinity)), "spent");
  for (const a of recentActivity(mine, [], "me")) new Date(a.at ?? 0).toISOString();
  new Date(bill.createdAt).toISOString();
  for (const p of b.people) {
    assert.ok(Number.isFinite(p.total), `share ${p.total}`);
    assert.equal(typeof p.name, "string");
    p.name.trim();
    upiOf(bill, p.uid);
  }
  for (const n of Object.values(tripSettle(view).net)) assert.ok(Number.isFinite(n), `net ${n}`);
  tripNews([view], "me");
}

const broken = new Map();
let tried = 0;
for (const path of [...paths(good()), ...extra])
  for (const value of junk) {
    tried++;
    try {
      screens(put(good(), path, structuredClone(value)));
    } catch (e) {
      const key = path.join(".");
      if (!broken.has(key))
        broken.set(key, `${String(value && JSON.stringify(value))}: ${e.message.split("\n")[0]}`);
    }
  }

// A trip member writes their own money notes; the keys are theirs to choose.
for (const key of ["toString", "constructor", "__proto__", "nobody"]) {
  const got = JSON.parse(`{"${key}": 500}`);
  const view = {
    trip: {
      code: "TRP222",
      name: "t",
      hostId: "h",
      createdAt: 1,
      memberIds: ["h", "me"],
      members: { h: { name: "Host", joinedAt: 1, got }, me: { name: "Me", joinedAt: 1 } },
    },
    bills: [{ ...good(), trip: "TRP222" }],
  };
  tried++;
  try {
    const { net } = tripSettle(view);
    assert.deepEqual(net, { h: 100, me: -100 });
    const b = good();
    b.members.h.got = got;
    assert.equal(
      breakdown(b).people.reduce((s, p) => s + p.total, 0),
      100,
    );
    assert.equal(myBalanceOn(b, "me"), -100);
  } catch (e) {
    broken.set(`got key ${key}`, e.message.split("\n")[0]);
  }
}

assert.ok(isSound(good()), "a normal bill stays");
for (const [k, v] of broken) console.log("BROKEN", k, "→", v);
console.log(`${tried} hostile cases, ${broken.size} fields can break a screen`);
process.exit(broken.size ? 1 : 0);
