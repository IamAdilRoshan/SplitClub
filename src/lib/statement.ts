/**
 * Read bank and UPI-app statements on the device. Everything here is plain text in, rows out:
 * no network, and nothing from a statement ever goes into an error message.
 * shortcut: pattern matching on common Indian layouts, not any bank's spec; the preview lets
 * people untick wrong rows, and a new layout means a new fixture in scripts/test-statement.mjs.
 */

export type Txn = {
  /** Local noon on the day of the payment. */
  date: number;
  amount: number;
  note: string;
  /** False when the file doesn't say whether the money went out or came in. */
  sure: boolean;
};

/** One run of text on a PDF page. */
export type Piece = { x: number; y: number; w: number; s: string };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const DATE_PATTERNS: [RegExp, (m: string[]) => [number, number, number]][] = [
  [/(\d{4})-(\d{1,2})-(\d{1,2})/, (m) => [+m[1]!, +m[2]!, +m[3]!]],
  // Day first, as Indian statements write it.
  [/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})/, (m) => [+m[3]!, +m[2]!, +m[1]!]],
  [/(\d{1,2})[\s/-]*([A-Za-z]{3,9})[\s,/'-]*(\d{4}|\d{2})/, (m) => [+m[3]!, month(m[2]!), +m[1]!]],
  [/([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})/, (m) => [+m[3]!, month(m[1]!), +m[2]!]],
];

function month(name: string): number {
  return MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
}

/** A date inside `text`; with `atStart`, only if the text begins with it. */
export function parseDate(text: string, atStart = true): number | null {
  const t = text.trim();
  for (const [re, order] of DATE_PATTERNS) {
    const m = re.exec(t);
    if (!m || (atStart && m.index > 0)) continue;
    const [year, mo, d] = order(m);
    const y = year < 100 ? year + 2000 : year;
    const date = new Date(y, mo - 1, d, 12);
    if (mo >= 1 && date.getMonth() === mo - 1 && y >= 2000 && y < 2100) return date.getTime();
  }
  return null;
}

/** "1,23,456.00 Dr", "₹ 250", "-40.5", "(99.00)". Null for anything that isn't just money. */
export function parseAmount(text: string): { value: number; mark: "dr" | "cr" | null } | null {
  const t = text.replace(/₹|rs\.?|inr|\s|,/gi, "");
  const m = /^(\()?([+-])?(\d{1,10}(?:\.\d{1,2})?)\)?(dr|cr)?\.?$/i.exec(t);
  if (!m) return null;
  const negative = Boolean(m[1]) || m[2] === "-";
  const mark = (m[4]?.toLowerCase() as "dr" | "cr" | undefined) ?? (negative ? "dr" : null);
  return { value: Number(m[3]), mark: m[2] === "+" ? "cr" : mark };
}

const NOISE =
  /^(upi|dr|cr|imps|neft|rtgs|pos|ecom|ach|nach|inb|mob|mmt|bil|p2m|p2a|p2v|na|to|by|transfer|payment|sent|debit|paid|using .*|ref.*|txn.*)$/i;
const BANK =
  /^(yesb|hdfc|sbin|icic|utib|fdrl|sibl|kkbk|punb|cnrb|barb|airp|pytm|idib|ubin|ioba|csbk|klgb|bkid|idfb|indb)[a-z0-9]*$/i;

/** Keep the shop or person; drop reference numbers, UPI IDs, bank codes and card digits. */
export function cleanNote(raw: string): string {
  if (/\batm\b|cash w(ith)?d(rawa)?l/i.test(raw)) return "ATM cash";
  const named = /(?:paid|sent|payment|money sent|transferred)\s+to\s+(.+)/i.exec(raw)?.[1];
  const words = (part: string) =>
    part
      .split(/\s+/)
      .filter((w) => !/@|\d{4,}|x{3,}/i.test(w) && !NOISE.test(w) && !BANK.test(w))
      .join(" ")
      .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.)]+$/gu, "");
  const parts = (named ?? raw).split(/[/|:*;]+|-+/).filter((p) => !p.includes("@"));
  const best = parts.map(words).find((p) => (p.match(/\p{L}/gu)?.length ?? 0) >= 2) ?? "";
  const tidy =
    best === best.toUpperCase()
      ? best.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase())
      : best;
  return tidy.slice(0, 80) || "Bank spend";
}

