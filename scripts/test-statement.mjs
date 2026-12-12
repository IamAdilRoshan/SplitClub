import assert from "node:assert";
import { readFileSync } from "node:fs";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { cleanNote, fromPdf, fromSheet, parseAmount, parseDate, withIds } from "../src/lib/statement.ts";
import { categorize } from "../src/lib/categories.ts";

const file = (n) => new Uint8Array(readFileSync(new URL(`./fixtures/${n}`, import.meta.url)));
const day = (t) => new Date(t).toLocaleDateString("en-CA");
const brief = (txns) => txns.map((t) => `${day(t.date)} ${t.amount} ${t.note}`);

async function pdf(name, password) {
  const doc = await pdfjs.getDocument({ data: file(name), password, verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    pages.push(items.map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width })));
  }
  return fromPdf(pages);
}

assert.equal(day(parseDate("03/12/2026")), "2026-12-03"); // day first
assert.equal(day(parseDate("03-Dec-26")), "2026-12-03");
assert.equal(day(parseDate("Dec 03, 2026")), "2026-12-03");
assert.equal(day(parseDate("2026-12-03 10:00")), "2026-12-03");
assert.equal(parseDate("31/02/2026"), null);
assert.equal(parseAmount("1,23,456.00").value, 123456);
assert.deepEqual(parseAmount("₹ 250 Dr"), { value: 250, mark: "dr" });
assert.equal(parseAmount("433512 SWIGGY"), null);

assert.equal(cleanNote("UPI/DR/433512345678/SWIGGY/YESB/swiggy@ybl"), "Swiggy");
assert.equal(cleanNote("UPI-ZOMATO LTD-zomato@hdfcbank-HDFC0000001-433512-UPI"), "Zomato Ltd");
assert.equal(cleanNote("POS 512345XXXXXX1234 DMART EDAPPAL"), "Dmart Edappal");
assert.equal(cleanNote("ATM-WDL EDAPPAL 00123456"), "ATM cash");
assert.equal(cleanNote("9876543210@ybl / 123456789012"), "Bank spend");

const bank = [
  "2026-11-01 250 Swiggy",
  "2026-11-03 123456 Dmart Edappal",
  "2026-11-04 180.5 Zomato Ltd",
];
assert.deepEqual(brief(await pdf("bank.pdf")), bank);
await assert.rejects(pdf("locked.pdf"), { name: "PasswordException" });
assert.deepEqual(brief(await pdf("locked.pdf", "test1234")), bank);
assert.deepEqual(brief(await pdf("drcr.pdf")), ["2026-12-03 2000 ATM cash"]);
assert.deepEqual(brief(await pdf("upiapp.pdf")), ["2026-11-01 250 Swiggy", "2026-11-05 20 Chai Point"]);
const csv = await fromSheet(file("bank.csv"));
assert.deepEqual(brief(csv), ["2026-11-05 12 Chai, Stall", "2026-11-05 12 Chai, Stall"]);
assert.deepEqual(brief(await fromSheet(file("bank.xlsx"))), [
  "2026-11-04 500 Iocl Petrol Pump",
  "2026-11-07 99.5 Uber & Co",
]);
assert.deepEqual(brief(await fromSheet(file("bank.xls"))), ["2026-11-08 199 Netflix"]);
await assert.rejects(fromSheet(new Uint8Array([0xd0, 0xcf, 0, 0])), /old Excel/);

// Two identical chais stay two; loading the same file again makes the same ids.
const ids = withIds(csv).map((r) => r.id);
assert.equal(new Set(ids).size, 2);
assert.deepEqual(withIds(await fromSheet(file("bank.csv"))).map((r) => r.id), ids);
assert.equal(categorize("Swiggy"), "food");
for (const n of ["Nature's Basket", "Nature’s Basket"]) assert.equal(categorize(n), "groceries");
assert.equal(categorize("Iocl Petrol Pump"), "fuel");

console.log("statement ok");
