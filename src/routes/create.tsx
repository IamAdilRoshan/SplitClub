import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Camera, Keyboard, Minus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BottomFade } from "@/components/bottom-fade";
import { MemberShell } from "@/components/app-shell";
import { Button, PageHeader, SectionTitle } from "@/components/kit";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { createBill } from "@/lib/bills";
import { inr, isUpi, newId } from "@/lib/split";
import type { Item } from "@/lib/types";
import type { ReadBill } from "@/lib/receipt";
import { canScan, scanBill } from "@/lib/scan";
import { cn } from "@/lib/utils";

const text = (v: unknown) =>
  typeof v === "string" || typeof v === "number" ? String(v) : undefined;

export const Route = createFileRoute("/create")({
  // Filled in by Scan & pay: where you paid, and how much.
  validateSearch: (
    s: Record<string, unknown>,
  ): { place?: string | undefined; paid?: string | undefined; mode?: string | undefined } => ({
    place: text(s["place"]),
    paid: text(s["paid"]),
    // "type": the form. Kept in the URL so Back returns to the Scan / Type choice.
    mode: text(s["mode"]),
  }),
  head: () => ({ meta: [{ title: "New bill — SplitClub" }] }),
  component: () => (
    <MemberShell back="/">
      <CreateBill />
    </MemberShell>
  ),
});

type Mode = "shared" | "portions" | "table" | "me";

const modeOf = (i: Item): Mode =>
  i.hostOnly ? "me" : i.wholeTable ? "table" : i.portions > 1 ? "portions" : "shared";

const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: "shared", label: "Shared", hint: "Split equally by whoever had it" },
  { value: "portions", label: "Portions", hint: "Fixed pieces, e.g. 4 quarters of a mandi" },
  { value: "table", label: "Whole table", hint: "Everyone pays an equal part" },
  { value: "me", label: "Only me", hint: "You pay for it yourself" },
];

/**
 * Sum of "+"-separated parts, split into rupees and percent: "41.75+41.75" (CGST + SGST)
 * → 83.5 rupees; "2.5%+2.5%" → 5 percent. Invalid parts count as 0.
 */
function parseParts(raw: string): { amt: number; pct: number } {
  let amt = 0;
  let pct = 0;
  for (const part of raw.split("+")) {
    const s = part.trim();
    const n = parseFloat(s);
    if (!s || !Number.isFinite(n) || n < 0) continue;
    if (s.endsWith("%")) pct += n;
    else amt += n;
  }
  return { amt, pct };
}

/** "120" → 120, "5%" → 5% of `base`, "40+40" → 80. Empty/invalid → 0. */
function amountOrPercent(raw: string, base: number): number {
  const { amt, pct } = parseParts(raw);
  return Math.round((amt + (base * pct) / 100) * 100) / 100;
}

// GST slabs on Indian bills. Anything else from a typed amount is probably a typo.
const GST_SLABS = [0, 5, 12, 18, 28];
const fmtPct = (n: number) => `${Math.round(n * 100) / 100}%`;