const HEAD = {
  date: /date/i,
  type: /dr\s*\/\s*cr|cr\s*\/\s*dr|^type$|txn type|transaction type/i,
  debit: /withdraw|debit|\bdr\b|paid out/i,
  credit: /deposit|credit|\bcr\b|paid in/i,
  balance: /balance/i,
  amount: /amount|\bamt\b/i,
  note: /narration|description|particular|details|remarks|merchant|payee|activity/i,
};

function columns(header: string[]) {
  const used = new Set<number>();
  const find = (re: RegExp) => {
    const i = header.findIndex((h, n) => !used.has(n) && re.test(h));
    if (i >= 0) used.add(i);
    return i;
  };
  const type = find(HEAD.type);
  const date = find(HEAD.date);
  const note = find(HEAD.note);
  const balance = find(HEAD.balance);
  const debit = find(HEAD.debit);
  const credit = find(HEAD.credit);
  const amount = find(HEAD.amount);
  return { type, date, note, balance, debit, credit, amount };
}

const isHeader = (cells: string[]) =>
  cells.some((c) => HEAD.date.test(c)) &&
  cells.some((c) => HEAD.debit.test(c) || HEAD.amount.test(c));

/** Money going out, from a table with a header row (CSV, Excel, or a rebuilt PDF table). */
export function fromTable(rows: string[][]): Txn[] {
  const at = rows.findIndex(isHeader);
  if (at < 0) return [];
  const c = columns(rows[at]!);
  const out: Txn[] = [];
  let balance: number | null = null;
  for (const row of rows.slice(at + 1)) {
    const cell = (i: number) => (i >= 0 ? (row[i] ?? "").trim() : "");
    // Excel stores dates as day numbers counted from 1899-12-30.
    const serial = /^\d{5}(\.\d+)?$/.test(cell(c.date)) ? Number(cell(c.date)) : 0;
    const date = serial
      ? new Date(1899, 11, 30 + Math.floor(serial), 12).getTime()
      : parseDate(cell(c.date));
    const left = parseAmount(cell(c.balance))?.value ?? null;
    const before = balance;
    if (left !== null) balance = left;
    if (date === null) continue;
    const raw = cell(c.note) || [...row].sort((a, b) => b.length - a.length)[0] || "";
    let value = 0;
    let sure = true;
    if (c.debit >= 0) value = parseAmount(cell(c.debit))?.value ?? 0;
    else {
      const a = parseAmount(cell(c.amount));
      if (!a) continue;
      const type = cell(c.type);
      let mark = a.mark;
      if (/^d|debit|paid/i.test(type)) mark = "dr";
      else if (/^c|credit|received/i.test(type)) mark = "cr";
      if (!mark && left !== null && before !== null) mark = left < before ? "dr" : "cr";
      if (mark === "cr") continue;
      value = a.value;
      sure = mark === "dr";
    }
    if (value > 0) out.push({ date, amount: value, note: cleanNote(raw), sure });
  }
  return out;
}

