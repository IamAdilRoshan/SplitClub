// Checks the bill-photo reader on real bills: npm run test:receipt
// Rows are the lines as the phone's text reader returned them.
import assert from "node:assert/strict";
import {
  dateFrom,
  parseReceipt,
  paymentFrom,
  paymentShot,
  rowsFromBoxes,
} from "../src/lib/receipt.ts";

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
// 38.70 printed; the 30 paise round-off goes with it, so the sum is the 813 paid.
assert.equal(c.tax, 39);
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

// Mufeeda, Kavilpadi (2026-12-09): numbered names with the figures on the row below, and
// prices that already include GST. It read as no items, or only the chicken.
const mufeeda = [
  "MUFEEDA",
  "FAMILY RESTAURANT",
  "Date: 09/12/26 13:02:16",
  "ITEM NAME QTY UPRICE TOTAL",
  "1. HYDERBADI CHICKEN",
  "2.00 110.00 220.00",
  "2. HYDERBADI KUTTAN",
  "3.00 120.00 360.00",
  "Net Qty :5",
  "Total Amount :580",
  "GST @5% :27.62",
  "Grand Total : 580.00",
];
// The reader also returned "1." as "J.", and put "Net Qty" on the total's row.
for (const rows of [
  mufeeda,
  mufeeda.map((r) => r.replace("1. H", "J. H")),
  mufeeda.toSpliced(8, 2, "Net Qty :5 Total Amount :580"),
]) {
  const m = parseReceipt(rows);
  assert.deepEqual(m.items, [
    { name: "HYDERBADI CHICKEN", price: 220, pieces: 2 },
    { name: "HYDERBADI KUTTAN", price: 360, pieces: 3 },
  ]);
  assert.equal(m.tax, 0);
  assert.equal(m.taxIncluded, true);
  assert.equal(m.total, 580);
  assert.equal(m.verified, true);
}

// Coffee Cream, Tirur (2026-10-23): names run on below the figures, smudged figures, and a
// rounded total.
const coffee = parseReceipt([
  "Coffee Cream",
  "Item Qty. Price Amount",
  "Signature 1 320.00 320.00",
  "Loaded Fries",
  "Cream Of 1 320. C0 320.00",
  "Seafood Soup",
  "Beef Steak With 1 420.00 420.00",
  "Mashed",
  "Potatoes",
  "Sizzling Browni 1 320.00 320.00",
  "Affogato 1 160.00 160.00",
  "Walnut Brownie 1 220.00 220.00",
  "Shake",
  "Belgium 1 210.CG0 210.00",
  "Chocolate",
  "Shake",
  "Total Qty: 7 Sub Total 1970.00",
  "SGST 2.5% 49.25",
  "CGST 2.5% 50.25",
  "Round off +0.50",
  "Grand Total ₹ 2069.00",
]);
assert.deepEqual(
  coffee.items.map((i) => i.name),
  [
    "Signature Loaded Fries",
    "Cream Of Seafood Soup",
    "Beef Steak With Mashed Potatoes",
    "Sizzling Browni",
    "Affogato",
    "Walnut Brownie Shake",
    "Belgium Chocolate Shake",
  ],
);
// GST plus round-off comes to exactly what was paid, even with one GST line misread.
assert.equal(coffee.tax, 99);
assert.equal(coffee.total, 2069);
assert.equal(coffee.verified, true);

console.log("receipt reader: real bills OK");

// The same two bills exactly as the phone's text reader returned them (2026-12-12): lost
// dots, a total read as 530, "Total Amount" as "Telal Ataunt", "1" stuck to a name.
const realMuf = parseReceipt([
  "MUFE DA",
  "FAMILY RESTAURAT",
  "Dae: 0312/26 13:02:16",
  "ITEM NAiME QTY UPRICE T",
  "J HYDERSADI CHICKEN",
  "2.00 110.00 220.00",
  "2. HYLERBADI KUTTTAN",
  "3 00 120.00 360.00",
  "Net ty :5 Telal Ataunt :580",
  "GST @375 :27.62",
  "Grand Total : 530.00",
]);
assert.deepEqual(
  realMuf.items.map((i) => [i.name, i.price]),
  [
    ["HYDERSADI CHICKEN", 220],
    ["HYLERBADI KUTTTAN", 360],
  ],
);
// 27.62 is exactly the GST inside 580, and 580 is printed too: the 530 is the misreading.
assert.equal(realMuf.total, 580);
assert.equal(realMuf.tax, 0);
assert.equal(realMuf.verified, true);

const realCoffee = parseReceipt([
  "Coffee Cream",
  "Item Qty. Price Amount",
  "Signatue 1 320.00 320.00",
  "Loaded Fries",
  "Cream Of 1 320.(0 320.00",
  "Seafood Soup",
  "Beef Steak With1 420.00 420.00",
  "Mashe",
  "Potatoes",
  "Sizzling Browni 1 320.00 320.00",
  "Affogal,1 160.00 160.00",
  "Walnut 3rownie 1 220.00 220.00",
  "Shake",
  "Belgium 1 210.G0 210.00",
  "Chocolate",
  "Shake",
  "Sub 1970.00",
  "Total Qty: 7",
  "Tutal",
  "SGST 2.5% 49.25",
  "CGST 2.5% 49.25",
  "Round of +0.50",
  "Grand Total 2069.00",
]);
assert.deepEqual(
  realCoffee.items.map((i) => i.name),
  [
    "Signatue Loaded Fries",
    "Cream Of Seafood Soup",
    "Beef Steak With Mashe Potatoes",
    "Sizzling Browni",
    "Affogal",
    "Walnut 3rownie Shake",
    "Belgium Chocolate Shake",
  ],
);
assert.equal(realCoffee.total, 2069);
assert.equal(realCoffee.verified, true);

