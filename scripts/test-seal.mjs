// The opening scene draws cleanly at every moment. Run: npx -y tsx scripts/test-seal.mjs
import assert from "node:assert";
// Only used to measure the title’s letters.
globalThis.document = {
  createElement: () => ({ getContext: () => ({ measureText: () => ({ width: 24 }) }) }),
};
const { COVERED, END, frame, HOLD, STOPS } = await import("../src/lib/seal-scene.ts");

const view = { x: 0, y: -7, w: 375, h: 812 };
const check = (t, clock, calm) => {
  const { camera, layers } = frame(t, clock, calm, view);
  for (const s of [camera, ...layers])
    assert.ok(!/NaN|undefined|null|Infinity/.test(s), `bad drawing at ${t}`);
  return layers;
};
let count = 0;
for (let t = 0; t <= END; t += 1 / 30) {
  const n = check(t, t, 1).length;
  if (t < COVERED) {
    // Layers are updated in place, so their number may not jump about.
    if (count) assert.equal(n, count, `layers changed at ${t}`);
    count = n;
  }
}
for (let wait = 0; wait < 20; wait += 0.1)
  check(HOLD, HOLD + wait, Math.max(0, Math.min(1, 15 - wait)));
// All three friends end up with the same share.
assert.equal(check(HOLD, HOLD, 1).join("").match(/₹168</g)?.length, 3);
// The bill, its pieces and what came back all add up.
const said = (t) => check(t, t, 1).join("");
for (const price of ["₹264", "₹180", "₹60", "₹504"]) assert.ok(said(STOPS[1]).includes(price));
assert.equal(264 + 180 + 60, 504);
assert.ok(said(STOPS[3]).includes("₹504"));
assert.ok(said(STOPS[4]).includes("₹4,200"));

// The opening: clean at any length of wait, on any screen, with no jump when its loop restarts.
const { opening, openingView } = await import("../src/lib/seal-opening.ts");
for (const [w, h] of [
  [375, 812],
  [320, 568],
  [1280, 720],
])
  for (let t = 0; t < 20; t += 1 / 30) {
    const layers = opening(t, openingView(w, h));
    assert.equal(layers.length, 4);
    assert.ok(!/NaN|undefined|null|Infinity/.test(layers.join("")), `bad opening at ${t}`);
  }
const turn = (t) =>
  opening(t, openingView(375, 812))[1].match(/translate\(([\d.-]+) ([\d.-]+)\) rotate/);
for (const i of [1, 2])
  assert.ok(Math.abs(turn(8)[i] - turn(8.0001)[i]) < 0.1, "opening loop jumps");

console.log("seal ok");
