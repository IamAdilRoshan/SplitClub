// Swipe back and drag-to-close. Run: npx -y tsx scripts/test-swipe.mjs
import assert from "node:assert";
import { finishes, tracker } from "../src/lib/swipe.ts";

const flick = tracker();
[0, 10, 25, 45].forEach((at, i) => flick.add(at, i * 16));
assert.ok(flick.velocity(50) > 0.4);
assert.ok(finishes(45, flick.velocity(50), 90), "a quick short flick finishes");
assert.equal(flick.velocity(400), 0, "a finger that stopped has no speed");
assert.ok(!finishes(45, 0, 90), "a short slow drag springs back");
assert.ok(finishes(120, 0, 90), "a long slow drag finishes");
assert.ok(!finishes(120, -0.8, 90), "pulling back at the end cancels");
assert.ok(!finishes(8, 2, 90), "a twitch is not a flick");
assert.equal(tracker().velocity(0), 0);

console.log("swipe ok");
