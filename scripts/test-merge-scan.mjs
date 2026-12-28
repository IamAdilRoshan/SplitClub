// Scanning after typing keeps what was typed and never counts it twice.
// Run: npx -y tsx scripts/test-merge-scan.mjs
import assert from "node:assert";
const { mergeScan } = await import("../src/lib/merge-scan.ts");
const line = (id, name, price, more) => ({ id, name, price, portions: 1, ...more });
const ids = (list) => list.map((i) => i.id).join();

const tea = line("t", "Masala Tea", 60, { wholeTable: true });
assert.equal(ids(mergeScan([tea], [line("a", "MASALA TEA.", 60), line("b", "Dosa", 90)])), "t,b");
assert.equal(mergeScan([tea], [line("a", "masala tea", 60)])[0].wholeTable, true);
// Two on the bill, one typed.
assert.equal(
  ids(mergeScan([tea], [line("a", "Masala tea", 60), line("b", "Masala tea", 60)])),
  "t,b",
);
// Another price is another line; so is a line whose name couldn't be read.
assert.equal(ids(mergeScan([tea], [line("a", "Masala Tea", 70)])), "t,a");
assert.equal(ids(mergeScan([line("n", "", 60)], [line("a", "", 60)])), "n,a");
assert.equal(ids(mergeScan([], [line("a", "Dosa", 90)])), "a");
console.log("merge scan ok");
