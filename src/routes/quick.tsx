import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { MemberShell } from "@/components/app-shell";
import { BottomFade } from "@/components/bottom-fade";
import { Avatar, Button, PageHeader, SectionTitle } from "@/components/kit";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { createQuickSplit } from "@/lib/bills";
import { friendBalances } from "@/lib/insights";
import { inr, isUpi } from "@/lib/split";
import { cn } from "@/lib/utils";

const text = (v: unknown) =>
  typeof v === "string" || typeof v === "number" ? String(v) : undefined;

export const Route = createFileRoute("/quick")({
  // Filled in by Scan & pay: what was paid, and where.
  validateSearch: (
    s: Record<string, unknown>,
  ): { amount?: string | undefined; note?: string | undefined } => ({
    amount: text(s["amount"]),
    note: text(s["note"]),
  }),
  head: () => ({ meta: [{ title: "Quick split — SplitClub" }] }),
  component: () => (
    <MemberShell back="/">
      <QuickSplit />
    </MemberShell>
  ),
});

/** "20+20+40" → 80, so a few teas and snacks can be typed as they're read out. */
function sumAmount(raw: string): number {
  let total = 0;
  for (const part of raw.split("+")) {
    const n = parseFloat(part.trim());
    if (Number.isFinite(n) && n > 0) total += n;
  }
  return Math.round(total * 100) / 100;
}

type Pick = { key: string; name: string; uid?: string | undefined };

/** One amount, split equally between you and the friends you pick. You or one of them paid. */
function QuickSplit() {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { bills } = useData();
  const search = Route.useSearch();
  const [amount, setAmount] = useState(search.amount ?? "");
  const [note, setNote] = useState(search.note ?? "");
  const [upi, setUpi] = useState("");
  const [picked, setPicked] = useState<Pick[]>([]);
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);
  // Key of the friend who paid; null means you did.
  const [payerKey, setPayerKey] = useState<string | null>(null);

  useEffect(() => setUpi((v) => v || profile?.upi || ""), [profile]);

  const friends = user ? friendBalances(bills, user.uid, profile?.nicknames, profile?.friends) : [];
  const total = sumAmount(amount);
  const people = picked.length + 1;
  const each = total / people;
  const payer = picked.find((p) => p.key === payerKey) ?? null;

  const toggle = (p: Pick) => {
    if (picked.some((x) => x.key === p.key)) {
      setPicked((prev) => prev.filter((x) => x.key !== p.key));
      if (payerKey === p.key) setPayerKey(null);
    } else setPicked((prev) => [...prev, p]);
  };

  const addNew = () => {
    const name = newName.trim().slice(0, 40);
    if (!name) return;
    const key = `new_${name.toLowerCase()}`;
    if (!picked.some((x) => x.key === key)) setPicked((prev) => [...prev, { key, name }]);
    setNewName("");
  };

  const save = async () => {
    if (!user || !profile) return;
    if (!(total > 0)) return void toast.error("Enter how much you paid.");
    if (picked.length === 0) return void toast.error("Pick who you're splitting with.");
    // Your UPI ID is only needed when friends pay you.
    if (!payer && !isUpi(upi))
      return void toast.error("Enter a valid UPI ID, like name@okhdfcbank.");
    setSaving(true);
    try {
      const code = await createQuickSplit(user.uid, {
        note: note.trim().slice(0, 60) || "Quick split",
        upi: upi.trim(),
        hostName: profile.displayName || "Me",
        amount: total,
        friends: picked.map(({ uid, name }) => ({ uid, name })),
        paidBy: payer ? picked.indexOf(payer) : undefined,
      });
      toast.success(
        payer
          ? `You owe ${payer.name} ${inr(Math.round(each))}`
          : `Split ${inr(total)} with ${picked.length}`,
      );
      void navigate({ to: "/bill/$code", params: { code } });
    } catch (e) {
      toast.error(authErrorMessage(e));
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-28">
      <PageHeader title="Quick split" back="/" />

      <section className="card space-y-4 p-4">
        <div>
          <label className="label" htmlFor="amount">
            Amount (₹)
          </label>
          <input
            id="amount"
            autoFocus
            // Normal keyboard: the number pad has no "+" on Android.
            inputMode="text"
            className="field num h-14 text-2xl"
            placeholder="80 or 30+50"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^0-9.+ ]/g, ""))}
          />
          {amount.includes("+") && total > 0 && (
            <p className="mt-1 text-sm text-muted-foreground">
              = {inr(total, { decimals: total % 1 !== 0 })}
            </p>
          )}
        </div>
        <div>
          <label className="label" htmlFor="note">
            What for (optional)
          </label>
          <input
            id="note"
            className="field"
            maxLength={60}
            placeholder="Canteen, chai, snacks"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        {!profile?.upi && !payer && (
          <div>
            <label className="label" htmlFor="upi">
              Your UPI ID
            </label>
            <input
              id="upi"
              className="field"
              placeholder="name@okhdfcbank"
              value={upi}
              onChange={(e) => setUpi(e.target.value)}
            />
          </div>
        )}
      </section>

      <section>
        <SectionTitle>Split with</SectionTitle>
        <div className="flex flex-wrap gap-2">
          {[
            ...friends.map((f) => ({
              key: f.key,
              name: f.name,
              // Friends added without a phone have no account; they get a fresh table entry.
              uid: f.key.startsWith("n_") ? undefined : f.key,
            })),
            ...picked.filter((p) => p.key.startsWith("new_")),
          ].map((p) => {
            const on = picked.some((x) => x.key === p.key);
            return (
              <button
                key={p.key}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(p)}
                className={cn(
                  "flex h-9 items-center gap-2 rounded-full border pl-1 pr-3 text-sm transition-colors",
                  on
                    ? "border-primary bg-primary-soft font-medium text-primary"
                    : "border-border bg-card",
                )}
              >
                {on ? (
                  <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                  </span>
                ) : (
                  <Avatar name={p.name} size={26} />
                )}
                {p.name}
              </button>
            );
          })}
        </div>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            addNew();
          }}
        >
          <input
            aria-label="Someone new"
            className="field flex-1"
            maxLength={40}
            placeholder="Someone new"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <Button type="submit" variant="secondary" aria-label="Add person">
            <UserPlus className="h-4 w-4" />
          </Button>
        </form>
      </section>

      {picked.length > 0 && (
        <section>
          <SectionTitle>Who paid</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {[{ key: null, name: "Me" }, ...picked].map((p) => {
              const on = payerKey === p.key;
              return (
                <button
                  key={p.key ?? "me"}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPayerKey(p.key)}
                  className={cn(
                    "h-9 rounded-full border px-4 text-sm transition-colors",
                    on
                      ? "border-primary bg-primary-soft font-medium text-primary"
                      : "border-border bg-card",
                  )}
                >
                  {p.name}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <BottomFade />
        <div className="relative mx-auto flex max-w-md items-center gap-3 rounded-full border border-border bg-card/90 py-1.5 pl-5 pr-1.5 shadow-[0_16px_32px_-12px_var(--shadow)] backdrop-blur-md">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-muted-foreground">
              {payer
                ? `You owe ${payer.name.split(" ")[0]}`
                : `${people} ${people === 1 ? "person" : "people"} incl. you`}
            </p>
            <p className="num text-lg font-semibold">
              {total > 0 ? `${inr(Math.round(each))}${payer ? "" : " each"}` : "₹0"}
            </p>
          </div>
          <Button onClick={save} loading={saving} disabled={!(total > 0) || picked.length === 0}>
            Split
          </Button>
        </div>
      </div>
    </div>
  );
}
