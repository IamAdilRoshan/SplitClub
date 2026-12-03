import assert from "node:assert";
import {
  avatarSrc,
  codeOf,
  DEFAULT_LOOK,
  lookCode,
  randomLook,
  readLook,
} from "../src/lib/avatar.ts";

for (let i = 0; i < 50; i++) {
  const code = lookCode(randomLook());
  const src = avatarSrc(code);
  assert.equal(codeOf(src), code, "a saved picture gives back its code");
  assert.equal(lookCode(readLook(code)), code);
  assert.ok(src.length < 100_000, "fits the 200 KB profile rule");
}
assert.deepEqual(readLook("top=nonsense&skinColor=zz"), DEFAULT_LOOK);
assert.equal(readLook("backgroundColor=123abc").backgroundColor, "123abc", "mixed background");
assert.equal(readLook("backgroundColor=red").backgroundColor, DEFAULT_LOOK.backgroundColor);
const hostile = decodeURIComponent(avatarSrc("top=bun&x=--><script>"));
assert.ok(!hostile.includes("<script"), "only cleaned choices go into the picture");
assert.equal(codeOf("data:image/jpeg;base64,xxxx"), undefined);
assert.equal(codeOf(undefined), undefined);
console.log("avatar ok");
