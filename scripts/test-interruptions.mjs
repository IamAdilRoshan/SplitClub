// npx -y tsx scripts/test-interruptions.mjs
import assert from "node:assert/strict";
import { loadDraft, saveDraft } from "../src/lib/draft.ts";
import { queued } from "../src/lib/queued.ts";

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, v),
  removeItem: (k) => store.delete(k),
};
saveDraft("a", { x: 1 });
assert.deepEqual(loadDraft("a").value, { x: 1 });
assert.equal(loadDraft("a", Date.now() + 8 * 86_400_000), null, "old drafts expire");
saveDraft("a", null);
assert.equal(loadDraft("a"), null);
store.set("splitclub:draft:b", "{broken");
assert.equal(loadDraft("b"), null);

const late = [];
await queued(new Promise(() => {}), (e) => late.push(e), 10); // offline: carries on
await assert.rejects(queued(Promise.reject(new Error("no")), (e) => late.push(e), 10));
await queued(new Promise((_, no) => setTimeout(() => no("later"), 30)), (e) => late.push(e), 10);
await new Promise((ok) => setTimeout(ok, 50));
assert.deepEqual(late, ["later"]);
console.log("interruptions: ok");
