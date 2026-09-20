import { useRef, useState } from "react";
import Tesseract from "tesseract.js";
import { Camera, Loader2, ScanLine, Check, X, Pencil, Users, Plus, FileText } from "lucide-react";
import { inr, type Dish } from "@/lib/splitclub";

type ParsedItem = {
  id: string;
  name: string;
  price: number;
  portions: number;
  wholeTable: boolean;
};

const MAX_WIDTH = 1200;
const JPEG_QUALITY = 0.7;

const SKIP_KEYWORDS = [
  "gst",
  "cgst",
  "sgst",
  "igst",
  "tax",
  "vat",
  "service charge",
  "service",
  "total",
  "subtotal",
  "sub total",
  "grand total",
  "amount",
  "balance",
  "cash",
  "change",
  "round",
  "invoice",
  "bill no",
  "table",
  "gstin",
  "phone",
  "thank",
  "qty",
  "rate",
  "discount",
];

const TAX_KEYWORDS = ["gst", "cgst", "sgst", "igst", "tax", "vat"];

/** Pull a trailing price off a receipt line, e.g. "Paneer Tikka  ₹280.00" -> {name, price}. */
function parseLine(raw: string): { name: string; price: number } | null {
  const line = raw.replace(/\s+/g, " ").trim();
  if (!line) return null;

  // Match the last number on the line (allows ₹, Rs, commas, decimals).
  const priceMatch = line.match(/(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*$/i);
  if (!priceMatch) return null;

  const price = Number((priceMatch[1] ?? "").replace(/,/g, ""));
  if (!price || price <= 0) return null;

  let name = line.slice(0, priceMatch.index ?? 0).trim();
  // Strip leading quantities like "2 x", "2x", "1.", bullets, item numbers.
  name = name
    .replace(/^\d+\s*[xX×*]\s*/, "")
    .replace(/^\d+[).\-]\s*/, "")
    .replace(/[₹|:*\-.\s]+$/, "")
    .replace(/^[₹|:*\-.\s]+/, "")
    .trim();

  if (name.length < 2) return null;
  // Reject lines that are basically just numbers/codes.
  if (!/[a-zA-Z]/.test(name)) return null;

  return { name, price };
}

function extractItems(text: string): {
  items: ParsedItem[];
  taxTotal: number;
  leftover: string[];
} {
  const lines = text.split(/\r?\n/);
  const items: ParsedItem[] = [];
  const leftover: string[] = [];
  let taxTotal = 0;

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+/g, " ").trim();
    if (!line) continue;

    const lower = line.toLowerCase();
    const parsed = parseLine(line);

    if (TAX_KEYWORDS.some((k) => lower.includes(k)) && parsed) {
      taxTotal += parsed.price;
      continue;
    }
    if (SKIP_KEYWORDS.some((k) => lower.includes(k))) continue;

    if (!parsed) {
      // Keep lines with letters around so the user can add them manually.
      if (/[a-zA-Z]{2,}/.test(line)) leftover.push(line);
      continue;
    }

    items.push({
      id: crypto.randomUUID(),
      name: parsed.name,
      price: parsed.price,
      portions: 1,
      wholeTable: false,
    });
  }

  return { items, taxTotal, leftover };
}

/** Downscale + compress on a hidden canvas to avoid mobile memory crashes. */
function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, MAX_WIDTH / img.width);
      const width = Math.round(img.width * scale);
      const height = Math.round(img.height * scale);

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Could not process the image."));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", JPEG_QUALITY));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read the image."));
    };
    img.src = url;
  });
}

