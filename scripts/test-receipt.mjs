// Checks the bill-photo reader on real bills: npm run test:receipt
// Rows are the lines as the phone's text reader returned them.
import assert from "node:assert/strict";
import { dateFrom, parseReceipt, rowsFromBoxes } from "../src/lib/receipt.ts";

// Chicking, Edappal (2026-12-01). The first version read licence, SAC, ref and mobile
// numbers as items, and "Chicken -Spicy 10" / "Pav Bun 6" notes as ₹10 and ₹6 items.
const chicking = [
  "Chicking",
  "TAX INVOICE",
  "Rois Restaurant & Hotel Pvt. ltd.",
  "Edappal",
  "9058800800",
  "GSTIN: 32AAFCR0873E1ZC",
  "FSSA Lic. No. 11318010000029",
  "SAC - 996331",
  "Ref No : IN7026033912 DINE IN",
  "Date : 01/12/2026 01:31:14 PM",
  "Table : A1 Served By:BASHGAR",
  "Particulars Rate Qty Amount",
  "Biggest Deal (10 Pcs) 599.00 1 599.00",
  "Chicken -Spicy 10",
  "Bun 20.00 5 100.00",
  "Pav Bun 6",
  "Garlic Paste (40 Grm) 25.00 3 75.00",
  "Sub Total 774.00",
  "CGST 2.5 % 19.35",
  "SGST 2.5 % 19.35",
  "Total Tax to be collected 38.70",
  "Total Amount 813.00",
  "Cash Received 813.00",
  "Change (INR) 0.00",
  "Token: 0009",
  "Name HISHAM",
  "Mobile 8129152318",
  "Thank You!",
];
const c = parseReceipt(chicking);
assert.deepEqual(c.items, [
  { name: "Biggest Deal (10 Pcs)", price: 599, pieces: 1 },
  { name: "Bun", price: 100, pieces: 5 },
  { name: "Garlic Paste (40 Grm)", price: 75, pieces: 3 },
]);
assert.equal(c.tax, 38.7);
assert.equal(c.total, 813);
assert.equal(c.place, "Chicking");
assert.equal(c.verified, true); // 599 + 100 + 75 = Sub Total 774

// Dish names that start like header words still count as dishes.
assert.deepEqual(
  parseReceipt([
    "Dates Shake 120.00",
    "Lichi Juice 90.00",
    "Refreshing Mint 60.00",
    "Total 270.00",
  ]).items.map((i) => i.name),
  ["Dates Shake", "Lichi Juice", "Refreshing Mint"],
);
// Whole-rupee bills (chai stalls) still read.
assert.deepEqual(
  parseReceipt(["Tea 2 30", "Samosa 3 45", "Total 75"]).items.map((i) => i.price),
  [30, 45],
);

// No column header, no subtotal: items must add up to the total less GST and service.
const cafe = parseReceipt([
  "Third Wave Coffee",
  "Indiranagar",
  "Ph 9876543210",
  "Cappuccino 220.00",
  "Cold Brew 240.00",
  "Croissant 180.00",
  "CGST 2.5% 16.00",
  "SGST 2.5% 16.00",
  "Service Charge 5% 32.00",
  "Grand Total 704.00",
]);
assert.deepEqual(
  cafe.items.map((i) => i.price),
  [220, 240, 180],
);
assert.equal(cafe.verified, true);
assert.equal(cafe.service, 32);

// A stray number inside the item area (a note the reader turned into a line) is dropped
// because the rest adds up to the subtotal.
const stray = parseReceipt([
  "Item Qty Amount",
  "Chicken Mandi Full 1 1,200.00",
  "Extra rice plate 2",
  "Mint Lemonade 2 180.00",
  "Hummus 1 180.00",
  "Sub Total 1,560.00",
  "Total 1,638.00",
]);
assert.deepEqual(
  stray.items.map((i) => i.name),
  ["Chicken Mandi Full", "Mint Lemonade", "Hummus"],
);
assert.equal(stray.verified, true);

// Long names that wrap: the name row and the amount row are one item.
const wrap = parseReceipt([
  "Particulars Amount",
  "Paneer Butter Masala with",
  "Butter Naan Combo 340.00",
  "Lime Soda 80.00",
  "Sub Total 420.00",
]);
assert.deepEqual(wrap.items, [
  { name: "Paneer Butter Masala with Butter Naan Combo", price: 340, pieces: 1 },
  { name: "Lime Soda", price: 80, pieces: 1 },
]);

// Reading slips in numbers: "1OO.00" is 100.00.
assert.deepEqual(
  parseReceipt(["Masala Dosa 1OO.00", "Coffee 4O.00", "Total 140.00"]).items.map((i) => i.price),
  [100, 40],
);

// When nothing adds up, the result says so instead of pretending.
assert.equal(parseReceipt(["Tea 30.00", "Samosa 45.00", "Total 90.00"]).verified, false);

// A tilted photo: the price column drifts down to the right, but rows are rebuilt correctly.
const tilt = 0.06; // about 3.4 degrees
const at = (text, x, y, w) => {
  const dy = x * Math.tan(tilt);
  return { text, left: x, right: x + w, top: y + dy, bottom: y + dy + 12, angle: tilt };
};
assert.deepEqual(
  rowsFromBoxes([
    at("Biryani", 0, 0, 60),
    at("340.00", 300, 0, 50),
    at("Lime Soda", 0, 14, 70),
    at("80.00", 300, 14, 40),
  ]),
  ["Biryani 340.00", "Lime Soda 80.00"],
);

// Bill date: day first, several layouts, never future / old / impossible.
{
  const now = new Date(2026, 11, 6).getTime();
  const day = (rows) => {
    const t = dateFrom(rows, now);
    return t === null ? null : new Date(t).toDateString();
  };
  assert.equal(day(["Bill No 112  Date: 29/11/2026 21:41"]), "Sun Nov 29 2026");
  assert.equal(day(["29-11-26"]), "Sun Nov 29 2026");
  assert.equal(day(["Dt 29.11.2026"]), "Sun Nov 29 2026");
  assert.equal(day(["29 Nov 2026 9:41 PM"]), "Sun Nov 29 2026");
  assert.equal(day(["29-Nov-26"]), "Sun Nov 29 2026");
  assert.equal(day(["Tel 044 2345 6789", "05/12/2026"]), "Sat Dec 05 2026");
  assert.equal(day(["31/02/2026"]), null); // no such day
  assert.equal(day(["10/12/2026"]), null); // in the future
  assert.equal(day(["29/11/2024"]), null); // over a year old
  assert.equal(day(["GST 12.50% total 1,250.00"]), null); // money is not a date
}

console.log("receipt reader OK");
