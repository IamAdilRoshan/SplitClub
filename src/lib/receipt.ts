/**
 * Turns the text read from a photo of a restaurant bill into bill lines, on the phone.
 *
 * Instead of rules for each restaurant, it leans on what printed bills share:
 * - items sit between the column header ("Item … Amount") and the first summary line
 *   (Sub Total / GST / Total), and each item’s amount is the last number on its row;
 * - the item amounts add up to the subtotal (or to the total minus taxes and charges).
 * That last check picks out the real items when stray numbers (phone, licence, notes) get in,
 * and tells the user whether the result can be trusted.
 * shortcut: printed bills only; handwritten bills and very crumpled photos still need fixing
 * by hand.
 */

export type ReadBill = {
  /**
   * `pieces`: the line’s quantity column ("Bun 20.00 × 5"); 1 when it’s one dish. A piece count
   * in the name ("Biggest Deal (10 Pcs)") is not a quantity.
   */
  items: { name: string; price: number; pieces: number }[];
  /** CGST + SGST (+ IGST/VAT) printed on the bill. */
  tax: number;
  service: number;
  /** Delivery, packing, platform fees. */
  fees: number;
  discount: number;
  /** The printed prices already include the GST, so none is added on top. */
  taxIncluded: boolean;
  /** The bill’s own grand total, to check our sum against. */
  total: number | null;
  /** Restaurant name from the top of the bill, if one was readable. */
  place: string;
  /** True when the items add up exactly to the bill’s own subtotal or total. */
  verified: boolean;
  /** The date printed on the bill (midday that day), when one was readable and sensible. */
  date: number | null;
};

export type Box = {
  text: string;
  top: number;
  bottom: number;
  left: number;
  right: number;
  /** Slope of the text line (radians), when the reader gives its corners. */
  angle?: number | undefined;
};

/**
 * OCR returns names and prices as separate pieces; put back together the pieces that sit on
 * the same printed row. Photos are rarely straight, so positions are first turned by the
 * typical slope of the text, then pieces whose centres are within half a line share a row.
 */
export function rowsFromBoxes(boxes: Box[]): string[] {
  const angles = boxes
    .map((b) => b.angle)
    .filter((a): a is number => typeof a === "number")
    .sort((a, b) => a - b);
  const tilt = angles.length ? angles[Math.floor(angles.length / 2)]! : 0;
  const placed = boxes.map((b) => {
    const cx = (b.left + b.right) / 2;
    const cy = (b.top + b.bottom) / 2;
    return {
      text: b.text,
      x: cx * Math.cos(tilt) + cy * Math.sin(tilt),
      y: cy * Math.cos(tilt) - cx * Math.sin(tilt),
      h: b.bottom - b.top,
    };
  });
  placed.sort((a, b) => a.y - b.y);
  const rows: (typeof placed)[] = [];
  for (const p of placed) {
    const row = rows.at(-1);
    const first = row?.[0];
    if (first && Math.abs(p.y - first.y) <= Math.min(first.h, p.h) / 2) row!.push(p);
    else rows.push([p]);
  }
  return rows.map((r) =>
    r
      .sort((a, b) => a.x - b.x)
      .map((p) => p.text)
      .join(" "),
  );
}

// "1,23,456.50" → 123456.5. The last number on a row is its amount.
const NUM = /(\d[\d,]*(?:\.\d{1,2})?)(?!.*\d)/;
const toNum = (s: string) => parseFloat(s.replace(/,/g, ""));

/** A money amount as printed on a bill: up to 6 digits, optionally ".00". IDs are longer. */
const isMoney = (s: string) => /^\d{1,3}(,\d{2,3})*(\.\d{1,2})?$|^\d{1,6}(\.\d{1,2})?$/.test(s);

/**
 * Common reading slips inside numbers: "1OO.00" → "100.00", "2l5.50" → "215.50", "75 .00" →
 * "75.00". Only touches tokens that are clearly meant to be numbers.
 */
function fixDigits(row: string): string {
  return row
    .replace(/(\d)\s+\.(\d{2})\b/g, "$1.$2")
    .replace(/\b[\dOoIl|]+\.[\dOo]{2}\b/g, (t) =>
      /\d/.test(t) ? t.replace(/[Oo]/g, "0").replace(/[Il|]/g, "1") : t,
    );
}