/** Text pieces of one PDF page → lines, top to bottom, each left to right. */
export function toLines(pieces: Piece[]): Piece[][] {
  const lines: Piece[][] = [];
  for (const p of [...pieces].filter((p) => p.s.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const line = lines.at(-1);
    if (line && Math.abs(line[0]!.y - p.y) < 3) line.push(p);
    else lines.push([p]);
  }
  return lines.map((l) => l.sort((a, b) => a.x - b.x));
}

/** A PDF table has no cells: put each piece under the heading it lines up with best. */
function pdfTable(lines: Piece[][]): string[][] {
  const joined = (line: Piece[]) => {
    const cells: Piece[] = [];
    for (const p of line) {
      const last = cells.at(-1);
      if (last && p.x - (last.x + last.w) < 4) {
        last.s += ` ${p.s}`;
        last.w = p.x + p.w - last.x;
      } else cells.push({ ...p });
    }
    return cells;
  };
  const at = lines.findIndex((l) => isHeader(joined(l).map((c) => c.s)));
  if (at < 0) return [];
  const heads = joined(lines[at]!);
  const gap = (p: Piece, h: Piece) =>
    Math.min(
      Math.abs(p.x - h.x),
      Math.abs(p.x + p.w - (h.x + h.w)),
      Math.abs(p.x + p.w / 2 - (h.x + h.w / 2)),
    );
  const rows = [heads.map((h) => h.s)];
  for (const line of lines.slice(at + 1)) {
    const cells = heads.map(() => "");
    for (const p of joined(line)) {
      let best = 0;
      for (let i = 1; i < heads.length; i++) if (gap(p, heads[i]!) < gap(p, heads[best]!)) best = i;
      cells[best] = `${cells[best]} ${p.s}`.trim();
    }
    rows.push(cells);
  }
  return rows;
}

const RUPEES = /(?:₹|rs\.?|inr|debit\s*[^\d\s]?)\s*([\d,]+(?:\.\d{1,2})?)/i;

/** UPI app history (Google Pay, PhonePe, Paytm): blocks around "Paid to …". */
function fromUpiApp(text: string[]): Txn[] {
  const out: Txn[] = [];
  text.forEach((line, i) => {
    const paid = /(?:paid|money sent|sent|payment)\s+to\s+(.+)/i.exec(line);
    if (!paid) return;
    const near = (order: number[]) => order.map((d) => text[i + d] ?? "");
    const money = near([0, 1, -1, 2])
      .map((l) => RUPEES.exec(l))
      .find(Boolean);
    const date = near([0, -1, -2, 1, 2])
      .map((l) => parseDate(l, false))
      .find((d) => d !== null);
    const amount = Number(money?.[1]?.replace(/,/g, ""));
    if (!date || !(amount > 0)) return;
    const name = paid[1]!.replace(RUPEES, "").replace(/\b(debit|credit)\b.*$/i, "");
    out.push({ date, amount, note: cleanNote(name), sure: true });
  });
  return out;
}

/** Bank lines with no readable heading: date, words, amount, running balance. */
function fromDatedLines(text: string[]): Txn[] {
  const out: Txn[] = [];
  let balance: number | null = null;
  for (const line of text) {
    const date = parseDate(line);
    if (date === null) continue;
    const money = [...line.matchAll(/[\d,]+\.\d{2}(?:\s*(?:dr|cr))?/gi)];
    if (money.length === 0) continue;
    const parsed = money.map((m) => parseAmount(m[0])!).filter(Boolean);
    const paid = parsed.length > 1 ? parsed.at(-2)! : parsed[0]!;
    const left = parsed.length > 1 ? parsed.at(-1)!.value : null;
    let mark = paid.mark;
    if (!mark && left !== null && balance !== null) mark = left < balance ? "dr" : "cr";
    if (left !== null) balance = left;
    if (mark === "cr" || !(paid.value > 0)) continue;
    const words = line
      .slice(0, money[0]!.index)
      .replace(/^\S+(\s+\d{2}[/.-]\d{2}[/.-]\d{2,4})?/, "");
    out.push({ date, amount: paid.value, note: cleanNote(words), sure: mark === "dr" });
  }
  return out;
}

/** A whole PDF: try each way of reading it and keep the one that finds the most payments. */
export function fromPdf(pages: Piece[][]): Txn[] {
  const lines = pages.flatMap(toLines);
  const text = lines.map((l) => l.map((p) => p.s).join(" "));
  const tries = [fromTable(pdfTable(lines)), fromUpiApp(text), fromDatedLines(text)];
  return tries.reduce((best, t) => (t.length > best.length ? t : best));
}

/** Comma, tab or semicolon separated text, with quotes. */
export function csvRows(text: string): string[][] {
  const head = text.split("\n").slice(0, 40).join("\n");
  const sep = [",", "\t", ";"].sort((a, b) => head.split(b).length - head.split(a).length)[0]!;
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep || ch === "\n") {
      rows.at(-1)!.push(cell.trim());
      cell = "";
      if (ch === "\n") rows.push([]);
    } else if (ch !== "\r") cell += ch;
  }
  rows.at(-1)!.push(cell.trim());
  return rows;
}

