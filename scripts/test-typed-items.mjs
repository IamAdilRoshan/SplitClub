// Checks reading bill lines from typed or dictated text: npx -y tsx scripts/test-typed-items.mjs
import assert from "node:assert/strict";
import { itemsFromText } from "../src/lib/typed-items.ts";

const read = (t) => itemsFromText(t);

// The user's own example, with and without commas (dictation often drops them).
assert.deepEqual(read("salad 140, tea 60").items, [
  { name: "Salad", price: 140 },
  { name: "Tea", price: 60 },
]);
assert.deepEqual(read("Salad 140 tea 60 biryani 220").items, [
  { name: "Salad", price: 140 },
  { name: "Tea", price: 60 },
  { name: "Biryani", price: 220 },
]);
// Numbers inside a name stay in it; the last one is the price.
assert.deepEqual(read("Chicken 65 250").items, [{ name: "Chicken 65", price: 250 }]);
assert.deepEqual(read("7 up 40").items, [{ name: "7 up", price: 40 }]);
// Rupee signs, words, "/-", thousands, "and", "for", "+" and new lines.
assert.deepEqual(read("Mandi ₹1,250 and juice rs 90/-").items, [
  { name: "Mandi", price: 1250 },
  { name: "Juice", price: 90 },
]);
assert.deepEqual(read("tea for 60 + porotta 15.50\nbeef fry 180 rupees").items, [
  { name: "Tea", price: 60 },
  { name: "Porotta", price: 15.5 },
  { name: "Beef fry", price: 180 },
]);
// "one forty" written as a time by dictation.
assert.deepEqual(read("shawarma 1:40").items, [{ name: "Shawarma", price: 140 }]);
// Only prices: lines without names, to be typed in.
assert.deepEqual(read("120, 80 60").items, [
  { name: "", price: 120 },
  { name: "", price: 80 },
  { name: "", price: 60 },
]);
// Words with no price come back to stay in the box.
const partial = read("salad 140 lime soda");
assert.deepEqual(partial.items, [{ name: "Salad", price: 140 }]);
assert.equal(partial.rest, "lime soda");
assert.deepEqual(read("just words"), { items: [], rest: "just words" });
assert.deepEqual(read(""), { items: [], rest: "" });

console.log("typed items: all passed");
