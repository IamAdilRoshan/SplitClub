// Failures are worded for people. Run: npx -y tsx scripts/test-errors.mjs
import assert from "node:assert";
import { FirebaseError } from "firebase/app";
import { errorText } from "../src/lib/errors.ts";

assert.match(errorText(new FirebaseError("unavailable", "x")), /connection/);
assert.match(errorText(new FirebaseError("permission-denied", "x")), /retry/);
const odd = errorText(new FirebaseError("internal", "Firebase: INTERNAL ASSERTION (internal)."));
assert.ok(!odd.includes("ASSERTION") && odd.includes("(internal)"));
// Our own messages pass through.
assert.equal(errorText(new Error("That item was removed.")), "That item was removed.");
assert.equal(errorText(undefined), "That didn't work. Try again.");
console.log("error tests passed");