console.log("receipt reader: phone readings OK");

// The website's own reader, on photos of the same two bills (2026-12-23). It drops the dot of
// "2." and can add a stray mark after a price.
const onWebsite = (chicken, kuttan) =>
  parseReceipt([
    "MUFEEDA",
    "FAMILY RESTAURANT",
    "GSTIN 32BLWPM0197A1Z4",
    "Date:09/12/26 13:02:16",
    "ITEM NAME QTY UPRICE",
    ...chicken,
    ...kuttan,
    "Net Qty:5 Total Ab ount :580",
    "G5T@5% :27.62",
    "Grand Total: 530.00",
  ]);
for (const m of [
  onWebsite(
    ["1 HYDERBADICHICKEN", "2.00 110.00 220.00"],
    ["2 HYDERBADI KUTTAN", "3 00 120.00 360.00"],
  ),
  onWebsite(["1.HYDERBADICHICKEN 2.00 ' 110.00b 220.00"], ["HYDERBADI KUTTAN 3.00 120.00 ' 360.00"]),
]) {
  assert.deepEqual(
    m.items.map((i) => [i.name, i.price]),
    [
      ["HYDERBADICHICKEN", 220],
      ["HYDERBADI KUTTAN", 360],
    ],
  );
  assert.equal(m.total, 580);
  assert.equal(m.verified, true);
}
console.log("receipt reader: website readings OK");

// MADE UP, not a real reading: a handwritten bill whose dish names (Malayalam) the reader
// can't read. Only the figures and the date come through; the bottom figure is the total.
const hand = parseReceipt(["12/12/26", "60", "~ 30", "120", ". 45", "255"]);
assert.deepEqual(
  hand.items.map((i) => [i.name, i.price]),
  [
    ["", 60],
    ["", 30],
    ["", 120],
    ["", 45],
  ],
);
assert.equal(hand.total, 255);
assert.equal(hand.verified, true);
// The shop's printed name above the first price stays the place, not that dish's name.
const pad = parseReceipt(["Hotel Sagar", "60", "~ 30", "90"]);
assert.equal(pad.place, "Hotel Sagar");
assert.deepEqual(
  pad.items.map((i) => [i.name, i.price]),
  [
    ["", 60],
    ["", 30],
  ],
);

// MADE UP: one name read, one not, and a printed total that both are needed for.
const mixed = parseReceipt(["Tea 30", "~~ 60", "Total 90"]);
assert.deepEqual(
  mixed.items.map((i) => [i.name, i.price]),
  [
    ["Tea", 30],
    ["", 60],
  ],
);
assert.equal(mixed.verified, true);

// MADE UP: prices only, nothing to check them against: shown, unchecked, to be named.
const loose = parseReceipt(["40", "70"]);
assert.deepEqual(
  loose.items.map((i) => [i.name, i.price]),
  [
    ["", 40],
    ["", 70],
  ],
);
assert.equal(loose.verified, false);

// MADE UP: a printed bill that adds up leaves stray figures (a table count) out.
const printed = parseReceipt([
  "Item Qty Amount",
  "Porotta 2 30.00",
  "Beef Fry 1 180.00",
  "4",
  "Sub Total 210.00",
]);
assert.deepEqual(
  printed.items.map((i) => [i.name, i.price]),
  [
    ["Porotta", 30],
    ["Beef Fry", 180],
  ],
);

// MADE UP, from how GPay, PhonePe and Paytm word a finished payment; no real screenshot yet.
assert.deepEqual(
  paymentFrom([
    "₹450",
    "Paid to",
    "Hotel Sagar",
    "hotelsagar@okaxis",
    "UPI transaction ID",
    "123456789012",
  ]),
  { to: "Hotel Sagar", amount: 450 },
);
assert.deepEqual(
  paymentFrom(["Payment Successful", "₹ 1,250.00", "Paid to Arya Bhavan (aryabhavan@ybl)"]),
  { to: "Arya Bhavan", amount: 1250 },
);
assert.deepEqual(paymentFrom(["Paid Successfully to", "MANDI HOUSE", "Rs. 780"]), {
  to: "MANDI HOUSE",
  amount: 780,
});
assert.equal(paymentFrom(["Hotel Sagar", "Menu", "Biryani 180"]), null);
assert.equal(paymentFrom(["Payment Successful", "Paid to Ravi"]), null); // no amount

// A payment screen is not read as a one-line bill; a bill that says "paid" stays a bill. MADE UP.
const shot = (rows) => paymentShot(rows, parseReceipt(rows));
assert.deepEqual(
  shot([
    "₹450",
    "Paid to",
    "Hotel Sagar",
    "hotelsagar@okaxis",
    "UPI transaction ID",
    "123456789012",
  ]),
  { to: "Hotel Sagar", amount: 450 },
);
assert.deepEqual(
  shot(["Payment Successful", "₹ 1,250.00", "Paid to Arya Bhavan (aryabhavan@ybl)"]),
  {
    to: "Arya Bhavan",
    amount: 1250,
  },
);
assert.deepEqual(shot(["Paid Successfully to", "MANDI HOUSE", "Rs. 780"]), {
  to: "MANDI HOUSE",
  amount: 780,
});
assert.equal(shot(["Hotel Sagar", "Tea 30", "Vada 40", "Total 70", "Amount paid Rs 70"]), null);
assert.equal(shot(["Hotel Sagar", "Tea 30", "Vada 40", "Paid Rs 75"]), null);

console.log("receipt reader: handwriting and payments (made-up cases) OK");
