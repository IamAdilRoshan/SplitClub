import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Minus,
  Plus,
  QrCode,
  Rocket,
  Share2,
  Sparkles,
  Trash2,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ReceiptScanner } from "@/components/receipt-scanner";
import { PartyChannelManager } from "@/lib/realtime";
import { saveBillToSupabase } from "@/lib/db";
import {
  getProfile,
  makeRoomCode,
  saveBill,
  saveProfile,
  setGuestName,
  inr,
  type Bill,
  type Dish,
} from "@/lib/splitclub";

import { useAuth } from "@/context/AuthContext";

export const Route = createFileRoute("/create")({
  head: () => ({
    meta: [
      { title: "Create a bill — SplitClub" },
      {
        name: "description",
        content:
          "Set up your restaurant bill, add dishes with quarter-plate portions, and launch a room QR.",
      },
      { property: "og:title", content: "Create a bill — SplitClub" },
      {
        property: "og:description",
        content: "Host a table, add dishes, and generate a 6-digit room code.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CreateBill,
});

function CreateBill() {
  const navigate = useNavigate();
  const { user, profile: authProfile } = useAuth();
  const [restaurant, setRestaurant] = useState("");
  const [upi, setUpi] = useState("");
  const [hostName, setHostName] = useState("");
  const [items, setItems] = useState<Dish[]>([]);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [portions, setPortions] = useState(1);
  const [wholeTable, setWholeTable] = useState(false);
  const [error, setError] = useState("");

  const [includeTax, setIncludeTax] = useState(false);
  const [taxRateInput, setTaxRateInput] = useState("0");
  const [serviceChargeInput, setServiceChargeInput] = useState("");

  useEffect(() => {
    const p = getProfile();
    const nameToUse = authProfile?.displayName || p.name;
    const upiToUse = authProfile?.upiId || p.upi;
    const defaultTip = authProfile?.defaultTipPercent ?? p.defaultTipPercent;
    if (nameToUse) setHostName(nameToUse);
    if (upiToUse) setUpi(upiToUse);
    if (typeof defaultTip === "number" && defaultTip > 0 && !serviceChargeInput) {
      // Set service charge input initial state if default tip is set
      setServiceChargeInput("");
    }
  }, [authProfile]);

  const addDish = () => {
    const value = Number(price);
    if (!name.trim() || !value || value <= 0) {
      setError("Add a dish name and a price above zero.");
      return;
    }
    const slots = wholeTable ? 1 : portions;
    setItems((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: name.trim(),
        price: value,
        portions: slots,
        claims: Array.from({ length: slots }, () => null),
        wholeTable: wholeTable || undefined,
      },
    ]);
    setName("");
    setPrice("");
    setPortions(1);
    setWholeTable(false);
    setError("");
  };

  const [launchedBill, setLaunchedBill] = useState<Bill | null>(null);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  const launch = async () => {
    if (!restaurant.trim() || !upi.trim()) {
      setError("Restaurant name and host UPI ID are required.");
      return;
    }
    if (items.length === 0) {
      setError("Add at least one dish before launching.");
      return;
    }
    setSaving(true);
    const code = makeRoomCode().toUpperCase();
    const taxNum = includeTax ? Number(taxRateInput) : 0;
    const scNum = Number(serviceChargeInput);

    const newBill: Bill = {
      code,
      restaurant: restaurant.trim(),
      upi: upi.trim(),
      hostName: hostName.trim() || undefined,
      items,
      createdAt: Date.now(),
      taxRate: !isNaN(taxNum) && taxNum >= 0 ? taxNum : 0,
      serviceCharge: !isNaN(scNum) && scNum > 0 ? scNum : undefined,
    };

    saveBill(newBill);
    if (hostName.trim()) {
      setGuestName(code, hostName.trim());
      const profile = getProfile();
      saveProfile({ ...profile, name: hostName.trim(), upi: upi.trim() });
    }

    // Persist to Supabase Database
    await saveBillToSupabase(newBill, user?.id);

    setSaving(false);
    navigate({
      to: "/bill/$code",
      params: { code },
      search: { host: 1 },
    });
  };

  const copyCode = (codeText: string) => {
    navigator.clipboard?.writeText(codeText);
    setCopied(true);
    toast.success("Room code copied to clipboard!");
    setTimeout(() => setCopied(false), 2000);
  };

  const total = items.reduce((sum, i) => sum + i.price, 0);

  return (
    <main className="relative min-h-screen bg-[#F8F9FA] text-slate-900 antialiased selection:bg-lime-200 overflow-x-hidden">
      {/* Diffuse Ambient Background Glows */}
      <div className="pointer-events-none absolute -top-16 -left-16 h-80 w-80 rounded-full bg-[#D9F99D]/40 blur-[80px]" />
      <div className="pointer-events-none absolute top-36 -right-20 h-80 w-80 rounded-full bg-[#E0E7FF]/50 blur-[90px]" />
      <div className="pointer-events-none absolute bottom-20 left-4 h-72 w-72 rounded-full bg-[#DDD6FE]/30 blur-[90px]" />

      <div className="relative z-10 mx-auto w-full max-w-xl space-y-6 px-5 py-8 pb-36 font-sans">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-slate-900 uppercase tracking-wider transition"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Dashboard
        </Link>

        <header className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">Host a new bill</h1>
          <p className="text-xs font-medium text-slate-400">
            Nothing is pre-filled — this table is yours.
          </p>
        </header>

        <section className="bg-white/85 backdrop-blur-xl border border-white/90 shadow-[0_12px_36px_rgba(0,0,0,0.03)] rounded-3xl p-5 space-y-4">
          <Field label="Merchant / Place / Bill Title">
            <input
              value={restaurant}
              onChange={(e) => setRestaurant(e.target.value)}
              placeholder="Empire Store / Uber Trip / Dinner"
              className="w-full bg-white/80 border border-slate-200/80 rounded-2xl px-4 py-3.5 text-slate-900 placeholder:text-slate-400 text-sm shadow-[0_2px_8px_rgba(0,0,0,0.02)] backdrop-blur-md focus:border-lime-400 focus:ring-2 focus:ring-lime-300/30 outline-none transition"
            />
          </Field>
          <Field label="Host UPI ID">
            <input
              value={upi}
              onChange={(e) => setUpi(e.target.value)}
              placeholder="name@okhdfcbank"
              className="w-full bg-white/80 border border-slate-200/80 rounded-2xl px-4 py-3.5 text-slate-900 placeholder:text-slate-400 text-sm shadow-[0_2px_8px_rgba(0,0,0,0.02)] backdrop-blur-md focus:border-lime-400 focus:ring-2 focus:ring-lime-300/30 outline-none transition"
            />
          </Field>
          <Field label="Your name (host)">
            <input
              value={hostName}
              onChange={(e) => setHostName(e.target.value)}
              placeholder="Who's hosting?"
              className="w-full bg-white/80 border border-slate-200/80 rounded-2xl px-4 py-3.5 text-slate-900 placeholder:text-slate-400 text-sm shadow-[0_2px_8px_rgba(0,0,0,0.02)] backdrop-blur-md focus:border-lime-400 focus:ring-2 focus:ring-lime-300/30 outline-none transition"
            />
          </Field>

          {/* Tax / GST Card */}
          <div className="space-y-3 rounded-2xl border border-white/90 bg-white/75 p-4 shadow-sm backdrop-blur-md">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeTax}
                  onChange={(e) => setIncludeTax(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-lime-500"
                />
                <span className="text-sm font-semibold text-slate-800">Include Tax / GST</span>
              </label>
              <span className="text-xs font-medium text-slate-400">
                {includeTax ? `${taxRateInput || 0}% Tax applied` : "No Tax (₹0)"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="GST / Tax (%)">
                <input
                  value={taxRateInput}
                  onChange={(e) => {
                    setTaxRateInput(e.target.value.replace(/[^\d.]/g, ""));
                    if (!includeTax) setIncludeTax(true);
                  }}
                  disabled={!includeTax}
                  inputMode="decimal"
                  placeholder="0"
                  className="w-full bg-white/80 border border-slate-200/80 rounded-2xl px-4 py-3 text-slate-900 placeholder:text-slate-400 text-sm shadow-[0_2px_8px_rgba(0,0,0,0.02)] backdrop-blur-md focus:border-lime-400 focus:ring-2 focus:ring-lime-300/30 outline-none transition disabled:opacity-40"
                />
              </Field>
              <Field label="Service Charge / Tip (₹)">
                <input
                  value={serviceChargeInput}
                  onChange={(e) => setServiceChargeInput(e.target.value.replace(/[^\d.]/g, ""))}
                  inputMode="decimal"
                  placeholder="0"
                  className="w-full bg-white/80 border border-slate-200/80 rounded-2xl px-4 py-3 text-slate-900 placeholder:text-slate-400 text-sm shadow-[0_2px_8px_rgba(0,0,0,0.02)] backdrop-blur-md focus:border-lime-400 focus:ring-2 focus:ring-lime-300/30 outline-none transition"
                />
              </Field>
            </div>
          </div>

          <ReceiptScanner
            onAddItems={(dishes) => {
              setItems((prev) => [...prev, ...dishes]);
              setError("");
            }}
            onDetectTax={(extracted) => {
              if (extracted.restaurantName) setRestaurant(extracted.restaurantName);
              if (extracted.includeTax !== undefined) {
                setIncludeTax(extracted.includeTax);
                setTaxRateInput(String(extracted.gstPercent || 0));
              } else if (typeof extracted.gstPercent === "number" && extracted.gstPercent > 0) {
                setTaxRateInput(String(extracted.gstPercent));
                setIncludeTax(true);
              } else {
                setIncludeTax(false);
                setTaxRateInput("0");
              }
              if (extracted.serviceCharge > 0) setServiceChargeInput(String(extracted.serviceCharge));
            }}
          />
        </section>

        <section className="bg-white/85 backdrop-blur-xl border border-white/90 shadow-[0_12px_36px_rgba(0,0,0,0.03)] rounded-3xl p-5 space-y-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <UtensilsCrossed className="h-4 w-4 text-lime-600" /> Add item line
          </h2>
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Item name / Charge"
              className="w-full bg-white/80 border border-slate-200/80 rounded-2xl px-4 py-3 text-slate-900 placeholder:text-slate-400 text-sm shadow-[0_2px_8px_rgba(0,0,0,0.02)] backdrop-blur-md focus:border-lime-400 focus:ring-2 focus:ring-lime-300/30 outline-none transition"
            />
            <input
              value={price}
              onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))}
              inputMode="decimal"
              placeholder="Price"
              className="w-28 bg-white/80 border border-slate-200/80 rounded-2xl px-4 py-3 text-slate-900 placeholder:text-slate-400 text-sm shadow-[0_2px_8px_rgba(0,0,0,0.02)] backdrop-blur-md focus:border-lime-400 focus:ring-2 focus:ring-lime-300/30 outline-none transition"
            />
          </div>

          <div className={`space-y-3 ${wholeTable ? "pointer-events-none opacity-40" : ""}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Split into</span>
              {[1, 2, 4].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPortions(p)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    portions === p
                      ? "border-lime-400 bg-lime-100/80 text-lime-900"
                      : "border-slate-200 bg-white/70 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {p === 1 ? "Whole (1)" : p === 2 ? "Half (2)" : "Quarters (4)"}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPortions((p) => Math.max(1, p - 1))}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white/80 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                disabled={portions <= 1}
                aria-label="Fewer shares"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="min-w-28 rounded-xl border border-slate-200 bg-white/80 px-4 py-2 text-center text-xs font-bold text-slate-800">
                {portions} share{portions > 1 ? "s" : ""}
              </span>
              <button
                type="button"
                onClick={() => setPortions((p) => Math.min(12, p + 1))}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white/80 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                disabled={portions >= 12}
                aria-label="More shares"
              >
                <Plus className="h-4 w-4" />
              </button>
              <span className="text-xs text-slate-400 font-medium">up to 12 slots</span>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200/80 bg-white/60 p-3.5">
            <input
              type="checkbox"
              checked={wholeTable}
              onChange={(e) => setWholeTable(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-lime-500"
            />
            <span className="text-xs text-slate-700">
              <span className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                <Users className="h-4 w-4 text-lime-600" /> Split across whole table
              </span>
              <span className="text-slate-400 text-[11px] block mt-0.5">
                For shared items or fees — cost divides equally by head count.
              </span>
            </span>
          </label>

          <button
            type="button"
            onClick={addDish}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-900 py-3 text-sm font-bold text-white shadow-md transition hover:bg-slate-800 active:scale-98"
          >
            <Plus className="h-4 w-4" /> Add to bill
          </button>
        </section>

        {items.length > 0 && (
          <section className="bg-white/85 backdrop-blur-xl border border-white/90 shadow-[0_12px_36px_rgba(0,0,0,0.03)] rounded-3xl p-4 space-y-3">
            {items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/70 border border-slate-100">
                <div>
                  <p className="font-bold text-sm text-slate-900">{item.name}</p>
                  <p className="text-xs text-slate-400 font-medium">
                    {item.wholeTable
                      ? "Split across whole table"
                      : item.portions === 1
                        ? "Whole item"
                        : `${item.portions} shareable portions`}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold text-slate-900">{inr(item.price)}</span>
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((i) => i.id !== item.id))}
                    className="text-slate-400 transition hover:text-rose-500"
                    aria-label={`Remove ${item.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}

            {/* Total Breakdown Summary Card */}
            <div className="p-3.5 space-y-2 rounded-2xl bg-slate-50/80 border border-slate-200/60">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-white p-2.5 rounded-xl border border-slate-100">
                  <span className="text-slate-400 block text-[10px] font-bold tracking-wider uppercase">SUBTOTAL</span>
                  <span className="font-bold text-slate-900">{inr(total)}</span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-100">
                  <span className="text-slate-400 block text-[10px] font-bold tracking-wider uppercase">GST ({includeTax ? taxRateInput || "0" : "0"}%)</span>
                  <span className="font-bold text-slate-900">{inr(includeTax ? total * ((Number(taxRateInput) || 0) / 100) : 0)}</span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-100">
                  <span className="text-slate-400 block text-[10px] font-bold tracking-wider uppercase">SERVICE CHARGE</span>
                  <span className="font-bold text-slate-900">{inr(Number(serviceChargeInput) || 0)}</span>
                </div>
                <div className="bg-lime-100/70 p-2.5 rounded-xl border border-lime-200">
                  <span className="text-lime-900 block text-[10px] font-bold tracking-wider uppercase">GRAND TOTAL</span>
                  <span className="font-black text-slate-950 text-sm">
                    {inr(total + (includeTax ? total * ((Number(taxRateInput) || 0) / 100) : 0) + (Number(serviceChargeInput) || 0))}
                  </span>
                </div>
              </div>
            </div>
          </section>
        )}

        {error && (
          <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-600">
            {error}
          </p>
        )}
      </div>

      {/* Floating CTA Bottom Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/80 bg-white/85 p-4 backdrop-blur-xl shadow-lg">
        <div className="mx-auto max-w-xl">
          <button
            type="button"
            onClick={launch}
            disabled={saving}
            className="w-full bg-gradient-to-r from-[#A3E635] to-[#84CC16] text-slate-950 font-bold py-4 rounded-2xl shadow-[0_8px_25px_rgba(163,230,53,0.35)] active:scale-98 transition flex items-center justify-center gap-2 text-base disabled:opacity-60"
          >
            <Rocket className="h-5 w-5" />{" "}
            {saving ? "Saving to Supabase…" : "Launch Bill & Generate QR"}
          </button>
        </div>
      </div>

      {/* Success QR Modal (Daylight Frosted Theme) */}
      {launchedBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-md">
          <div className="relative w-full max-w-sm space-y-5 rounded-3xl border border-white/90 bg-white/95 p-6 text-center shadow-2xl backdrop-blur-2xl text-slate-900 animate-in zoom-in-95 duration-200">
            <button
              type="button"
              onClick={() =>
                navigate({
                  to: "/bill/$code",
                  params: { code: launchedBill.code },
                  search: { host: 1 },
                })
              }
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-lime-100 text-lime-700 shadow-sm">
              <Sparkles className="h-6 w-6" />
            </div>

            <div className="space-y-1">
              <span className="inline-block rounded-full bg-lime-100 px-3 py-1 text-xs font-bold text-lime-800">
                Table Live &amp; Saved to Cloud
              </span>
              <h2 className="text-2xl font-bold text-slate-900">{launchedBill.restaurant}</h2>
              <p className="text-xs text-slate-500 font-medium">
                Share this QR code or 6-character room code with table guests.
              </p>
            </div>

            <div className="flex flex-col items-center gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200/60">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&bgcolor=FFFFFF&color=0F172A&data=${encodeURIComponent(
                  typeof window !== "undefined"
                    ? `${window.location.origin}/bill/${launchedBill.code}`
                    : `/bill/${launchedBill.code}`,
                )}`}
                alt={`QR Code for room ${launchedBill.code}`}
                className="h-40 w-40 rounded-xl border border-slate-200 shadow-sm"
              />
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">ROOM CODE:</span>
                <span className="font-mono text-2xl font-black tracking-[0.3em] text-slate-900">
                  {launchedBill.code}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => copyCode(launchedBill.code)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-3 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4 text-slate-500" />
                )}
                {copied ? "Room Code Copied!" : "Copy Room Code"}
              </button>

              <button
                type="button"
                onClick={() =>
                  navigate({
                    to: "/bill/$code",
                    params: { code: launchedBill.code },
                    search: { host: 1 },
                  })
                }
                className="w-full bg-gradient-to-r from-[#A3E635] to-[#84CC16] text-slate-950 font-bold py-3.5 rounded-2xl shadow-[0_6px_20px_rgba(163,230,53,0.35)] active:scale-98 transition text-sm"
              >
                Enter Live Table Room
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[11px] font-bold tracking-wider uppercase text-slate-500">{label}</span>
      {children}
    </label>
  );
}
