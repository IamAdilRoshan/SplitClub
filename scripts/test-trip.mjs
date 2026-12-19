// Trip money: one ledger across bills. Run: npx -y tsx scripts/test-trip.mjs
import assert from "node:assert";
import { breakdown } from "../src/lib/split.ts";
import {
  canEditExpense,
  friendBalances,
  hideProblem,
  isHiddenTrip,
  leaveProblem,
  myTripBills,
  totals,
  tripNews,
  tripSettle,
} from "../src/lib/insights.ts";
import { tripCodeFrom } from "../src/lib/links.ts";

let at = 0;
/** A typed trip expense: `payer` paid `amount`, shared by `sharers`. */
function expense(payer, amount, sharers) {
  const ids = [...new Set([payer, ...sharers])];
  return {
    code: `EXP${++at}`,
    trip: "TRP234",
    restaurant: `e${at}`,
    hostId: payer,
    hostName: payer,
    createdAt: at,
    upi: "",
    status: "open",
    taxAmount: 0,
    serviceCharge: 0,
    tip: 0,
    items: [{ id: "i", name: "x", price: amount, portions: 1 }],
    members: Object.fromEntries(
      ids.map((id) => [
        id,
        { name: id, joinedAt: 1, claims: sharers.includes(id) ? { i: 1 } : {} },
      ]),
    ),
    memberIds: ids,
  };
}
const view = (bills, members = {}) => ({
  trip: {
    code: "TRP234",
    name: "Kochi",
    hostId: "A",
    createdAt: 1,
    memberIds: ["A", "B", "C"],
    members: Object.fromEntries(
      ["A", "B", "C"].map((id) => [id, { name: id, joinedAt: 1, ...members[id] }]),
    ),
  },
  bills,
});
const plan = (v) => tripSettle(v).transfers.map((t) => `${t.from}>${t.to} ${t.amount}`);
const owe = (v, id) => totals(friendBalances(v.bills, id, {}, {}, [v])).iOwe;

// A owes B (Uber), B owes C (metro): on the trip A pays C, once.
const chain = [expense("B", 100, ["A"]), expense("C", 100, ["B"])];
let v = view(chain);
assert.deepEqual(plan(v), ["A>C 100"]);
assert.equal(owe(v, "A"), 100);
assert.equal(owe(v, "B"), 0);
const a = friendBalances(v.bills, "A", {}, {}, [v]);
assert.equal(a.find((f) => f.key === "C").net, -100, "Home and People follow the trip plan");
assert.equal(a.find((f) => f.key === "B").net, 0);

// "I've paid" waits; "Got it" settles; Home agrees.
v = view(chain, { A: { sent: { C: 100 } } });
assert.equal(tripSettle(v).transfers[0].said, 100);
v = view(chain, { A: { sent: { C: 100 } }, C: { got: { A: 100 } } });
assert.deepEqual(plan(v), []);
assert.equal(owe(v, "A"), 0);
// A later expense: the old "I've paid" does not come back.
v = view([...chain, expense("C", 100, ["A"])], {
  A: { sent: { C: 100 } },
  C: { got: { A: 100 } },
});
assert.deepEqual(tripSettle(v).transfers, [{ from: "A", to: "C", amount: 100, said: 0 }]);

// The payer may leave themselves out; sharers split it.
const out = expense("A", 90, ["B", "C"]);
assert.equal(breakdown(out).people.find((p) => p.uid === "A").total, 0);
assert.deepEqual(plan(view([out])), ["B>A 45", "C>A 45"]);

// "I wasn't there": unticking moves the share to whoever is left.
const left = expense("A", 90, ["B", "C"]);
left.members.C.claims = {};
assert.deepEqual(plan(view([left])), ["B>A 90"]);

// Nobody ticked: flagged, and the payer carries it.
const none = expense("A", 90, []);
assert.equal(tripSettle(view([none])).unpicked.length, 1);
assert.deepEqual(plan(view([none])), []);

// My bills clear oldest first.
const two = [expense("A", 100, ["B"]), expense("A", 60, ["B"])];
v = view(two, { A: { got: { B: 100 } } });
assert.deepEqual(
  myTripBills(v, "A").map((x) => x.cleared),
  [false, true],
);

// Without the trip loaded, bills still count one by one.
assert.equal(totals(friendBalances(chain, "A")).iOwe, 100);

// The bell: added to a typed expense, then unticked; and a claim waiting for "Got it".
const added = expense("A", 90, ["B", "C"]);
assert.deepEqual(
  tripNews([view([added])], "B").map((n) => n.kind),
  ["added"],
);
added.members.B.claims = {};
assert.deepEqual(tripNews([view([added])], "B"), []);
v = view(chain, { A: { sent: { C: 100 } } });
assert.equal(tripNews([v], "C").find((n) => n.kind === "confirm").open, true);

// A bill I wasn't at stops counting once I've looked.
const meal = expense("A", 90, ["B"]);
meal.items.push({ id: "j", name: "y", price: 10, portions: 1 });
assert.equal(tripNews([view([meal])], "C").find((n) => n.kind === "pick").open, false);

// Being put on a trip by a friend shows on the bell, once.
const put = view([], { B: { addedBy: "A", joinedAt: 5 } });
assert.deepEqual(
  tripNews([put], "B").map((n) => [n.kind, n.at, n.open]),
  [["joined", 5, false]],
);
assert.deepEqual(tripNews([put], "A"), []);

