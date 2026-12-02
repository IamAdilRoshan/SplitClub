/**
 * Turns the text read from a photo of a restaurant bill into bill lines.
 * shortcut: keyword and layout heuristics tuned for Indian printed bills; expect to fix a line
 * or two by hand. Upgrade to a model if bills come out wrong too often.
 */

export type ReadBill = {
  items: { name: string; price: number }[];
  /** CGST + SGST (+ IGST/VAT) printed on the bill. */
  tax: number;
  service: number;
  /** Delivery, packing, platform fees. */
  fees: number;
  discount: number;
  /** The bill's own grand total, to check our sum against. */
  total: number | null;
  /** Restaurant name from the top of the bill, if one was readable. */
  place: string;
};

type Box = { text: string; top: number; bottom: number; left: number };

/**
 * OCR returns names and prices as separate columns; put back together the pieces that sit on
 * the same printed row (their vertical centres are within half a line of each other).
 */
export function rowsFromBoxes(boxes: Box[]): string[] {
  const sorted = [...boxes].sort((a, b) => a.top + a.bottom - (b.top + b.bottom));
  const rows: Box[][] = [];
  for (const b of sorted) {
    const mid = (b.top + b.bottom) / 2;
    const row = rows.at(-1);
    const prev = row?.[0];
    if (prev && Math.abs(mid - (prev.top + prev.bottom) / 2) <= (prev.bottom - prev.top) / 2)
      row!.push(b);
    else rows.push([b]);
  }
  return rows.map((r) =>
    r
      .sort((a, b) => a.left - b.left)
      .map((b) => b.text)
      .join(" "),
  );
}

// "1,23,456.50" → 123456.5. Last number on the row is its amount.
const NUM = /(\d[\d,]*(?:\.\d{1,2})?)(?!.*\d)/;
const toNum = (s: string) => parseFloat(s.replace(/,/g, ""));

// Header and footer lines that carry numbers but aren't money: licence numbers, phone numbers,
// reference numbers, token numbers, cash tendered. Whole words only, so dishes like
// "Dates Shake" or "Lichi Juice" aren't mistaken for "Date" or "Lic. No".
const SKIP =
  /\b(bill\s*no|invoice|ref(\s*no)?|table|tbl|date|time|gstin|gst\s*no|fssai?|lic(ence|ense)?|sac|hsn|phone|ph|tel|mob(ile)?|contact|cashier|captain|waiter|steward|served|server|terminal|kot|order\s*no|token|pax|covers?|qty|rate|particulars|thank|visit|cash|card|upi|paid|change|balance|tender|received|remarks?|name)\b/i;

/** A money amount as printed on a bill: up to 6 digits, optionally ".00". IDs are longer. */
const isMoney = (s: string) => /^\d{1,3}(,\d{2,3})*(\.\d{1,2})?$|^\d{1,6}(\.\d{1,2})?$/.test(s);

export function parseReceipt(rows: string[]): ReadBill {
  const out: ReadBill = {
    items: [],
    tax: 0,
    service: 0,
    fees: 0,
    discount: 0,
    total: null,
    place: placeFrom(rows),
  };
  let taxParts = 0;
  let taxTotal: number | null = null;
  const candidates: { name: string; price: number; decimals: boolean }[] = [];

  for (const raw of rows) {
    const row = raw.replace(/\s+/g, " ").trim();
    const m = NUM.exec(row);
    if (!m || !isMoney(m[1]!)) continue;
    const amount = toNum(m[1]!);
    if (!(amount > 0)) continue;
    const label = row.slice(0, m.index).trim();
    const l = label.toLowerCase();

    if (/round/.test(l)) continue;
    if (/sub\s*-?\s*total|item\s*total|food\s*total/.test(l)) continue;
    // "Total Tax to be collected 38.70" is the tax, already summed; it wins over CGST + SGST.
    if (/total\s*tax|tax\s*total|total\s*gst/.test(l)) {
      taxTotal = amount;
      continue;
    }
    if (/total|net\s*amount|amount\s*payable|bill\s*amount|grand/.test(l)) {
      out.total = Math.max(out.total ?? 0, amount);
      continue;
    }
    if (/\b(c\s*gst|s\s*gst|i\s*gst|u\s*gst|gst|vat|tax)\b/.test(l)) {
      // "CGST 2.5% 41.75": the last number is the rupees, the % is just the rate.
      taxParts += amount;
      continue;
    }
    if (/service/.test(l)) {
      out.service += amount;
      continue;
    }
    if (/deliver|packing|packaging|platform|handling|convenience/.test(l)) {
      out.fees += amount;
      continue;
    }
    if (/discount|offer|coupon|promo/.test(l)) {
      out.discount += amount;
      continue;
    }
    if (SKIP.test(l)) continue;
    // Item name: drop the rate and quantity columns at the end, keep numbers inside the name
    // ("Biggest Deal (10 Pcs) 599.00 1" → "Biggest Deal (10 Pcs)").
    const name = label
      .replace(/(\s+[\d.,]+)+$/, "")
      .replace(/[^a-z0-9 &()'/.%-]/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    if ((name.match(/[a-z]/gi) ?? []).length < 3) continue;
    candidates.push({ name: name.slice(0, 60), price: amount, decimals: /\.\d{2}$/.test(m[1]!) });
  }

  // Bills that print "599.00" for items print every item that way; plain numbers are notes
  // under an item ("Pav Bun 6", "Chicken - Spicy 10").
  const withDecimals = candidates.filter((c) => c.decimals);
  let items = withDecimals.length > 0 ? withDecimals : candidates;
  // Nothing on the bill costs more than the whole bill.
  const total = out.total;
  if (total) items = items.filter((c) => c.price <= total);
  out.items = items.map(({ name, price }) => ({ name, price: Math.round(price * 100) / 100 }));

  const r2 = (n: number) => Math.round(n * 100) / 100;
  out.tax = r2(taxTotal ?? taxParts);
  out.service = r2(out.service);
  out.fees = r2(out.fees);
  out.discount = r2(out.discount);
  return out;
}

/** The restaurant's name: the first plain text line at the top (no digits, not a heading). */
export function placeFrom(rows: string[]): string {
  for (const raw of rows.slice(0, 8)) {
    const row = raw.trim();
    if (/\d/.test(row) || (row.match(/[a-z]/gi) ?? []).length < 3) continue;
    if (/tax\s*invoice|invoice|bill|receipt|welcome|gstin|original|duplicate/i.test(row)) continue;
    return row.slice(0, 80);
  }
  return "";
}
