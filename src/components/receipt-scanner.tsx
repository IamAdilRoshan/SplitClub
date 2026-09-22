import { useRef, useState } from "react";
import { Camera, Loader2, ScanLine, Check, X, Pencil, Users, Plus, KeyRound } from "lucide-react";
import { inr, type Dish } from "@/lib/splitclub";

type ParsedItem = {
  id: string;
  name: string;
  price: number;
  portions: number;
  wholeTable: boolean;
};

type GeminiReceipt = {
  restaurant_name: string | null;
  items: { title?: string; name?: string; price: number }[];
  subtotal: number | null;
  cgst: number | null;
  sgst: number | null;
  gst_total: number | null;
  service_charge: number | null;
  discount: number | null;
  grand_total: number | null;
};

const MAX_WIDTH = 1200;
const JPEG_QUALITY = 0.8;
const API_KEY_STORAGE = "splitclub_gemini_key";
const MODEL = "gemini-3.5-flash-lite";

const SYSTEM_PROMPT = `You are a receipt parsing engine. Analyze this image and extract the bill line items and tax breakdown into raw JSON with NO markdown formatting:
{
  "restaurant_name": "string or null",
  "items": [
    { "title": "Item name", "price": 0.00 }
  ],
  "subtotal": 0.00,
  "cgst": 0.00,
  "sgst": 0.00,
  "gst_total": 0.00,
  "service_charge": 0.00,
  "discount": 0.00,
  "grand_total": 0.00
}
Rules:
- Extract the primary store or restaurant brand name from the top header of the receipt as "restaurant_name" (fallback to "Restaurant Bill" if unreadable).
- Only include actual dishes, drinks, or retail items in items array with "title" and "price".
- Look for CGST, SGST, GST, VAT, Service Charge, and Discounts.
- If no tax or GST line item exists on the receipt, return 0.00 for cgst, sgst, and gst_total.
- If CGST and SGST are listed as percentages or currency amounts, compute the total GST amount in currency as gst_total.
- Ensure grand_total equals subtotal + gst_total + service_charge - discount.
- Ignore store addresses, phone numbers, invoice IDs, dates, and payment metadata.`;

const ENV_API_KEY =
  (import.meta.env["VITE_GEMINI_API_KEY"] as string | undefined)?.trim() ||
  "REMOVED_KEY";

export function getStoredKey(): string {
  if (ENV_API_KEY) return ENV_API_KEY;
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(API_KEY_STORAGE)?.trim() || "";
}

export async function parseReceiptImage(file: File): Promise<{
  restaurantName: string | null;
  dishes: Dish[];
  gstTotal: number;
  serviceCharge: number;
}> {
  const apiKey = getStoredKey();
  if (!apiKey) {
    throw new Error("Gemini API key is required. Please set VITE_GEMINI_API_KEY or configure it in settings.");
  }
  const { base64, mimeType } = await compressImage(file);
  const data = await callGemini(apiKey, base64, mimeType);
  const rawItems = data.items || (data as any).dishes || (data as any).line_items || [];
  const dishes: Dish[] = rawItems
    .filter((it: any) => it && (it.title || it.name || it.description || it.item || it.label))
    .map((it: any) => {
      const rawName = String(it.title || it.name || it.description || it.item || it.label || "").trim();
      const rawPrice = Number(it.price ?? it.amount ?? it.cost ?? it.value) || 0;
      return {
        id: crypto.randomUUID(),
        name: rawName || "Item",
        price: rawPrice > 0 ? rawPrice : 0,
        portions: 1,
        claims: [null],
      };
    });

  const computedGst =
    typeof data.gst_total === "number"
      ? data.gst_total
      : (data.cgst || 0) + (data.sgst || 0);

  return {
    restaurantName: data.restaurant_name?.trim() || null,
    dishes,
    gstTotal: computedGst,
    serviceCharge: typeof data.service_charge === "number" ? data.service_charge : 0,
  };
}

