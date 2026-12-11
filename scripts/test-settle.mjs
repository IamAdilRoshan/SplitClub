import assert from "node:assert";
import { breakdown, fillAmounts, isSound, matchUp, splitEvenly } from "../src/lib/split.ts";
import { friendBalances, myBalanceOn } from "../src/lib/insights.ts";

// A bill where each person had one item of their own price.
function bill(shares, extra = {}, member = {}) {
  const ids = Object.keys(shares);
  return {
    code: "AAA111",
    restaurant: "Cafe",
    hostId: ids[0],
    hostName: ids[0],
    createdAt: 1,
    upi: "host@upi",
    status: "open",
    taxAmount: 0,
    serviceCharge: 0,
    tip: 0,
    items: ids.map((id) => ({ id: `i-${id}`, name: id, price: shares[id], portions: 1 })),
    members: Object.fromEntries(
      ids.map((id) => [id, { name: id, joinedAt: 1, claims: { [`i-${id}`]: 1 }, ...member[id] }]),
    ),
    memberIds: ids,
    ...extra,
  };
}
const list = (b) => breakdown(b).settle.transfers.map((t) => `${t.from}>${t.to} ${t.amount}`);
const equal = { A: 300, N: 300, C: 300, D: 300, E: 300 };

// Bills someone damaged are left out rather than crashing the screens.
assert.ok(isSound(bill(equal)));
for (const bad of [{ items: 5 }, { items: "boom" }, { items: [null] }, { members: null }])
  assert.ok(!isSound(bill(equal, bad)), JSON.stringify(bad));
assert.ok(!isSound(bill(equal, {}, { N: { upi: 5 } })));

// The three examples shown to the user.
assert.deepEqual(list(bill(equal, { payments: { A: 700, N: 800 } })), [
  "C>N 300",
  "D>N 200",
  "D>A 100",
  "E>A 300",
]);
assert.equal(list(bill(equal, { payments: { A: 600, N: 900 } })).length, 3);
const unequal = { You: 450, Neha: 350, Aslam: 300, C: 250, D: 150 };
assert.deepEqual(list(bill(unequal, { payments: { You: 1000, Neha: 500 } })), [
  "D>Neha 150",
  "Aslam>You 300",
  "C>You 250",
]);

// Someone else paid it all.
assert.deepEqual(list(bill({ H: 100, N: 200, C: 50 }, { paidBy: "N" })), ["H>N 100", "C>N 50"]);

// The host paid alone: the old ticking flow, no settlement.
assert.equal(breakdown(bill(equal)).settle, undefined);

// A confirmed receipt shrinks what's left, and an old "Mark paid" tick counts.
assert.deepEqual(
  list(bill(unequal, { payments: { You: 1000, Neha: 500 } }, { You: { got: { Aslam: 300 } } })),
  ["C>You 250", "D>Neha 150"],
);
assert.deepEqual(
  list(bill({ H: 100, N: 200, C: 50 }, { paidBy: "N" }, { C: { paid: true, paidAmount: 50 } })),
  ["H>N 100"],
);
// Junk in a member-written receipt is ignored.
assert.deepEqual(
  list(bill({ H: 100, N: 200 }, { paidBy: "N" }, { N: { got: { H: -500, N: 9, zz: 5 } } })),
  ["H>N 100"],
);

// No payments are worked out until everything is picked and the amounts add up.
const unpicked = bill(equal, { payments: { A: 700, N: 800 } });
unpicked.members.E.claims = {};
assert.equal(breakdown(unpicked).settle.problem, "unclaimed");
assert.deepEqual(list(unpicked), []);
assert.equal(myBalanceOn(unpicked, "C"), 0);
const tipped = bill(equal, { payments: { A: 700, N: 800 }, tip: 50 });
assert.equal(breakdown(tipped).settle.problem, "amounts");
assert.equal(breakdown(bill(equal, { payments: { A: 700, gone: 800 } })).settle.problem, "amounts");

