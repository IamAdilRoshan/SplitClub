import assert from "node:assert";
import { billCodeFrom } from "../src/lib/links.ts";

const SITE = "https://splitclub-68c14.web.app";

assert.equal(billCodeFrom("https://splitclub-68c14.web.app/bill/abc123", SITE), "ABC123");
assert.equal(billCodeFrom("https://evil.example/bill/ABC123", SITE), null);
assert.equal(billCodeFrom("https://splitclub-68c14.web.app/bill/ABC123/x", SITE), null);
assert.equal(billCodeFrom("not a url", SITE), null);
const NEW = "https://splitclub.web.app";
assert.equal(billCodeFrom(`${NEW}/bill/abc123`, NEW, SITE), "ABC123");
assert.equal(billCodeFrom(`${SITE}/bill/abc123`, NEW, SITE), "ABC123");
assert.equal(billCodeFrom("https://evil.example/bill/ABC123", NEW, SITE), null);
console.log("links ok");