/** Downscale + compress on a hidden canvas, return { dataUrl, base64, mimeType }. */
function compressImage(file: File): Promise<{ base64: string; mimeType: string }> {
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
      const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
      resolve({ base64: dataUrl.split(",")[1] ?? "", mimeType: "image/jpeg" });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read the image."));
    };
    img.src = url;
  });
}

/** Extract the first JSON object from a possibly noisy model response. */
function extractJson(text: string): GeminiReceipt {
  let cleaned = text.trim();
  cleaned = cleaned
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1)
    throw new Error("Couldn't read the receipt. Try a clearer photo.");
  const slice = cleaned.slice(start, end + 1);
  return JSON.parse(slice) as GeminiReceipt;
}

async function callGemini(
  apiKey: string,
  base64: string,
  mimeType: string,
): Promise<GeminiReceipt> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(
    apiKey,
  )}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: SYSTEM_PROMPT }, { inline_data: { mime_type: mimeType, data: base64 } }],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    let detail = "";
    try {
      const errJson = await res.json();
      detail = errJson?.error?.message ?? "";
    } catch {
      /* ignore */
    }
    if (res.status === 400 || res.status === 403) {
      throw new Error(detail || "Invalid Gemini API key. Update it and try again.");
    }
    throw new Error(detail || `Gemini request failed (${res.status}).`);
  }

  const json = await res.json();
  const text: string | undefined =
    json?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ??
    undefined;
  if (!text) throw new Error("Gemini returned no text. Try another photo.");
  return extractJson(text);
}

export type ExtractedTaxDetails = {
  gstTotal: number;
  serviceCharge: number;
  discount: number;
  subtotal: number;
  grandTotal: number;
  gstPercent: number;
  includeTax?: boolean;
  restaurantName?: string | null;
};