// Balances and friends read the same payments.
const two = bill(unequal, { payments: { You: 1000, Neha: 500 } });
assert.equal(myBalanceOn(two, "You"), 550);
assert.equal(myBalanceOn(two, "C"), -250);
const mine = Object.fromEntries(friendBalances([two], "You").map((f) => [f.key, f.net]));
assert.deepEqual(mine, { Neha: 0, Aslam: 300, C: 250, D: 0 });

// Awkward rounding still balances to zero.
const thirds = bill({ H: 0, A: 33.5, B: 33.5, C: 33.5 }, { paidBy: "A" });
const net = Object.values(breakdown(thirds).settle.net);
assert.equal(
  net.reduce((s, n) => s + n, 0),
  0,
);
assert.deepEqual(matchUp({}), []);

// "Split equally" adds up to the paisa.
assert.deepEqual(splitEvenly(100.5, 2), [50.25, 50.25]);
assert.deepEqual(splitEvenly(100, 3), [33.34, 33.33, 33.33]);
assert.equal(fillAmounts(["a", "b", "c"], { a: "33.34", b: "33.33", c: "33.33" }, 100).ok, true);

// The amounts boxes: the last one fills itself, and only a full match is accepted.
assert.deepEqual(fillAmounts(["a", "b"], { a: "1000" }, 1500), {
  amounts: { a: 1000, b: 500 },
  auto: "b",
  left: 0,
  ok: true,
});
assert.equal(fillAmounts(["a", "b"], {}, 1500).ok, false);
assert.equal(fillAmounts(["a", "b"], { a: "1500" }, 1500).ok, false);
assert.equal(fillAmounts(["a", "b"], { a: "900", b: "500" }, 1500).left, 100);

// Tampered claims (members write their own) can't move anyone else's share.
const share = (b, id) => breakdown(b).people.find((p) => p.uid === id).total;
const cheat = (claim) => {
  const b = bill({ H: 400, A: 100 });
  b.items = [{ id: "i-H", name: "pizza", price: 400, portions: 1 }];
  b.members.H.claims = { "i-H": 1 };
  b.members.A.claims = { "i-H": claim };
  return b;
};
for (const bad of [-0.9, -5, 0.5, "3", NaN]) assert.equal(share(cheat(bad), "H"), 400, `${bad}`);
assert.equal(share(cheat(99), "H"), 200); // a shared item: one tick at most
const pieces = cheat(99);
pieces.items[0].portions = 4;
pieces.members.H.claims = { "i-H": 4 };
assert.equal(share(pieces, "H") + share(pieces, "A"), 400);
assert.equal(share(pieces, "H"), 200);

// Paise: shares keep two decimals and always add up to the total exactly.
{
  const b = bill({ H: 33.33, A: 33.33, B: 33.34 });
  // Everyone took one of three equal pieces of a ₹100 item.
  b.items = [{ id: "m", name: "mandi", price: 100, portions: 3 }];
  for (const id of ["H", "A", "B"]) b.members[id].claims = { m: 1 };
  const r = breakdown(b);
  assert.equal(r.grandTotal, 100);
  const totals = r.people.map((p) => p.total);
  assert.deepEqual(totals.map((t) => Math.round(t * 100) % 1), [0, 0, 0]); // whole paise
  assert.equal(Math.round(totals.reduce((a, t) => a + t, 0) * 100), 10000);
  // The host (first) takes the odd paisa; the others pay 33.33.
  assert.deepEqual(totals, [33.34, 33.33, 33.33]);
  // A 2:1:1 mandi: pieces 2, 1, 1 of 4.
  b.items[0].portions = 4;
  b.members.H.claims = { m: 2 };
  assert.deepEqual(breakdown(b).people.map((p) => p.total), [50, 25, 25]);
  // Typing paise in "who paid": amounts add up exactly.
  const f = fillAmounts(["H", "A"], { H: "33.33" }, 100);
  assert.equal(f.amounts.A, 66.67);
  assert.equal(f.left, 0);
}

console.log("settle ok");
