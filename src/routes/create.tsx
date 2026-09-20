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
    <main className="mx-auto w-full max-w-xl space-y-6 px-5 py-10 pb-32">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-neon"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>

      <header className="space-y-1">
        <h1 className="text-3xl font-bold">Host a new bill</h1>
        <p className="text-sm text-muted-foreground">
          Nothing is pre-filled — this table is yours.
        </p>
      </header>

      <section className="glass-card space-y-4 p-5">
        <Field label="Merchant / Place / Bill Title">
          <input
            value={restaurant}
            onChange={(e) => setRestaurant(e.target.value)}
            placeholder="Empire Store / Uber Trip / Dinner"
            className="input-base"
          />
        </Field>
        <Field label="Host UPI ID">
          <input
            value={upi}
            onChange={(e) => setUpi(e.target.value)}
            placeholder="name@okhdfcbank"
            className="input-base"
          />
        </Field>
        <Field label="Your name (host)">
          <input
            value={hostName}
            onChange={(e) => setHostName(e.target.value)}
            placeholder="Who's hosting?"
            className="input-base"
          />
        </Field>

        <div className="space-y-3 rounded-xl border border-border p-3.5 bg-background/50">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeTax}
                onChange={(e) => setIncludeTax(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-[var(--neon)]"
              />
              <span className="text-sm font-semibold">Include Tax / GST</span>
            </label>
            <span className="text-xs text-muted-foreground">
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
                className="input-base disabled:opacity-40"
              />
            </Field>
            <Field label="Service Charge / Tip (₹)">
              <input
                value={serviceChargeInput}
                onChange={(e) => setServiceChargeInput(e.target.value.replace(/[^\d.]/g, ""))}
                inputMode="decimal"
                placeholder="0"
                className="input-base"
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

      <section className="glass-card space-y-4 p-5">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <UtensilsCrossed className="h-4 w-4 text-neon" /> Add item line
        </h2>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Item name / Charge"
            className="input-base"
          />
          <input
            value={price}
            onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))}
            inputMode="decimal"
            placeholder="Price"
            className="input-base w-28"
          />
        </div>

        <div className={`space-y-3 ${wholeTable ? "pointer-events-none opacity-40" : ""}`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">Split into</span>
            {[1, 2, 4].map((p) => (
              <button
                key={p}
                onClick={() => setPortions(p)}
                className={`rounded-lg border px-3 py-1.5 text-sm transition ${
                  portions === p
                    ? "border-neon bg-neon/15 text-neon"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {p === 1 ? "Whole (1)" : p === 2 ? "Half (2)" : "Quarters (4)"}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setPortions((p) => Math.max(1, p - 1))}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-border text-lg transition hover:border-neon/50 disabled:opacity-40"
              disabled={portions <= 1}
              aria-label="Fewer shares"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="min-w-28 rounded-lg border border-border px-4 py-2 text-center text-sm">
              {portions} share{portions > 1 ? "s" : ""}
            </span>
            <button
              onClick={() => setPortions((p) => Math.min(12, p + 1))}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-border text-lg transition hover:border-neon/50 disabled:opacity-40"
              disabled={portions >= 12}
              aria-label="More shares"
            >
              <Plus className="h-4 w-4" />
            </button>
            <span className="text-xs text-muted-foreground">up to 12 equal slots</span>
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3">
          <input
            type="checkbox"
            checked={wholeTable}
            onChange={(e) => setWholeTable(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[var(--neon)]"
          />
          <span className="text-sm">
            <span className="flex items-center gap-2 font-medium">
              <Users className="h-4 w-4 text-neon" /> Split across whole table
            </span>
            <span className="text-xs text-muted-foreground">
              For shared items, fees, or anything everyone splits — cost divides by head count
              automatically.
            </span>
          </span>
        </label>

        <button
          onClick={addDish}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-neon py-3 font-semibold text-neon-foreground shadow-neon transition hover:brightness-110"
        >
          <Plus className="h-4 w-4" /> Add to bill
        </button>
      </section>

      {items.length > 0 && (
        <section className="glass-card divide-y divide-border p-2">
          {items.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-3 px-3 py-3">
              <div>
                <p className="font-medium">{item.name}</p>
                <p className="text-xs text-muted-foreground">
                  {item.wholeTable
                    ? "Split across the whole table"
                    : item.portions === 1
                      ? "Whole item"
                      : `${item.portions} shareable portions`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm text-neon">{inr(item.price)}</span>
                <button
                  onClick={() => setItems((prev) => prev.filter((i) => i.id !== item.id))}
                  className="text-muted-foreground transition hover:text-danger"
                  aria-label={`Remove ${item.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}

          {/* Explicit Verification Chips */}
          <div className="p-3 space-y-2 bg-background/50">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="glass-card p-2">
                <span className="text-muted-foreground block text-[10px]">SUBTOTAL (ITEMS)</span>
                <span className="font-semibold text-foreground">{inr(total)}</span>
              </div>
              <div className="glass-card p-2 border-neon/30">
                <span className="text-muted-foreground block text-[10px]">GST / TAX ({includeTax ? taxRateInput || "0" : "0"}%)</span>
                <span className="font-semibold text-neon">{inr(includeTax ? total * ((Number(taxRateInput) || 0) / 100) : 0)}</span>
              </div>
              <div className="glass-card p-2">
                <span className="text-muted-foreground block text-[10px]">SERVICE CHARGE</span>
                <span className="font-semibold text-foreground">{inr(Number(serviceChargeInput) || 0)}</span>
              </div>
              <div className="glass-card p-2 border-neon/50 bg-neon/10">
                <span className="text-muted-foreground block text-[10px]">ESTIMATED GRAND TOTAL</span>
                <span className="font-bold text-neon text-sm">
                  {inr(total + (includeTax ? total * ((Number(taxRateInput) || 0) / 100) : 0) + (Number(serviceChargeInput) || 0))}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {error && (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background/90 p-4 backdrop-blur">
        <div className="mx-auto max-w-xl">
          <button
            onClick={launch}
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-neon py-4 font-semibold text-neon-foreground shadow-neon transition hover:brightness-110 disabled:opacity-60"
          >
            <Rocket className="h-5 w-5" />{" "}
            {saving ? "Saving to Supabase…" : "Launch Bill & Generate QR"}
          </button>
        </div>
      </div>

      {launchedBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 p-4 backdrop-blur-md">
          <div className="glass-card relative w-full max-w-sm space-y-5 rounded-2xl border border-neon/40 p-6 text-center shadow-2xl animate-in zoom-in-95 duration-200">
            <button
              onClick={() =>
                navigate({
                  to: "/bill/$code",
                  params: { code: launchedBill.code },
                  search: { host: 1 },
                })
              }
              className="absolute right-4 top-4 text-muted-foreground hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-neon/40 bg-neon/10 text-neon shadow-neon">
              <Sparkles className="h-6 w-6" />
            </div>

            <div className="space-y-1">
              <span className="inline-block rounded-full bg-neon/15 px-3 py-1 text-xs font-semibold text-neon">
                Table Live &amp; Saved to Cloud
              </span>
              <h2 className="text-2xl font-bold">{launchedBill.restaurant}</h2>
              <p className="text-xs text-muted-foreground">
                Share this QR code or 6-character room code with your table guests.
              </p>
            </div>

            <div className="glass-card flex flex-col items-center gap-3 p-4 bg-background/60">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&bgcolor=12161F&color=00F5D4&data=${encodeURIComponent(
                  typeof window !== "undefined"
                    ? `${window.location.origin}/bill/${launchedBill.code}`
                    : `/bill/${launchedBill.code}`,
                )}`}
                alt={`QR Code for room ${launchedBill.code}`}
                className="h-40 w-40 rounded-xl border border-border"
              />
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">ROOM CODE:</span>
                <span className="font-mono text-2xl font-bold tracking-[0.3em] text-neon">
                  {launchedBill.code}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <button
                onClick={() => copyCode(launchedBill.code)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-card py-2.5 text-xs font-semibold transition hover:border-neon/50"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-neon" />
                ) : (
                  <Copy className="h-4 w-4 text-neon" />
                )}
                {copied ? "Room Code Copied!" : "Copy Room Code"}
              </button>

              <button
                onClick={() =>
                  navigate({
                    to: "/bill/$code",
                    params: { code: launchedBill.code },
                    search: { host: 1 },
                  })
                }
                className="w-full rounded-xl bg-neon py-3.5 font-semibold text-neon-foreground shadow-neon transition hover:brightness-110"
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
      <span className="text-xs uppercase tracking-wider text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