function CreateBill() {
  const navigate = useNavigate();
  const { user, profile, updateProfile } = useAuth();
  const search = Route.useSearch();
  const [restaurant, setRestaurant] = useState(search.place ?? "");
  const paid = parseFloat(search.paid ?? "") || 0;
  // In the app, New bill starts by asking: scan the shop's QR and pay, or type the bill out.
  const typing = search.mode === "type" || !canScan() || Boolean(search.place);
  const showForm = () => void navigate({ to: "/create", search: { mode: "type" } });
  const [scanning, setScanning] = useState(false);
  // What the bill photo said, to compare with what's typed in.
  const [read, setRead] = useState<ReadBill | null>(null);

  const scanPhoto = async () => {
    setScanning(true);
    try {
      const r = await scanBill();
      if (!r) return;
      if (r.items.length === 0) {
        toast.error(
          "Couldn't find any items on that photo. Try again in better light, or type it out.",
        );
        return;
      }
      setRestaurant((v) => v || r.place);
      setItems(
        // Shared by default: friends tick what they had and it splits between them. Change any
        // line to portions (e.g. 5 buns) if people had different amounts.
        r.items.map((i) => ({ id: newId(), name: i.name, price: i.price, portions: 1 })),
      );
      setGst(r.tax > 0 ? String(r.tax) : "");
      setService(r.service > 0 ? String(r.service) : "");
      setFees(r.fees > 0 ? String(r.fees) : "");
      setRead(r);
      showForm();
    } catch (e) {
      toast.error(authErrorMessage(e));
    } finally {
      setScanning(false);
    }
  };
  const [hostName, setHostName] = useState("");
  const [upi, setUpi] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [gst, setGst] = useState("");
  const [service, setService] = useState("");
  const [tip, setTip] = useState("");
  const [fees, setFees] = useState("");
  const [saving, setSaving] = useState(false);
  // Shows a GST % box on each item, for bills that print different rates per item.
  const [perItemGst, setPerItemGst] = useState(false);

  // New item draft
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [mode, setMode] = useState<Mode>("shared");
  // The added item whose split is being changed (tap an item to open it).
  const [editing, setEditing] = useState<string | null>(null);
  const setItemSplit = (id: string, m: Mode, n: number) =>
    setItems((prev) =>
      prev.map((i) => {
        if (i.id !== id) return i;
        const { wholeTable: _w, hostOnly: _h, ...rest } = i;
        return {
          ...rest,
          portions: m === "portions" ? Math.max(2, n) : 1,
          ...(m === "table" && { wholeTable: true }),
          ...(m === "me" && { hostOnly: true }),
        };
      }),
    );
  const [portions, setPortions] = useState(4);

  useEffect(() => {
    if (!profile) return;
    setHostName((v) => v || profile.displayName);
    setUpi((v) => v || profile.upi);
  }, [profile]);

  const food = items.reduce((s, i) => s + i.price, 0);
  // GST: items with their own rate are taxed at it; the GST box covers everything else,
  // either as a rate ("5%") or as the bill's total GST in rupees. Mirrors breakdown().
  const gstParts = parseParts(gst);
  // Only percentages typed ("5%" or "2.5%+2.5%") → a rate; otherwise it's the bill's GST in ₹.
  const gstPct = gstParts.pct > 0 && gstParts.amt === 0 ? gstParts.pct : null;
  const ownRate = (i: Item) => typeof i.taxRate === "number";
  const explicitTax = items.reduce(
    (s, i) => s + (ownRate(i) ? (i.price * i.taxRate!) / 100 : 0),
    0,
  );
  const restFood = items.reduce((s, i) => s + (ownRate(i) ? 0 : i.price), 0);
  const restTax =
    restFood === 0
      ? 0
      : gstPct !== null
        ? (restFood * gstPct) / 100
        : Math.max(0, gstParts.amt - explicitTax);
  const gstAmt = Math.round((explicitTax + restTax) * 100) / 100;
  // From a GST amount, work back to the rate it implies on the items without their own rate:
  // ₹83.50 on ₹1,670 of food = 5%. Each of those items is then taxed at that rate.
  const impliedRate =
    gstPct === null && restFood > 0 && restTax > 0 ? (restTax / restFood) * 100 : null;
  const offSlab = impliedRate !== null && !GST_SLABS.some((s) => Math.abs(s - impliedRate) <= 0.15);
  const gstNote =
    gstAmt <= 0
      ? null
      : impliedRate !== null
        ? `= ${fmtPct(impliedRate)} on ${inr(restFood)}${explicitTax > 0 ? " (other items)" : ""}`
        : `= ${inr(gstAmt, { decimals: gstAmt % 1 !== 0 })}`;
  const serviceAmt = amountOrPercent(service, food);
  const tipAmt = amountOrPercent(tip, food);
  // Delivery, packaging, platform fees: rupees only, split equally in the bill.
  const feesAmt = Math.round((parseFloat(fees) || 0) * 100) / 100;
  const exact = food + gstAmt + serviceAmt + tipAmt + feesAmt;
  // The bill room rounds to whole rupees (like the restaurant's round-off), so show the same.
  const total = Math.round(exact);
  const setItemRate = (id: string, raw: string) => {
    const v = parseFloat(raw);
    setItems((prev) =>
      prev.map((i) => {
        if (i.id !== id) return i;
        const { taxRate: _old, ...rest } = i;
        return Number.isFinite(v) && v >= 0 && v <= 40 ? { ...rest, taxRate: v } : rest;
      }),
    );
  };

  const addItem = (e: React.FormEvent) => {
    e.preventDefault();
    const value = parseFloat(price);
    if (!name.trim()) {
      toast.error("Give the item a name.");
      return;
    }
    if (!(value > 0)) {
      toast.error("Enter a price above zero.");
      return;
    }
    const item: Item = {
      id: newId(),
      name: name.trim().slice(0, 60),
      price: Math.round(value * 100) / 100,
      portions: mode === "portions" ? portions : 1,
    };
    if (mode === "table") item.wholeTable = true;
    if (mode === "me") item.hostOnly = true;
    setItems((prev) => [...prev, item]);
    setName("");
    setPrice("");
    setMode("shared");
  };

  const launch = async () => {
    if (!user) return;
    if (!restaurant.trim()) {
      toast.error("Where did you eat?");
      return;
    }
    if (!hostName.trim()) {
      toast.error("Add your name so friends know who to pay.");
      return;
    }
    if (!isUpi(upi)) {
      toast.error("Enter a valid UPI ID, like name@okhdfcbank.");
      return;
    }
    if (items.length === 0) {
      toast.error("Add at least one item.");
      return;
    }

    setSaving(true);
    try {
      const code = await createBill(user.uid, {
        restaurant: restaurant.trim().slice(0, 80),
        hostName: hostName.trim().slice(0, 40),
        upi: upi.trim(),
        taxAmount: gstAmt,
        serviceCharge: serviceAmt,
        tip: tipAmt,
        equalFees: feesAmt,
        items: items.map(({ id: _id, ...rest }) => rest),
      });
      // Remember name/UPI for next time.
      if (profile && (profile.upi !== upi.trim() || !profile.displayName)) {
        void updateProfile({
          upi: upi.trim(),
          displayName: profile.displayName || hostName.trim(),
        });
      }
      void navigate({ to: "/bill/$code", params: { code } });
    } catch (e) {
      toast.error(authErrorMessage(e));
      setSaving(false);
    }
  };

  if (!typing)
    return (
      <div className="space-y-3">
        <PageHeader title="New bill" back="/" />
        <button
          type="button"
          disabled={scanning}
          onClick={() => void scanPhoto()}
          className="card press flex w-full items-center gap-3 p-4 text-left hover:border-input disabled:opacity-60"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
            <Camera className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block font-medium">
              {scanning ? "Reading the bill…" : "Scan the bill"}
            </span>
            <span className="block text-sm text-muted-foreground">
              Take a photo of the printed bill and the items fill in
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={showForm}
          className="card press flex w-full items-center gap-3 p-4 text-left hover:border-input"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <Keyboard className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block font-medium">Type it out</span>
            <span className="block text-sm text-muted-foreground">
              Already paid, or paying later? Enter the bill yourself
            </span>
          </span>
        </button>
      </div>
    );

  return (
    <div className="pb-20">
      <PageHeader title="New bill" back="/" />
      {read && (
        <p
          className={cn(
            "mb-4 rounded-[12px] px-3 py-2 text-sm",
            read.verified ? "bg-primary-soft text-primary" : "bg-destructive-soft text-destructive",
          )}
        >
          Read {read.items.length} {read.items.length === 1 ? "item" : "items"} from your photo.{" "}
          {read.verified
            ? "They add up to the bill's own subtotal, so they should be right."
            : "They don't add up to the bill's subtotal: check each line against the bill."}
          {read.total &&
            Math.abs(total - read.total) >= 1 &&
            ` The bill's total is ${inr(read.total)}, this comes to ${inr(total)}.`}
          {read.discount > 0 &&
            ` The bill has a ${inr(read.discount)} discount, not included here.`}
        </p>
      )}
      {paid > 0 && (
        <p
          className={cn(
            "mb-4 rounded-[12px] px-3 py-2 text-sm",
            Math.abs(total - paid) < 1
              ? "bg-primary-soft text-primary"
              : "bg-secondary text-muted-foreground",
          )}
        >
          You paid {inr(paid, { decimals: paid % 1 !== 0 })}.{" "}
          {Math.abs(total - paid) < 1
            ? "The bill adds up."
            : `Add the items and taxes until the total matches (now ${inr(total)}).`}
        </p>
      )}

      <section className="card space-y-4 p-4">
        <div>
          <label className="label" htmlFor="restaurant">
            Place
          </label>
          <input
            id="restaurant"
            className="field"
            placeholder="Empire Restaurant"
            maxLength={80}
            value={restaurant}
            onChange={(e) => setRestaurant(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="host">
              Your name
            </label>
            <input
              id="host"
              className="field"
              maxLength={40}
              value={hostName}
              onChange={(e) => setHostName(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="upi">
              Your UPI ID
            </label>
            <input
              id="upi"
              className="field"
              placeholder="name@okhdfcbank"
              autoCapitalize="none"
              autoCorrect="off"
              value={upi}
              onChange={(e) => setUpi(e.target.value)}
            />
          </div>
        </div>
      </section>

      <section className="mt-6">
        <SectionTitle>Items {items.length > 0 && `· ${items.length}`}</SectionTitle>
        <div className="card overflow-hidden">
          {items.length > 0 && (
            <ul className="divide-y divide-border border-b border-border">
              {items.map((item) => (
                <li key={item.id}>
                  <div className="flex items-center gap-3 px-4 py-3">
                    <button
                      type="button"
                      aria-expanded={editing === item.id}
                      onClick={() => setEditing((v) => (v === item.id ? null : item.id))}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate font-medium">{item.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {item.hostOnly
                          ? "Only me"
                          : item.wholeTable
                            ? "Whole table"
                            : item.portions > 1
                              ? `${item.portions} portions`
                              : "Shared"}
                        {!perItemGst &&
                          typeof item.taxRate === "number" &&
                          ` · ${item.taxRate}% GST`}
                        <span className="text-primary">
                          {editing === item.id ? " · Done" : " · Change"}
                        </span>
                      </p>
                    </button>
                    {perItemGst && (
                      <label className="relative shrink-0">
                        <span className="sr-only">GST % for {item.name}</span>
                        <input
                          aria-label={`GST % for ${item.name}`}
                          className="field num h-9 w-[4.25rem] pl-2.5 pr-6 text-sm"
                          inputMode="decimal"
                          // Empty means "use the general GST above".
                          placeholder={
                            gstPct !== null
                              ? String(gstPct)
                              : impliedRate !== null
                                ? String(Math.round(impliedRate * 100) / 100)
                                : "–"
                          }
                          defaultValue={item.taxRate ?? ""}
                          onChange={(e) =>
                            setItemRate(item.id, e.target.value.replace(/[^0-9.]/g, ""))
                          }
                        />
                        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                          %
                        </span>
                      </label>
                    )}
                    <span className="num">
                      {inr(item.price, { decimals: item.price % 1 !== 0 })}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      onClick={() => setItems((prev) => prev.filter((i) => i.id !== item.id))}
                      className="-mr-2 flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  {editing === item.id && (
                    <div className="space-y-3 px-4 pb-4">
                      <SplitPicker
                        mode={modeOf(item)}
                        portions={item.portions > 1 ? item.portions : 4}
                        onMode={(m) =>
                          setItemSplit(item.id, m, item.portions > 1 ? item.portions : 4)
                        }
                        onPortions={(n) => setItemSplit(item.id, "portions", n)}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={addItem} className="space-y-3 p-4">
            <div className="grid grid-cols-[2fr_1fr] gap-2">
              <input
                aria-label="Item name"
                className="field"
                placeholder="Chicken mandi"
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <input
                aria-label="Price in rupees"
                className="field num"
                inputMode="decimal"
                placeholder="₹ 0"
                value={price}
                onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ""))}
              />
            </div>
            <SplitPicker
              mode={mode}
              portions={portions}
              onMode={setMode}
              onPortions={setPortions}
            />
            <Button type="submit" variant="secondary" block>
              <Plus className="h-4 w-4" /> Add item
            </Button>
          </form>
        </div>
      </section>

      <section className="mt-6">
        <SectionTitle>Taxes &amp; extras</SectionTitle>
        <div className="card grid grid-cols-2 gap-x-3 gap-y-2 p-4">
          {[
            { id: "gst", label: "GST", value: gst, set: setGst, amt: gstAmt },
            { id: "svc", label: "Service", value: service, set: setService, amt: serviceAmt },
            { id: "tip", label: "Tip", value: tip, set: setTip, amt: tipAmt },
            {
              id: "fees",
              label: "Delivery & fees",
              value: fees,
              set: setFees,
              amt: feesAmt,
              placeholder: "₹",
            },
          ].map((f) => (
            <div key={f.id}>
              <label className="label" htmlFor={f.id}>
                {f.label}
              </label>
              <input
                id={f.id}
                className="field num"
                // Phone number pads have no % or + key, so boxes that take them use the
                // normal keyboard; the rupee-only box keeps the number pad.
                inputMode={f.placeholder ? "decimal" : "text"}
                autoComplete="off"
                placeholder={f.placeholder ?? "₹ or %"}
                value={f.value}
                onChange={(e) =>
                  f.set(e.target.value.replace(f.placeholder ? /[^0-9.]/g : /[^0-9.%+]/g, ""))
                }
              />
              {/* What a "5%" comes to, or which rate a GST amount implies, to check against the bill. */}
              <p className="num mt-1 min-h-4 text-xs text-muted-foreground" aria-live="polite">
                {f.id === "gst"
                  ? gstNote
                  : f.amt > 0 && `= ${inr(f.amt, { decimals: f.amt % 1 !== 0 })}`}
              </p>
            </div>
          ))}
          {offSlab && (
            <p className="col-span-2 rounded-[10px] bg-destructive-soft px-3 py-2 text-sm text-destructive">
              That works out to {fmtPct(impliedRate!)} GST. Bills usually use 5%, 12% or 18%, so
              check the GST amount, or whether some items have a different rate.
            </p>
          )}
          <p className="col-span-2 text-sm text-muted-foreground">
            Type the bill&apos;s GST in ₹ (CGST + SGST together, like 41.75+41.75) or as a rate like
            5%. Each person pays GST on what they ate; service and tip follow how much they ate.
            Delivery, packaging and platform fees are split equally.
          </p>
          <button
            type="button"
            onClick={() => {
              // Turning it off drops the per-item rates, so one GST applies again.
              if (perItemGst) setItems((prev) => prev.map(({ taxRate: _r, ...rest }) => rest));
              setPerItemGst((v) => !v);
            }}
            className="col-span-2 -mb-1 text-left text-sm font-medium text-primary"
          >
            {perItemGst
              ? "Use one GST rate for everything"
              : "Different GST on some items? Set it per item"}
          </button>
          {perItemGst && (
            <p className="col-span-2 -mt-1 text-sm text-muted-foreground">
              Type each item's rate from the bill in the list above. Items left empty use the GST
              box.
            </p>
          )}
        </div>
      </section>

      {/* No tab bar on this screen, so the total bar sits at the bottom. */}
      <div className="fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <BottomFade />
        <div className="relative mx-auto flex max-w-md items-center gap-3 rounded-full border border-border bg-card/90 py-1.5 pl-5 pr-1.5 shadow-[0_16px_32px_-12px_var(--shadow)] backdrop-blur-md">
          <div className="min-w-0 flex-1">
            <p className="num truncate text-xs text-muted-foreground">
              {Math.abs(exact - total) >= 0.01
                ? `Total · exact ${inr(exact, { decimals: true })}`
                : "Bill total"}
            </p>
            <p className="num text-lg font-semibold">{inr(total)}</p>
          </div>
          <Button onClick={launch} loading={saving} disabled={items.length === 0}>
            Create bill
          </Button>
        </div>
      </div>
    </div>
  );
}

/** How an item is split: chips for the four ways, and the portions count for "Portions". */
function SplitPicker({
  mode,
  portions,
  onMode,
  onPortions,
}: {
  mode: Mode;
  portions: number;
  onMode: (m: Mode) => void;
  onPortions: (n: number) => void;
}) {
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {MODES.map((m) => (
          <button
            key={m.value}
            type="button"
            aria-pressed={mode === m.value}
            onClick={() => onMode(m.value)}
            className={cn(
              "h-8 shrink-0 rounded-full border px-3 text-sm transition-colors",
              mode === m.value
                ? "border-primary bg-primary-soft font-medium text-primary"
                : "border-border text-muted-foreground hover:bg-secondary",
            )}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{MODES.find((m) => m.value === mode)?.hint}</p>
      {mode === "portions" && (
        <div className="flex items-center justify-between rounded-[10px] bg-secondary px-3 py-2">
          <span className="text-sm">Number of portions</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Fewer portions"
              onClick={() => onPortions(Math.max(2, portions - 1))}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-card"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="num w-5 text-center font-medium">{portions}</span>
            <button
              type="button"
              aria-label="More portions"
              onClick={() => onPortions(Math.min(20, portions + 1))}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-card"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
