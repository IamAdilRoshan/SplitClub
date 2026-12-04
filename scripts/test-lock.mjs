import assert from "node:assert/strict";
import { GRACE, shouldLock } from "../src/lib/lock.ts";

const now = 1_000_000_000;
assert.equal(shouldLock(null, now), false); // never left
assert.equal(shouldLock(now - 5_000, now), false); // quick hop
assert.equal(shouldLock(now - GRACE, now), true);
assert.equal(shouldLock(now + 5_000, now), true); // clock turned back
console.log("lock: ok");