export function ReceiptScanner({
  onAddItems,
  onDetectTax,
}: {
  onAddItems: (dishes: Dish[]) => void;
  onDetectTax?: (extracted: ExtractedTaxDetails) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const pendingFileRef = useRef<File | null>(null);
  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [review, setReview] = useState<ParsedItem[] | null>(null);
  const [restaurant, setRestaurant] = useState<string | null>(null);

  const [includeTax, setIncludeTax] = useState<boolean>(false);
  const [gstAmount, setGstAmount] = useState<number>(0);
  const [serviceChargeAmount, setServiceChargeAmount] = useState<number>(0);
  const [discountAmount, setDiscountAmount] = useState<number>(0);

  const [showKeyModal, setShowKeyModal] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const hasEnvKey = Boolean(ENV_API_KEY);

  const runScan = async (file: File, apiKey: string) => {
    setError("");
    setScanning(true);
    try {
      setStatus("Compressing image…");
      const { base64, mimeType } = await compressImage(file);

      setStatus("Reading receipt with Gemini…");
      const data = await callGemini(apiKey, base64, mimeType);

      setStatus("Extracting items…");
      const rawItems = data.items || (data as any).dishes || (data as any).line_items || [];
      const items: ParsedItem[] = rawItems
        .filter((it: any) => it && (it.title || it.name || it.description || it.item || it.label))
        .map((it: any) => {
          const rawName = String(it.title || it.name || it.description || it.item || it.label || "").trim();
          const rawPrice = Number(it.price ?? it.amount ?? it.cost ?? it.value) || 0;
          return {
            id: crypto.randomUUID(),
            name: rawName || "Item",
            price: rawPrice > 0 ? rawPrice : 0,
            portions: 1,
            wholeTable: false,
          };
        });

      if (items.length === 0) {
        throw new Error("No items detected. Try a clearer, well-lit photo of the itemized bill.");
      }

      setRestaurant(data.restaurant_name?.trim() || null);
      const computedGst =
        typeof data.gst_total === "number"
          ? data.gst_total
          : (data.cgst || 0) + (data.sgst || 0);

      setGstAmount(computedGst);
      setIncludeTax(computedGst > 0);
      setServiceChargeAmount(typeof data.service_charge === "number" ? data.service_charge : 0);
      setDiscountAmount(typeof data.discount === "number" ? data.discount : 0);
      setReview(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong scanning the receipt.");
    } finally {
      setScanning(false);
      setStatus("");
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (!file) return;

    const apiKey = getStoredKey();
    if (!apiKey) {
      pendingFileRef.current = file;
      setShowKeyModal(true);
      return;
    }
    await runScan(file, apiKey);
  };

  const saveKeyAndScan = async () => {
    const key = keyInput.trim();
    if (!key) return;
    window.localStorage.setItem(API_KEY_STORAGE, key);
    setShowKeyModal(false);
    setKeyInput("");
    const file = pendingFileRef.current;
    pendingFileRef.current = null;
    if (file) await runScan(file, key);
  };

  const openScanner = () => {
    if (!getStoredKey()) {
      pendingFileRef.current = null;
      setShowKeyModal(true);
      return;
    }
    fileRef.current?.click();
  };

  const updateItem = (id: string, patch: Partial<ParsedItem>) =>
    setReview((prev) => prev?.map((it) => (it.id === id ? { ...it, ...patch } : it)) ?? prev);

  const removeItem = (id: string) =>
    setReview((prev) => prev?.filter((it) => it.id !== id) ?? prev);

  const addBlank = () =>
    setReview((prev) => [
      ...(prev ?? []),
      { id: crypto.randomUUID(), name: "", price: 0, portions: 1, wholeTable: false },
    ]);

  const closeReview = () => {
    setReview(null);
    setRestaurant(null);
    setIncludeTax(false);
    setGstAmount(0);
    setServiceChargeAmount(0);
    setDiscountAmount(0);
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

    if (onDetectTax) {
      const foodSubtotal = dishes.reduce((sum, d) => sum + d.price, 0);
      const effectiveGst = includeTax ? gstAmount : 0;
      const computedGrand = foodSubtotal + effectiveGst + serviceChargeAmount - discountAmount;
      const pct = foodSubtotal > 0 && includeTax ? Math.round((effectiveGst / foodSubtotal) * 100) : 0;
      onDetectTax({
        gstTotal: effectiveGst,
        includeTax,
        serviceCharge: serviceChargeAmount,
        discount: discountAmount,
        subtotal: foodSubtotal,
        grandTotal: computedGrand,
        gstPercent: pct,
        restaurantName: restaurant,
      });
    }

    closeReview();
  };

  const reviewTotal = review?.reduce((sum, it) => sum + it.price, 0) ?? 0;
  const readyCount = review?.filter((it) => it.name.trim() && it.price > 0).length ?? 0;
  const effectiveGstAmount = includeTax ? gstAmount : 0;
  const computedGrandTotal = reviewTotal + effectiveGstAmount + serviceChargeAmount - discountAmount;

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
              <p className="text-sm font-medium text-foreground">{status || "Scanning receipt…"}</p>
              <div className="space-y-1.5">
                <div className="h-2.5 w-3/4 animate-pulse rounded bg-muted" />
                <div className="h-2.5 w-1/2 animate-pulse rounded bg-muted" />
                <div className="h-2.5 w-2/3 animate-pulse rounded bg-muted" />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openScanner}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-dashed border-border py-3 text-sm text-muted-foreground transition hover:border-neon/50 hover:text-foreground"
          >
            <Camera className="h-4 w-4 text-neon" /> Snap Receipt
          </button>
          {!hasEnvKey && (
            <button
              type="button"
              onClick={() => {
                setKeyInput(getStoredKey());
                pendingFileRef.current = null;
                setShowKeyModal(true);
              }}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-border text-muted-foreground transition hover:border-neon/50 hover:text-foreground"
              aria-label="Gemini API key settings"
              title="Gemini API key"
            >
              <KeyRound className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {showKeyModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="glass-card w-full max-w-md rounded-t-2xl p-5 sm:rounded-2xl">
            <header className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-neon" />
                <h3 className="font-semibold">Gemini API key</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowKeyModal(false);
                  setKeyInput("");
                }}
                className="text-muted-foreground transition hover:text-foreground"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            <p className="mb-3 text-xs text-muted-foreground">
              Paste your Google Gemini API key to scan receipts. It&apos;s stored only in this
              browser (localStorage) and used to call the Gemini vision API directly.
            </p>
            <input
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) saveKeyAndScan();
              }}
              type="password"
              placeholder="AIza…"
              className="input-base w-full"
              aria-label="Gemini API key"
              autoFocus
            />
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-block text-xs text-neon hover:underline"
            >
              Get a free key from Google AI Studio →
            </a>
            <button
              type="button"
              onClick={saveKeyAndScan}
              disabled={!keyInput.trim()}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-neon py-3 font-semibold text-neon-foreground shadow-neon transition hover:brightness-110 disabled:opacity-40"
            >
              <Check className="h-4 w-4" /> Save & scan
            </button>
          </div>
        </div>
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
                    {restaurant ? `${restaurant} · ` : ""}Fix names or split a dish before adding.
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
              {review.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No items left. Add one below or close and try another photo.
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
                        placeholder="Item name"
                        className="input-base pl-8"
                        aria-label="Dish name"
                      />
                    </div>
                    <input
                      value={String(it.price)}
                      onChange={(e) =>
                        updateItem(it.id, {
                          price: Number(e.target.value.replace(/[^\d.]/g, "")) || 0,
                        })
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

              <button
                type="button"
                onClick={addBlank}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border py-2.5 text-sm text-muted-foreground transition hover:border-neon/50 hover:text-foreground"
              >
                <Plus className="h-4 w-4 text-neon" /> Add item manually
              </button>
            </div>

            {/* Verification Input Chips Section */}
            <footer className="space-y-4 border-t border-border p-5 bg-background/90">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-wider text-muted-foreground font-medium block">
                    Verify Extra Charges &amp; Tax
                  </span>
                  <label className="flex items-center gap-2 cursor-pointer text-xs">
                    <input
                      type="checkbox"
                      checked={includeTax}
                      onChange={(e) => setIncludeTax(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-border accent-[var(--neon)]"
                    />
                    <span className="font-semibold text-foreground">Include Tax / GST</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="glass-card p-2.5 space-y-1">
                    <span className="text-muted-foreground block text-[10px]">SUBTOTAL (ITEMS)</span>
                    <span className="font-bold text-foreground text-sm">{inr(reviewTotal)}</span>
                  </div>

                  <div className={`glass-card p-2.5 space-y-1 border-neon/30 ${!includeTax ? "opacity-50" : ""}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground block text-[10px]">GST / TAX (₹)</span>
                      <div className="flex gap-1">
                        {[0, 5, 12, 18].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => {
                              if (pct === 0) {
                                setIncludeTax(false);
                                setGstAmount(0);
                              } else {
                                setIncludeTax(true);
                                setGstAmount(Math.round(reviewTotal * (pct / 100)));
                              }
                            }}
                            className="rounded px-1.5 py-0.5 text-[9px] font-semibold border border-neon/40 bg-neon/10 text-neon hover:brightness-110"
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="number"
                      value={includeTax ? gstAmount || "" : 0}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 0;
                        setGstAmount(val);
                        if (!includeTax && val > 0) setIncludeTax(true);
                      }}
                      disabled={!includeTax}
                      placeholder="0"
                      className="input-base text-xs py-1 h-7 font-bold text-neon disabled:opacity-50"
                    />
                  </div>

                  <div className="glass-card p-2.5 space-y-1">
                    <span className="text-muted-foreground block text-[10px]">SERVICE CHARGE / TIP (₹)</span>
                    <input
                      type="number"
                      value={serviceChargeAmount || ""}
                      onChange={(e) => setServiceChargeAmount(Number(e.target.value) || 0)}
                      placeholder="0"
                      className="input-base text-xs py-1 h-7 font-semibold"
                    />
                  </div>

                  <div className="glass-card p-2.5 space-y-1 border-neon/40 bg-neon/10">
                    <span className="text-muted-foreground block text-[10px]">GRAND TOTAL</span>
                    <span className="font-bold text-neon text-sm">{inr(computedGrandTotal)}</span>
                  </div>
                </div>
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
