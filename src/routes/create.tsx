import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Minus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { MemberShell } from "@/components/app-shell";
import { Button, PageHeader, SectionTitle } from "@/components/kit";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { createBill } from "@/lib/bills";
import { inr, isUpi, newId } from "@/lib/split";
import type { Item } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/create")({
  head: () => ({ meta: [{ title: "New bill — SplitClub" }] }),
  component: () => (
    <MemberShell>
      <CreateBill />
    </MemberShell>
  ),
});

type Mode = "shared" | "portions" | "table" | "me";

const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: "shared", label: "Shared", hint: "Split equally by whoever had it" },
  { value: "portions", label: "Portions", hint: "Fixed pieces, e.g. 4 quarters of a mandi" },
  { value: "table", label: "Whole table", hint: "Everyone pays an equal part" },
  { value: "me", label: "Only me", hint: "You pay for it yourself" },
];

/** "120" → 120, "5%" → 5% of `base`. Empty/invalid → 0. */
function amountOrPercent(raw: string, base: number): number {
  const s = raw.trim();
  if (!s) return 0;
  const n = parseFloat(s);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round((s.endsWith("%") ? (base * n) / 100 : n) * 100) / 100;
}

function CreateBill() {
  const navigate = useNavigate();
  const { user, profile, updateProfile } = useAuth();
  const [restaurant, setRestaurant] = useState("");
  const [hostName, setHostName] = useState("");
  const [upi, setUpi] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [gst, setGst] = useState("");
  const [service, setService] = useState("");
  const [tip, setTip] = useState("");
  const [saving, setSaving] = useState(false);

  // New item draft
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [mode, setMode] = useState<Mode>("shared");
  const [portions, setPortions] = useState(4);

  useEffect(() => {
    if (!profile) return;
    setHostName((v) => v || profile.displayName);
    setUpi((v) => v || profile.upi);
  }, [profile]);

  const food = items.reduce((s, i) => s + i.price, 0);
  const gstAmt = amountOrPercent(gst, food);
  const serviceAmt = amountOrPercent(service, food);
  const tipAmt = amountOrPercent(tip, food);
  const total = food + gstAmt + serviceAmt + tipAmt;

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

  return (
    <div className="pb-24">
      <PageHeader title="New bill" back="/" />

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
                <li key={item.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{item.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {item.hostOnly
                        ? "Only me"
                        : item.wholeTable
                          ? "Whole table"
                          : item.portions > 1
                            ? `${item.portions} portions`
                            : "Shared"}
                    </p>
                  </div>
                  <span className="num">{inr(item.price, { decimals: item.price % 1 !== 0 })}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => setItems((prev) => prev.filter((i) => i.id !== item.id))}
                    className="-mr-2 flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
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
            <div className="flex flex-wrap gap-2">
              {MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  title={m.hint}
                  onClick={() => setMode(m.value)}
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
            <p className="text-sm text-muted-foreground">
              {MODES.find((m) => m.value === mode)?.hint}
            </p>
            {mode === "portions" && (
              <div className="flex items-center justify-between rounded-[10px] bg-secondary px-3 py-2">
                <span className="text-sm">Number of portions</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Fewer portions"
                    onClick={() => setPortions((p) => Math.max(2, p - 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-card"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="num w-4 text-center font-medium">{portions}</span>
                  <button
                    type="button"
                    aria-label="More portions"
                    onClick={() => setPortions((p) => Math.min(12, p + 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-card"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
            <Button type="submit" variant="secondary" block>
              <Plus className="h-4 w-4" /> Add item
            </Button>
          </form>
        </div>
      </section>

      <section className="mt-6">
        <SectionTitle>Taxes &amp; extras</SectionTitle>
        <div className="card grid grid-cols-3 gap-2 p-4">
          {[
            { id: "gst", label: "GST", value: gst, set: setGst },
            { id: "svc", label: "Service", value: service, set: setService },
            { id: "tip", label: "Tip", value: tip, set: setTip },
          ].map((f) => (
            <div key={f.id}>
              <label className="label" htmlFor={f.id}>
                {f.label}
              </label>
              <input
                id={f.id}
                className="field num"
                inputMode="decimal"
                placeholder="₹ or %"
                value={f.value}
                onChange={(e) => f.set(e.target.value.replace(/[^0-9.%]/g, ""))}
              />
            </div>
          ))}
          <p className="col-span-3 text-sm text-muted-foreground">
            Type an amount, or a percentage like 5%. Shared in proportion to what each person ate.
          </p>
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-md items-center gap-3 px-4 py-3">
          <div className="flex-1">
            <p className="text-xs text-muted-foreground">Bill total</p>
            <p className="num text-lg font-semibold">{inr(total, { decimals: total % 1 !== 0 })}</p>
          </div>
          <Button onClick={launch} loading={saving} disabled={items.length === 0}>
            Create bill
          </Button>
        </div>
      </div>
    </div>
  );
}
