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

const SKIP =
  /\b(bill\s*no|invoice|table|tbl|date|time|gstin|fssai|phone|ph|tel|mob|cashier|captain|waiter|steward|kot|order\s*no|token|pax|covers?|hsn|qty|rate|thank|visit|cash|card|upi|paid|change|balance|tender)\b/i;

export function parseReceipt(rows: string[]): ReadBill {
  const out: ReadBill = { items: [], tax: 0, service: 0, fees: 0, discount: 0, total: null };
  for (const raw of rows) {
    const row = raw.replace(/\s+/g, " ").trim();
    const m = NUM.exec(row);
    if (!m) continue;
    const amount = toNum(m[1]!);
    if (!(amount > 0)) continue;
    const label = row.slice(0, m.index).trim();
    const l = label.toLowerCase();

    if (/round/.test(l)) continue;
    if (/sub\s*-?\s*total|item\s*total|food\s*total/.test(l)) continue;
    if (/total|net\s*amount|amount\s*payable|bill\s*amount|grand/.test(l)) {
      out.total = Math.max(out.total ?? 0, amount);
      continue;
    }
    if (/\b(c\s*gst|s\s*gst|i\s*gst|u\s*gst|gst|vat|tax)\b/.test(l)) {
      // "CGST 2.5% 41.75": the last number is the rupees, the % is just the rate.
      out.tax += amount;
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
    // An item needs a name: at least 3 letters once quantities and rates are stripped.
    const name = label
      .replace(/\b\d+(\.\d+)?\b/g, " ")
      .replace(/[^a-z0-9 &()'/.-]/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    if ((name.match(/[a-z]/gi) ?? []).length < 3) continue;
    out.items.push({ name: name.slice(0, 60), price: Math.round(amount * 100) / 100 });
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  out.tax = r2(out.tax);
  out.service = r2(out.service);
  out.fees = r2(out.fees);
  out.discount = r2(out.discount);
  return out;
}
