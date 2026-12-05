// Default friend circles. Run: npx -y tsx scripts/test-initials.mjs
import assert from "node:assert";
import { AVATAR_TINTS, initialsLook } from "../src/lib/initials.ts";

assert.equal(initialsLook("Anu").initials, "AN");
assert.equal(initialsLook("Arjun").initials, "AR");
assert.equal(initialsLook("Ravi Kumar").initials, "RK");
assert.equal(initialsLook("@meera").initials, "ME");
assert.equal(initialsLook("🙂 Fathima").initials, "FA");
assert.equal(initialsLook("A").initials, "A");
assert.equal(initialsLook("").initials, "?");
assert.notDeepEqual(initialsLook("Anu"), initialsLook("Arjun"));
assert.deepEqual(initialsLook("Anu"), initialsLook("Anu"));
// No money colours.
for (const money of ["#d3f564", "#ffbd59"]) assert.ok(!AVATAR_TINTS.includes(money));

console.log("initials ok");