const unescape = (s: string) =>
  s
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .trim();

/** Many banks' ".xls" downloads are really a web page with a table. */
export function htmlRows(text: string): string[][] {
  return [...text.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((r) =>
    [...r[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => unescape(c[1]!)),
  );
}

/** The files inside a zip that `want` asks for, unpacked with the platform's own inflater. */
async function unzip(bytes: Uint8Array, want: (name: string) => boolean) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("That Excel file is damaged. Download it again, or try the CSV.");
  let at = view.getUint32(end + 16, true);
  const files = new Map<string, string>();
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (!want(name)) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.slice(start, start + size);
    const plain =
      method === 0
        ? data
        : new Uint8Array(
            await new Response(
              new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")),
            ).arrayBuffer(),
          );
    files.set(name, new TextDecoder().decode(plain));
  }
  return files;
}

export async function xlsxRows(bytes: Uint8Array): Promise<string[][]> {
  const sheet = /^xl\/worksheets\/sheet\d+\.xml$/;
  const files = await unzip(bytes, (n) => n === "xl/sharedStrings.xml" || sheet.test(n));
  const text = (xml: string) =>
    [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unescape(m[1]!)).join("");
  const shared = [...(files.get("xl/sharedStrings.xml") ?? "").matchAll(/<si>[\s\S]*?<\/si>/g)].map(
    (m) => text(m[0]),
  );
  const first = [...files.keys()].filter((n) => sheet.test(n)).sort()[0];
  return [...(files.get(first ?? "") ?? "").matchAll(/<row[\s\S]*?<\/row>/g)].map((row) => {
    const cells: string[] = [];
    for (const c of row[0].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /r="([A-Z]+)/.exec(c[1]!)?.[1] ?? "";
      const col = [...ref].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const body = c[2] ?? "";
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "";
      const value = /t="s"/.test(c[1]!)
        ? (shared[Number(v)] ?? "")
        : /t="inlineStr"/.test(c[1]!)
          ? text(body)
          : unescape(v);
      if (col >= 0 && col < 60) cells[col] = value;
    }
    return Array.from(cells, (x) => x ?? "");
  });
}

/** Any statement that isn't a PDF. */
export async function fromSheet(bytes: Uint8Array): Promise<Txn[]> {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return fromTable(await xlsxRows(bytes));
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf)
    throw new Error("This is an old Excel file. Download the PDF instead, or save it as CSV.");
  const text = new TextDecoder().decode(bytes);
  return fromTable(/<tr[\s>]/i.test(text) ? htmlRows(text) : csvRows(text));
}

/**
 * A stable id per payment, so loading the same file twice adds nothing. `nth` keeps two
 * identical payments on one day (two chais) apart.
 */
export function withIds(txns: Txn[]): (Txn & { id: string })[] {
  const seen = new Map<string, number>();
  return txns.map((t) => {
    const key = `${new Date(t.date).toDateString()}|${t.amount}|${t.note.toLowerCase()}`;
    const nth = seen.get(key) ?? 0;
    seen.set(key, nth + 1);
    let h = 0x811c9dc5;
    for (const ch of `${key}|${nth}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
    return { ...t, id: `st_${h.toString(36)}_${Math.floor(t.date / 86_400_000)}` };
  });
}