// Header and footer lines that carry numbers but aren’t money: licence numbers, phone numbers,
// reference numbers, token numbers, cash tendered. Whole words only, so dishes like
// "Dates Shake" or "Lichi Juice" aren’t mistaken for "Date" or "Lic. No".
const SKIP =
  /\b(bill\s*no|invoice|ref(\s*no)?|table|tbl|date|time|gstin|gst\s*no|fssai?|lic(ence|ense)?|sac|hsn|phone|ph|tel|mob(ile)?|contact|cashier|captain|waiter|steward|served|server|terminal|kot|order\s*no|token|pax|covers?|particulars|thank|visit|cash|card|upi|paid|change|balance|tender|received|remarks?|name)\b/i;

/** The column header above the items: "Item Qty Rate Amount", "Particulars … Amt". */
const HEADER =
  /\b(item|items|particulars|description|dish|menu)\b.*\b(amount|amt|price|total|qty|rate)\b/i;

type Kind =
  "item" | "subtotal" | "total" | "taxTotal" | "tax" | "service" | "fees" | "discount" | "skip";

type Line = {
  kind: Kind;
  name: string;
  amount: number;
  decimals: boolean;
  /** "Bun 20.00 5 100.00": rate × qty = amount, a strong sign this is an item. */
  rateQty: boolean;
  /** Quantity column, when rate × qty = amount. */
  qty: number;
};

function classify(label: string): Kind {
  // "G5T" and "5GST" are GST and SGST with the S misread.
  const l = label
    .toLowerCase()
    .replace(/\bg5t\b/, "gst")
    .replace(/\b5gst\b/, "sgst");
  if (/round/.test(l)) return "skip";
  if (/sub\s*-?\s*total|item\s*total|food\s*total|gross/.test(l)) return "subtotal";
  if (/total\s*tax|tax\s*total|total\s*gst/.test(l)) return "taxTotal";
  if (/total|net\s*(amount|payable)|amount\s*payable|bill\s*amount|grand|payable/.test(l))
    return "total";
  if (/\b(c\s*gst|s\s*gst|i\s*gst|u\s*gst|gst|vat|tax|cess)\b/.test(l)) return "tax";
  if (/service/.test(l)) return "service";
  if (/deliver|packing|packaging|platform|handling|convenience|container/.test(l)) return "fees";
  if (/discount|offer|coupon|promo|less\b/.test(l)) return "discount";
  if (SKIP.test(l)) return "skip";
  return "item";
}

