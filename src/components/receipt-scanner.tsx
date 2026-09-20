import { useRef, useState } from "react";
import { Camera, Loader2, ScanLine, Check, X, Pencil, Users } from "lucide-react";
import { inr, type Dish } from "@/lib/splitclub";

type ParsedItem = {
  id: string;
  name: string;
  price: number;
  portions: number;
  wholeTable: boolean;
};

const OCR_ENDPOINT = "https://api.ocr.space/parse/image";
const OCR_API_KEY =
  (import.meta.env["VITE_OCR_SPACE_API_KEY"] as string | undefined)?.trim() || "helloworld";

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

function extractItems(text: string): { items: ParsedItem[]; taxTotal: number } {
  const lines = text.split(/\r?\n/);
  const items: ParsedItem[] = [];
  let taxTotal = 0;

  for (const line of lines) {
    const lower = line.toLowerCase();
    const parsed = parseLine(line);

    if (TAX_KEYWORDS.some((k) => lower.includes(k)) && parsed) {
      taxTotal += parsed.price;
      continue;
    }
    if (SKIP_KEYWORDS.some((k) => lower.includes(k))) continue;
    if (!parsed) continue;

    items.push({
      id: crypto.randomUUID(),
      name: parsed.name,
      price: parsed.price,
      portions: 1,
      wholeTable: false,
    });
  }

  return { items, taxTotal };
}

function toDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Could not read the image."));
    reader.readAsDataURL(file);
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
  const [error, setError] = useState("");
  const [review, setReview] = useState<ParsedItem[] | null>(null);
  const [taxTotal, setTaxTotal] = useState(0);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (!file) return;

    setError("");
    setScanning(true);
    try {
      const dataUrl = await toDataUrl(file);
      const body = new FormData();
      body.append("base64Image", dataUrl);
      body.append("language", "eng");
      body.append("isTable", "true");
      body.append("OCREngine", "2");
      body.append("apikey", OCR_API_KEY);

      const res = await fetch(OCR_ENDPOINT, { method: "POST", body });
      const data = await res.json();

      if (data.IsErroredOnProcessing) {
        const msg = Array.isArray(data.ErrorMessage) ? data.ErrorMessage.join(" ") : data.ErrorMessage;
        throw new Error(msg || "OCR could not read this image.");
      }

      const parsedText: string = data.ParsedResults?.[0]?.ParsedText ?? "";
      if (!parsedText.trim()) throw new Error("No text found. Try a clearer, well-lit photo.");

      const { items, taxTotal: tax } = extractItems(parsedText);
      if (items.length === 0) throw new Error("Couldn't spot any dish lines. Add them manually or retry.");

      setTaxTotal(tax);
      setReview(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong scanning the receipt.");
    } finally {
      setScanning(false);
    }
  };

  const updateItem = (id: string, patch: Partial<ParsedItem>) =>
    setReview((prev) => prev?.map((it) => (it.id === id ? { ...it, ...patch } : it)) ?? prev);

  const removeItem = (id: string) => setReview((prev) => prev?.filter((it) => it.id !== id) ?? prev);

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
    setReview(null);
    setTaxTotal(0);
  };

  const reviewTotal = review?.reduce((sum, it) => sum + it.price, 0) ?? 0;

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
              <p className="text-sm font-medium text-foreground">Scanning receipt lines…</p>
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
                onClick={() => setReview(null)}
                className="text-muted-foreground transition hover:text-foreground"
                aria-label="Close review"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {review.length === 0 && (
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
            </div>

            <footer className="space-y-3 border-t border-border p-5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">
                  {review.length} item{review.length === 1 ? "" : "s"}
                  {taxTotal > 0 ? ` · tax detected ${inr(taxTotal)}` : ""}
                </span>
                <span className="font-semibold">{inr(reviewTotal)}</span>
              </div>
              <button
                type="button"
                onClick={confirm}
                disabled={review.length === 0}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-neon py-3 font-semibold text-neon-foreground shadow-neon transition hover:brightness-110 disabled:opacity-40"
              >
                <Check className="h-4 w-4" /> Add {review.length} to bill
              </button>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