// A discount shrinks every share alike; shares still add up to the new total.
const cheap = expense("A", 3000, ["A", "B", "C"]);
cheap.discount = 300;
const cb = breakdown(cheap);
assert.equal(cb.grandTotal, 2700);
assert.deepEqual(
  cb.people.map((p) => p.total),
  [900, 900, 900],
);
cheap.discount = 9999;
assert.equal(breakdown(cheap).grandTotal, 0);
assert.ok(breakdown(cheap).people.every((p) => p.total === 0));
const meals = expense("A", 100, ["B"]);
meals.items.push({ id: "j", name: "y", price: 300, portions: 1 });
meals.members.A.claims = { j: 1 };
meals.equalFees = 40;
meals.discount = 110;
const mb = breakdown(meals);
assert.equal(mb.grandTotal, 330);
assert.equal(
  mb.people.reduce((s, p) => s + p.total, 0),
  330,
);
assert.equal(mb.people.find((p) => p.uid === "B").total, 90);

// Only a plain typed expense can be edited in place.
assert.equal(canEditExpense(cheap), true);
assert.equal(canEditExpense(meals), false);
// The others hear about a change, once, in place of "added you".
const changed = expense("A", 90, ["B"]);
changed.editedAt = 50;
assert.deepEqual(
  tripNews([view([changed])], "B").map((n) => [n.kind, n.at]),
  [["changed", 50]],
);

const site = "https://splitclub.web.app";
assert.equal(tripCodeFrom(`${site}/trips/abc234`, site), "ABC234");
assert.equal(tripCodeFrom(`${site}/bill/abc234`, site), null);
assert.equal(tripCodeFrom("https://evil.example/trips/abc234", site), null);

// "Got it" from someone who never paid for anyone would just move a debt onto them: left out.
v = view([expense("B", 100, ["A"])], { C: { got: { A: 100 } } });
assert.deepEqual(plan(v), ["A>B 100"]);
assert.deepEqual(tripSettle(v).odd, [{ to: "C", amount: 100, counted: false }]);
// Nor can two of them vouch for each other.
v = view([expense("B", 100, ["A"])], { C: { got: { A: 100 } }, A: { got: { C: 1 } } });
assert.deepEqual(plan(v), ["A>B 100"]);
// Buying only your own thing isn't paying for anyone.
v = view([expense("B", 100, ["A"]), expense("C", 500, ["C"])], { C: { got: { A: 100 } } });
assert.deepEqual(plan(v), ["A>B 100"]);
// A token expense gets it counted, but it's pointed out.
v = view([expense("B", 100, ["A"]), expense("C", 1, ["B"])], { C: { got: { A: 100 } } });
assert.deepEqual(tripSettle(v).odd, [{ to: "C", amount: 100, counted: true }]);
// Money sent back after an expense shrank still counts, with nothing to point out.
v = view([expense("B", 100, ["A"])], { B: { got: { A: 150 } }, A: { got: { B: 50 } } });
assert.deepEqual(plan(v), []);
assert.deepEqual(tripSettle(v).odd, []);
assert.deepEqual(tripSettle(view(chain, { C: { got: { A: 100 } } })).odd, []);

// Leaving: only someone on none of the trip’s expenses; the maker only alone, by deleting it.
const onB = view([expense("A", 300, ["A", "B"])]);
assert.equal(leaveProblem(onB, "C"), null, "C is on no expense");
assert.match(leaveProblem(onB, "B"), /^You’re on 1 expense here/);
assert.match(leaveProblem(view([]), "A"), /^You made this trip/);
assert.match(
  leaveProblem(view([]), "C", new Set(["Q1", "Q2"])),
  /^You’re on 2 expenses here/,
  "unsent count",
);
const solo = (bills) => ({ ...view(bills), trip: { ...view(bills).trip, memberIds: ["A"] } });
assert.equal(leaveProblem(solo([]), "A"), null, "maker alone may delete it");
assert.match(leaveProblem(solo([expense("A", 50, ["A"])]), "A"), /^Delete its 1 expense first/);

// Hiding: only once I’m settled up; a hidden trip comes back when money involving me returns.
const owing = view([expense("A", 300, ["A", "B"])]); // B owes A 150
const hid = { TRP234: true };
assert.match(hideProblem(owing, "B"), /^Once you’re settled up/);
assert.equal(hideProblem(owing, "C"), null, "C has no money in it");
assert.match(hideProblem(owing, "C", new Set(["Q1"])), /^Once you’re settled up/, "unsent");
assert.equal(isHiddenTrip(owing, "C", hid), true);
assert.equal(isHiddenTrip(owing, "B", hid), false, "B still owes, so it shows");
assert.equal(isHiddenTrip(owing, "C", undefined), false);
assert.equal(isHiddenTrip(owing, "C", { OTHER1: true }), false);
const sharedWithC = view([expense("A", 300, ["A", "C"])]);
assert.equal(isHiddenTrip(sharedWithC, "C", hid), false, "a new expense I share brings it back");
const saidPaid = { B: { sent: { A: 150 } } };
assert.equal(
  tripNews([view([expense("A", 300, ["A", "B"])], saidPaid)], "A", hid).length > 0,
  true,
  "news about money coming to me still shows",
);
assert.deepEqual(tripNews([view([expense("B", 90, ["B"])])], "C", hid), [], "hidden: quiet");

console.log("trip tests passed");