/** Item name: drop the rate / qty columns and currency signs, keep numbers inside the name. */
const cleanName = (label: string) =>
  label
    // Rate and quantity columns, smudged ones too ("320. C0", "210.CG0").
    .replace(/(\s+(rs\.?|₹|inr|(?=\S*\d)[\dOoCcGg.,(]+))+$/i, "")
    .replace(/(rs\.?|₹)\s*$/i, "")
    .replace(/[^a-z0-9 &()'/.%+-]/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    // A quantity of 1 the reader stuck to the name ("With1", "Affogal,1").
    .replace(/(?<=[a-z]) ?1$/i, "");

function readLine(raw: string): Line | null {
  const row = fixDigits(raw.replace(/\s+/g, " ").trim());
  const m = NUM.exec(row);
  if (!m || !isMoney(m[1]!)) return null;
  const amount = toNum(m[1]!);
  if (!(amount > 0)) return null;
  const label = row.slice(0, m.index).trim();
  const nums = [...label.matchAll(/[\d.,]+/g)]
    .map((m) => ({ n: toNum(m[0]), at: m.index }))
    .filter((x) => x.n > 0)
    .slice(-2);
  const [a, b] = nums.map((x) => x.n);
  const rateQty = a !== undefined && b !== undefined && Math.abs(a * b - amount) < 0.6;
  // Of rate and qty, the quantity is the small whole number.
  const qty = rateQty ? Math.min(...[a, b].filter((n) => Number.isInteger(n)), Infinity) : 1;
  return {
    kind: classify(label),
    // Known columns are cut off whole, with any stray marks between them.
    name: cleanName(rateQty && nums[0]!.at > 2 ? label.slice(0, nums[0]!.at) : label),
    amount,
    decimals: /\.\d{2}$/.test(m[1]!),
    rateQty,
    qty: Number.isFinite(qty) ? qty : 1,
  };
}

const close = (a: number, b: number) => Math.abs(a - b) < 0.6;
const sum = (xs: Line[]) => xs.reduce((s, x) => s + x.amount, 0);

/**
 * The items whose amounts add up to `target`, dropping as few lines as possible (at most two),
 * least item-like first. Null if no such set.
 */
function matchTotal(cands: Line[], target: number): Line[] | null {
  if (close(sum(cands), target)) return cands;
  // Lines without paise on a bill that prints paise are usually notes under an item.
  const strong = cands.filter((c) => c.decimals || c.rateQty);
  if (strong.length && strong.length < cands.length && close(sum(strong), target)) return strong;
  const n = cands.length;
  if (n > 40) return null;
  for (let i = 0; i < n; i++) {
    const rest = cands.filter((_, k) => k !== i);
    if (close(sum(rest), target)) return rest;
  }
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const rest = cands.filter((_, k) => k !== i && k !== j);
      if (close(sum(rest), target)) return rest;
    }
  return null;
}

/** "1." before a dish (also read as "J." or "l."): not part of the name or a figure. */
const SERIAL = /^\s*(\d{1,2}|[JIl|])[.)]\s*(?=[a-z]{2})/i;
/** "Net Qty :5": a count of dishes, not money. */
const COUNT = /\b(net|total)\s*(qty|quantity|items)\b\s*[:.]?\s*\d+(\.\d+)?/i;

export function parseReceipt(rows: string[]): ReadBill {
  const out: ReadBill = {
    items: [],
    tax: 0,
    service: 0,
    fees: 0,
    discount: 0,
    taxIncluded: false,
    total: null,
    place: placeFrom(rows),
    verified: false,
    date: dateFrom(rows),
  };

  // Item names that wrap onto two rows are one item: a row of words with no amount, followed
  // by a row with just an amount, or by the rest of the name when the first row clearly
  // breaks off ("Paneer Butter Masala with" / "Butter Naan Combo 340.00").
  const joined: string[] = [];
  // In a numbered list, "1." can lose its dot and come back as a lone "J" or "l".
  const numbered = rows.some((r) => /^\s*\d{1,2}[.)]\s*[a-z]{2}/i.test(r));
  for (const row of rows) {
    const unnumbered = numbered ? row.replace(/^\s*[JIl|]\s+(?=[A-Za-z]{3})/, "") : row;
    const raw = unnumbered.replace(SERIAL, "").replace(COUNT, "").trim();
    const amountOnly = !/[a-z]{3}/i.test(raw.replace(/\b(rs|inr)\b/gi, ""));
    // Over a row of quantity, rate and amount, "2 Hyderabadi Kuttan" is dish number 2.
    const columns = amountOnly && (raw.match(/\d[\d.,]*/g)?.length ?? 0) >= 3;
    const prev = columns
      ? joined.at(-1)?.replace(/^\s*\d{1,2}\s+(?=[a-z]{3})/i, "")
      : joined.at(-1);
    const brokenOff = /(\bwith|\band|\bof|\bin|[&,/(+-])\s*$/i.test(prev ?? "");
    if (
      prev !== undefined &&
      // The shop’s name over a handwritten price isn’t that dish’s name.
      prev !== out.place &&
      !NUM.test(prev) &&
      /[a-z]{3}/i.test(prev) &&
      !HEADER.test(prev) &&
      (amountOnly || brokenOff) &&
      NUM.test(raw)
    )
      joined[joined.length - 1] = `${prev} ${raw}`;
    else joined.push(raw);
  }

  // The item area: after the column header, before the first summary line. Without a header,
  // everything before the first summary line.
  const headerAt = joined.findIndex(
    (r) => HEADER.test(r) && !NUM.test(r.replace(/\b\d{1,2}\b/g, "")),
  );
  const lines = joined.map((r, i) => ({ i, line: readLine(r) }));
  const firstSummary = lines.find(
    (x) => x.i > headerAt && x.line && x.line.kind !== "item" && x.line.kind !== "skip",
  )?.i;

  let subtotal: number | null = null;
  let taxParts = 0;
  let taxTotal: number | null = null;
  const cands: Line[] = [];
  // Prices in the item area with no readable name: handwriting, or a script the reader
  // doesn't know. Kept apart, in row order, and only used when they make the bill add up.
  const bare: Line[] = [];
  const rowOf = new Map<Line, number>();
  // The dish the next row of bare words belongs to ("Signature 320.00" / "Loaded Fries").
  let above: Line | null = null;
  for (const { i, line } of lines) {
    const text = joined[i]!;
    if (!line) {
      // Only under a column header: without one, shop details look the same as names.
      if (above && /[a-z]{3}/i.test(text) && !/\d/.test(text) && classify(text) === "item")
        above.name = `${above.name} ${cleanName(text)}`;
      else above = null;
      continue;
    }
    above = null;
    switch (line.kind) {
      case "subtotal":
        subtotal ??= line.amount;
        break;
      case "total":
        out.total = Math.max(out.total ?? 0, line.amount);
        break;
      case "taxTotal":
        taxTotal = line.amount;
        break;
      case "tax":
        taxParts += line.amount;
        break;
      case "service":
        out.service += line.amount;
        break;
      case "fees":
        out.fees += line.amount;
        break;
      case "discount":
        out.discount += line.amount;
        break;
      case "item": {
        const inArea = i > headerAt && (firstSummary === undefined || i < firstSummary);
        if (!inArea) break;
        rowOf.set(line, i);
        if ((line.name.match(/[a-z]/gi) ?? []).length >= 2) {
          cands.push(line);
          if (headerAt >= 0) above = line;
        }
        // A date or a time is not a price.
        else if (!/\d{1,2}:\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/.test(text)) bare.push(line);
      }
    }
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  out.tax = r2(taxTotal ?? taxParts);
  out.service = r2(out.service);
  out.fees = r2(out.fees);
  out.discount = r2(out.discount);

  // Nothing on the bill costs more than the whole bill.
  let items = out.total ? cands.filter((c) => c.amount <= out.total!) : cands;
  // What the items should add up to: the printed subtotal, or the total less the extras.
  const targets = [
    subtotal,
    out.total !== null ? out.total - out.tax - out.service - out.fees + out.discount : null,
  ].filter((t): t is number => t !== null && t > 0);
  let match: Line[] | null = null;
  // Every dish adds up to the total although GST is printed: the prices already include it.
  const gross = out.total !== null ? out.total - out.service - out.fees + out.discount : null;
  if (out.tax > 1 && gross !== null && close(sum(items), gross)) {
    match = items;
    out.tax = 0;
    out.taxIncluded = true;
  }
  // The reader can misread the grand total. When the dishes add up to a figure printed
  // elsewhere, and the GST is exactly what’s inside that figure, the figure is the total.
  const all = sum(items);
  const inside = [5, 12, 18].some((r) => Math.abs((all * r) / (100 + r) - out.tax) < 0.05);
  const printed = lines.some((x) => x.line && !items.includes(x.line) && close(x.line.amount, all));
  if (!match && out.tax > 1 && inside && printed) {
    match = items;
    out.total = r2(all);
    out.tax = 0;
    out.taxIncluded = true;
  }
  for (const t of match ? [] : targets) {
    match = matchTotal(items, t);
    if (match) break;
    // The total is often rounded (₹812.70 printed as ₹813).
    if (t !== subtotal) {
      for (const d of [-1, -0.5, 0.5, 1]) {
        match = matchTotal(items, t + d);
        if (match) break;
      }
      if (match) break;
    }
  }
  // Handwritten bills: the prices often read where the names don't. Lines without a name count
  // when they make the bill add up, or when no line had a readable name at all.
  let pricesOnly = false;
  if (!match && bare.length) {
    const withBare = [...items, ...bare.filter((b) => !out.total || b.amount <= out.total)].sort(
      (a, b) => rowOf.get(a)! - rowOf.get(b)!,
    );
    const last = withBare.at(-1)!;
    const rest = withBare.slice(0, -1);
    if (
      out.total === null &&
      subtotal === null &&
      rest.length >= 2 &&
      close(sum(rest), last.amount)
    ) {
      // The bottom figure is the sum of those above it: the total, written without a word.
      match = rest;
      out.total = r2(last.amount);
    } else {
      for (const t of targets) {
        match = matchTotal(withBare, t);
        if (match) break;
      }
    }
    if (!match && !items.length) {
      items = withBare;
      pricesOnly = true;
    }
  }
  if (match) {
    items = match;
    out.verified = true;
  } else if (!pricesOnly) {
    // Couldn’t make it add up: keep the most item-like lines and let the user check.
    const strong = items.filter((c) => c.decimals || c.rateQty);
    if (strong.length) items = strong;
  }
  // Round-off (or a slightly misread GST line) goes into GST, so the sum is what was paid.
  if (match && out.tax > 0 && out.total !== null) {
    const due = r2(out.total - (sum(items) + out.service + out.fees - out.discount));
    if (due > 0 && Math.abs(due - out.tax) <= 1.01) out.tax = due;
  }
  out.items = items.map((c) => {
    // Several of something (5 buns) is split by pieces; 20 at most. A price read without its
    // name gets an empty one, for the user to type.
    const name = bare.includes(c) ? "" : c.name.slice(0, 60);
    return { name, price: r2(c.amount), pieces: Math.min(20, c.qty) };
  });
  return out;
}

/**
 * A UPI payment screenshot (GPay, PhonePe, Paytm…): who was paid and how much. Used when a
 * photo has no bill lines. Null unless it reads as a payment with a rupee amount.
 * shortcut: written from how these apps word their success screens, not from real
 * screenshots; check it against real ones and adjust.
 */
export function paymentFrom(rows: string[]): { to: string; amount: number } | null {
  const text = rows.join("\n");
  if (!/\b(paid|payment\s+success\w*|successful(ly)?|completed|sent|debited)\b/i.test(text))
    return null;
  // The amount carries a rupee sign: "₹450", "₹ 1,250.00", "Rs. 450".
  const money = /(?:₹|\brs\.?|\binr)\s*(\d[\d,]*(?:\.\d{1,2})?)/i.exec(text);
  const amount = money ? toNum(money[1]!) : NaN;
  if (!(amount > 0) || !isMoney(money![1]!)) return null;
  let to = "";
  for (const [i, row] of rows.entries()) {
    // "Paid to", "Paid successfully to", "Sent to", "Payment to", "To: …", name on the same row
    // or the next one.
    const m = /^(?:paid\s+(?:successfully\s+)?to|sent\s+to|payment\s+to|to)\b[\s:]*(.*)$/i.exec(
      row.trim(),
    );
    if (!m) continue;
    to = m[1] || rows[i + 1] || "";
    break;
  }
  to = to
    .replace(/\S+@\S+/g, " ") // a UPI ID beside the name
    .replace(/[^\p{L}\p{N} &'.-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  return { to, amount: Math.round(amount * 100) / 100 };
}

/**
 * The photo is a payment screenshot rather than a bill: it reads as a payment, says who was paid
 * or holds just one amount, and doesn’t add up the way a bill does. A bill that says "Amount paid
 * Rs 780" under its items stays a bill.
 */
export function paymentShot(rows: string[], bill: ReadBill) {
  const payment = paymentFrom(rows);
  return payment && !bill.verified && (payment.to || bill.items.length <= 1) ? payment : null;
}

/** The restaurant’s name: the first plain text line at the top (no digits, not a heading). */
export function placeFrom(rows: string[]): string {
  for (const raw of rows.slice(0, 8)) {
    const row = raw.trim();
    if (/\d/.test(row) || (row.match(/[a-z]/gi) ?? []).length < 3) continue;
    if (/tax\s*invoice|invoice|bill|receipt|welcome|gstin|original|duplicate|estimate/i.test(row))
      continue;
    return row.slice(0, 80);
  }
  return "";
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * The bill’s date, day first as on Indian bills: "29/11/2026", "29-11-26", "29.11.2026",
 * "29 Nov 2026". Null if none is found or it’s in the future or over a year old.
 */
export function dateFrom(rows: string[], now = Date.now()): number | null {
  for (const row of rows) {
    let d: number | undefined;
    let m: number | undefined;
    let y: number | undefined;
    const num = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/.exec(row);
    const word = /\b(\d{1,2})[ -]?([a-z]{3})[a-z]*[ ,-]*(\d{4}|\d{2})\b/i.exec(row);
    if (num) [d, m, y] = [Number(num[1]), Number(num[2]), Number(num[3])];
    else if (word && MONTHS.includes(word[2]!.toLowerCase()))
      [d, m, y] = [Number(word[1]), MONTHS.indexOf(word[2]!.toLowerCase()) + 1, Number(word[3])];
    if (d === undefined || m === undefined || y === undefined) continue;
    if (y < 100) y += 2000;
    const t = new Date(y, m - 1, d, 12);
    // Rejects 31/02 (rolls over) and slips like a licence number that look like a date.
    if (t.getDate() !== d || t.getMonth() !== m - 1) continue;
    if (t.getTime() > now || t.getTime() < now - 366 * 86_400_000) continue;
    return t.getTime();
  }
  return null;
}
