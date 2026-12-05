// Expenses added with no signal. Run: npx -y tsx scripts/test-outbox.mjs
import assert from "node:assert";
import {
  GRACE,
  arrived,
  dropQueued,
  patchQueued,
  putQueued,
  readOutbox,
  stillWaiting,
} from "../src/lib/outbox.ts";

// A tiny phone storage.
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, v),
  removeItem: (k) => store.delete(k),
};

const q = { code: "ABC234", trip: "TRP234", note: "Auto", amount: 180, sharers: ["me"], at: 1000 };
putQueued("me", q);
putQueued("me", q);
assert.equal(readOutbox("me").length, 1);
assert.equal(readOutbox("other").length, 0);
assert.match(store.get("splitclub:outbox:me"), /Auto/);

// Online, a fresh write isn't shown; offline or slow, it is.
assert.equal(stillWaiting(readOutbox("me"), 1000, true).length, 0);
assert.equal(stillWaiting(readOutbox("me"), 1000, false).length, 1);
assert.equal(stillWaiting(readOutbox("me"), 1000 + GRACE, true).length, 1);

patchQueued("me", "ABC234", { failed: true });
assert.equal(stillWaiting(readOutbox("me"), 9e9, false).length, 0);
dropQueued("me", "ABC234");
assert.equal(readOutbox("me").length, 0);
assert.equal(store.has("splitclub:outbox:me"), false);
// A late answer for a dismissed one doesn't bring it back.
patchQueued("me", "ABC234", { failed: true });
assert.equal(readOutbox("me").length, 0);

const bill = (over = {}) => ({
  hostId: "me",
  trip: "TRP234",
  memberIds: ["me", "b"],
  members: { me: { claims: {} }, b: { claims: { i: 1 } } },
  ...over,
});
assert.equal(arrived(bill(), "me", "TRP234"), "sent");
assert.equal(arrived(null, "me", "TRP234"), "lost");
assert.equal(arrived(bill({ hostId: "someone" }), "me", "TRP234"), "lost");
assert.equal(arrived(bill({ trip: undefined }), "me", "TRP234"), "lost");
assert.equal(
  arrived(bill({ memberIds: ["me"], members: { me: { claims: {} } } }), "me", "TRP234"),
  "half",
);
// Only me sharing is complete.
assert.equal(
  arrived(bill({ memberIds: ["me"], members: { me: { claims: { i: 1 } } } }), "me", "TRP234"),
  "sent",
);

console.log("outbox ok");