export function ReceiptScanner({
  onAddItems,
  onDetectTax,
}: {
  onAddItems: (dishes: Dish[]) => void;
  onDetectTax?: (amount: number) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [review, setReview] = useState<ParsedItem[] | null>(null);
  const [leftover, setLeftover] = useState<string[]>([]);
  const [partial, setPartial] = useState(false);
  const [taxTotal, setTaxTotal] = useState(0);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (!file) return;

    setError("");
    setProgress(0);
    setScanning(true);
    try {
      setStatus("Compressing image…");
      const dataUrl = await compressImage(file);

      setStatus("Reading receipt text…");
      const { data } = await Tesseract.recognize(dataUrl, "eng", {
        logger: (m) => {
          if (m.status === "recognizing text") setProgress(m.progress);
        },
      });

      setStatus("Extracting items…");
      const text = data.text ?? "";
      const { items, taxTotal: tax, leftover: extra } = extractItems(text);

      // Resilient: never hard-fail if we got any text at all.
      if (items.length === 0 && extra.length === 0) {
        throw new Error("No text found. Try a clearer, well-lit photo.");
      }

      setTaxTotal(tax);
      setLeftover(extra);
      setPartial(items.length === 0 || extra.length > 0);
      setReview(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong scanning the receipt.");
    } finally {
      setScanning(false);
      setStatus("");
      setProgress(0);
    }
  };

  const updateItem = (id: string, patch: Partial<ParsedItem>) =>
    setReview((prev) => prev?.map((it) => (it.id === id ? { ...it, ...patch } : it)) ?? prev);

  const removeItem = (id: string) => setReview((prev) => prev?.filter((it) => it.id !== id) ?? prev);

  const addFromRaw = (line: string) => {
    const parsedName = line.replace(/\s+/g, " ").trim();
    setReview((prev) => [
      ...(prev ?? []),
      {
        id: crypto.randomUUID(),
        name: parsedName,
        price: 0,
        portions: 1,
        wholeTable: false,
      },
    ]);
    setLeftover((prev) => prev.filter((l) => l !== line));
  };

  const closeReview = () => {
    setReview(null);
    setLeftover([]);
    setPartial(false);
    setTaxTotal(0);
  };

  const confirm = () => {
    if (!review) return;
    const dishes: Dish[] = review
      .filter((it) => it.name.trim() && it.price > 0)
      .map((it) => {
        const slots = it.wholeTable ? 1 : it.portions;
        return {
          id: crypto.randomUUID(),
          name: it.name.trim(),
          price: it.price,
          portions: slots,
          claims: Array.from({ length: slots }, () => null),
          wholeTable: it.wholeTable || undefined,
        };
      });
    onAddItems(dishes);
    if (taxTotal > 0) onDetectTax?.(taxTotal);
    closeReview();
  };

  const reviewTotal = review?.reduce((sum, it) => sum + it.price, 0) ?? 0;
  const readyCount = review?.filter((it) => it.name.trim() && it.price > 0).length ?? 0;

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFile}
        className="hidden"
      />

      {scanning ? (
        <div className="relative overflow-hidden rounded-xl border border-neon/40 bg-card p-5">
          <div className="pointer-events-none absolute inset-0">
            <div className="scanline absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-neon/25 to-transparent" />
          </div>
          <div className="relative flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-neon" />
            <div className="flex-1 space-y-2">
              <p className="text-sm font-medium text-foreground">
                {status || "Scanning receipt…"}
                {status === "Reading receipt text…" && progress > 0
                  ? ` ${Math.round(progress * 100)}%`
                  : ""}
              </p>
              <div className="space-y-1.5">
                <div className="h-2.5 w-3/4 animate-pulse rounded bg-muted" />
                <div className="h-2.5 w-1/2 animate-pulse rounded bg-muted" />
                <div className="h-2.5 w-2/3 animate-pulse rounded bg-muted" />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border py-3 text-sm text-muted-foreground transition hover:border-neon/50 hover:text-foreground"
        >
          <Camera className="h-4 w-4 text-neon" /> Snap Receipt
        </button>
      )}

      {error && (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>
      )}

      {review && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="glass-card flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl">
            <header className="flex items-center justify-between gap-3 border-b border-border p-5">
              <div className="flex items-center gap-2">
                <ScanLine className="h-5 w-5 text-neon" />
                <div>
                  <h3 className="font-semibold leading-tight">Review scanned items</h3>
                  <p className="text-xs text-muted-foreground">
                    Fix names or split a dish before adding to the bill.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeReview}
                className="text-muted-foreground transition hover:text-foreground"
                aria-label="Close review"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {partial && (
                <p className="rounded-xl border border-neon/30 bg-neon/10 px-4 py-3 text-xs text-foreground">
                  Couldn&apos;t detect all lines cleanly. Here is the raw text — tap to add manually.
                </p>
              )}

              {review.length === 0 && leftover.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No items left. Close and try another photo.
                </p>
              )}

              {review.map((it) => (
                <div key={it.id} className="space-y-3 rounded-xl border border-border p-3">
                  <div className="grid grid-cols-[1fr_auto_auto] items-center gap-2">
                    <div className="relative">
                      <Pencil className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                      <input
                        value={it.name}
                        onChange={(e) => updateItem(it.id, { name: e.target.value })}
                        className="input-base pl-8"
                        aria-label="Dish name"
                      />
                    </div>
                    <input
                      value={String(it.price)}
                      onChange={(e) =>
                        updateItem(it.id, { price: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })
                      }
                      inputMode="decimal"
                      className="input-base w-24"
                      aria-label="Price"
                    />
                    <button
                      type="button"
                      onClick={() => removeItem(it.id)}
                      className="flex h-10 w-10 items-center justify-center rounded-lg border border-border text-muted-foreground transition hover:border-danger/50 hover:text-danger"
                      aria-label={`Remove ${it.name}`}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {[1, 2, 4].map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => updateItem(it.id, { portions: p, wholeTable: false })}
                        className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                          !it.wholeTable && it.portions === p
                            ? "border-neon bg-neon/15 text-neon"
                            : "border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {p === 1 ? "Whole" : p === 2 ? "Half (2)" : "Quarters (4)"}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => updateItem(it.id, { wholeTable: !it.wholeTable })}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition ${
                        it.wholeTable
                          ? "border-neon bg-neon/15 text-neon"
                          : "border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Users className="h-3 w-3" /> Whole table
                    </button>
                  </div>
                </div>
              ))}

              {leftover.length > 0 && (
                <div className="space-y-2 rounded-xl border border-dashed border-border p-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <FileText className="h-3.5 w-3.5 text-neon" /> Raw text — tap a line to add
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {leftover.map((line, i) => (
                      <button
                        key={`${line}-${i}`}
                        type="button"
                        onClick={() => addFromRaw(line)}
                        className="group flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-left text-sm text-muted-foreground transition hover:border-neon/50 hover:text-foreground"
                      >
                        <span className="truncate">{line}</span>
                        <Plus className="h-4 w-4 shrink-0 text-neon opacity-60 transition group-hover:opacity-100" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <footer className="space-y-3 border-t border-border p-5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">
                  {readyCount} item{readyCount === 1 ? "" : "s"} ready
                  {taxTotal > 0 ? ` · tax detected ${inr(taxTotal)}` : ""}
                </span>
                <span className="font-semibold">{inr(reviewTotal)}</span>
              </div>
              <button
                type="button"
                onClick={confirm}
                disabled={readyCount === 0}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-neon py-3 font-semibold text-neon-foreground shadow-neon transition hover:brightness-110 disabled:opacity-40"
              >
                <Check className="h-4 w-4" /> Add {readyCount} to bill
              </button>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
