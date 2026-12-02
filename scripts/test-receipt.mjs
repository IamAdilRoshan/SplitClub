// Checks the bill-photo reader on real bills: npm run test:receipt
// Rows are the lines as the phone's text reader returned them.
import assert from "node:assert/strict";
import { parseReceipt } from "../src/lib/receipt.ts";

// Chicking, Edappal (2026-12-01). The first version read licence, SAC, ref and mobile
// numbers as items, and "Chicken -Spicy 10" / "Pav Bun 6" notes as ₹10 and ₹6 items.
const chicking = [
  "Chicking", "TAX INVOICE", "Rois Restaurant & Hotel Pvt. ltd.", "Edappal", "9058800800",
  "GSTIN: 32AAFCR0873E1ZC", "FSSA Lic. No. 11318010000029", "SAC - 996331",
  "Ref No : IN7026033912 DINE IN", "Date : 01/12/2026 01:31:14 PM", "Table : A1 Served By:BASHGAR",
  "Particulars Rate Qty Amount",
  "Biggest Deal (10 Pcs) 599.00 1 599.00", "Chicken -Spicy 10",
  "Bun 20.00 5 100.00", "Pav Bun 6",
  "Garlic Paste (40 Grm) 25.00 3 75.00", "Sub Total 774.00",
  "CGST 2.5 % 19.35", "SGST 2.5 % 19.35", "Total Tax to be collected 38.70",
  "Total Amount 813.00", "Cash Received 813.00", "Change (INR) 0.00",
  "Token: 0009", "Name HISHAM", "Mobile 8129152318", "Thank You!",
];
const c = parseReceipt(chicking);
assert.deepEqual(c.items, [
  { name: "Biggest Deal (10 Pcs)", price: 599 },
  { name: "Bun", price: 100 },
  { name: "Garlic Paste (40 Grm)", price: 75 },
]);
assert.equal(c.tax, 38.7);
assert.equal(c.total, 813);
assert.equal(c.place, "Chicking");

// Dish names that start like header words still count as dishes.
assert.deepEqual(
  parseReceipt(["Dates Shake 120.00", "Lichi Juice 90.00", "Refreshing Mint 60.00", "Total 270.00"]).items.map((i) => i.name),
  ["Dates Shake", "Lichi Juice", "Refreshing Mint"],
);
// Whole-rupee bills (chai stalls) still read.
assert.deepEqual(parseReceipt(["Tea 2 30", "Samosa 3 45", "Total 75"]).items.map((i) => i.price), [30, 45]);

console.log("receipt reader OK");
