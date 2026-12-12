import { fail } from "@/lib/fail";
import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { MemberShell } from "@/components/app-shell";
import { ActionBar } from "@/components/action-bar";
import coinArt from "@/assets/3d/coin.webp";
import { Avatar, Button, PageHeader, SectionTitle } from "@/components/kit";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { createQuickSplit, addedByName } from "@/lib/bills";
import { useDraft, useSavedDraft } from "@/hooks/use-draft";
import { saveDraft } from "@/lib/draft";
import { payKey } from "@/lib/upi";
import { friendBalances } from "@/lib/insights";
import { inr, isUpi, MAX_RUPEES } from "@/lib/split";
import { cn, textZoom } from "@/lib/utils";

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

/** "20+20+40" → 80, so a few teas and snacks can be typed as they’re read out. */
function sumAmount(raw: string): number {
  let total = 0;
  for (const part of raw.split("+")) {
    const n = parseFloat(part.trim());
    if (Number.isFinite(n) && n > 0) total += n;
  }
  return Math.round(total * 100) / 100;
}

type Pick = { key: string; name: string; uid?: string | undefined };

type QuickDraft = {
  from: string;
  amount: string;
  note: string;
  upi: string;
  picked: Pick[];
  payerKey: string | null;
};

/** One amount, split equally between you and the friends you pick. You or one of them paid. */
function QuickSplit() {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { bills, trips } = useData();
  const search = Route.useSearch();
  const draftKey = `quick:${user?.uid}`;
  const kept = useSavedDraft<QuickDraft>(draftKey);
  // A fresh hand-over from Scan & pay wins over an older draft.
  const handed = search.amount ? `${search.amount}|${search.note}` : "";
  const saved = !handed || kept?.from === handed ? kept : undefined;
  const from = handed || saved?.from || "";
  const [amount, setAmount] = useState(saved?.amount ?? search.amount ?? "");
  const [note, setNote] = useState(saved?.note ?? search.note ?? "");
  const [upi, setUpi] = useState(saved?.upi ?? "");
  const [picked, setPicked] = useState<Pick[]>(saved?.picked ?? []);
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);
  // Key of the friend who paid; null means you did.
  const [payerKey, setPayerKey] = useState<string | null>(saved?.payerKey ?? null);
  useDraft<QuickDraft>(
    draftKey,
    picked.length || (!handed && (amount || note))
      ? { from, amount, note, upi, picked, payerKey }
      : null,
  );

  useEffect(() => setUpi((v) => v || profile?.upi || ""), [profile]);

  const friends = user
    ? friendBalances(bills, user.uid, profile?.nicknames, profile?.friends, trips)
    : [];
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
    if (!(total > 0)) return void fail("amount", "Enter how much you paid.");
    if (total > MAX_RUPEES) return void fail("amount", "That amount is too big. Check it.");
    if (picked.length === 0) return void toast.error("Pick who you’re splitting with.");
    // Your UPI ID is only needed when friends pay you.
    if (!payer && !isUpi(upi))
      return void fail("upi", "Enter a valid UPI ID, like name@okhdfcbank.");
    setSaving(true);
    try {
      const { code, byName } = await createQuickSplit(user.uid, {
        note: note.trim().slice(0, 60) || "Quick split",
        upi: upi.trim(),
        hostName: profile.displayName || "Me",
        amount: total,
        friends: picked.map(({ uid, name }) => ({ uid, name })),
        paidBy: payer ? picked.indexOf(payer) : undefined,
      });
      saveDraft(draftKey, null);
      if (from) saveDraft(payKey(user.uid), null); // the payment is accounted for
      toast.success(
        payer ? `You owe ${payer.name} ${inr(each)}` : `Split ${inr(total)} with ${picked.length}`,
      );
      if (byName.length) toast(addedByName(byName));
      void navigate({ to: "/bill/$code", params: { code } });
    } catch (e) {
      toast.error(authErrorMessage(e));
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-28">
      <PageHeader title="Quick split" back="/" />

      <section className="pop pop-lav relative !mt-3 px-5 pb-4 pt-5">
        <img
          src={coinArt}
          alt=""
          aria-hidden
          className="float pointer-events-none absolute -right-4 -top-8 h-24 w-24"
        />
        <label className="block text-center text-sm" htmlFor="amount">
          How much? (₹)
        </label>
        <input
          id="amount"
          autoFocus
          // Normal keyboard: the number pad has no "+" on Android.
          inputMode="text"
          className="big-amount"
          placeholder="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^0-9.+ ]/g, ""))}
        />
        <p className="num mt-1 min-h-5 text-center text-sm">
          {amount.includes("+") && total > 0
            ? `= ${inr(total, { decimals: total % 1 !== 0 })}`
            : "Add up with +, like 30+50"}
        </p>
      </section>

      <section className="space-y-3">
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
        <div
          className="grid gap-y-3"
          // Fewer to a row as the phone's text grows, so names stay whole.
          style={{
            gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${4.2 * textZoom()}em), 1fr))`,
          }}
        >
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
                className="press flex min-w-0 flex-col items-center gap-1.5"
              >
                <span
                  className={cn(
                    "relative rounded-full p-[3px]",
                    on ? "bg-[var(--c-lav)]" : "bg-transparent",
                  )}
                >
                  <Avatar name={p.name} uid={p.uid} size={56} />
                  {on && (
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-background bg-[var(--c-lav)] text-ink">
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                  )}
                </span>
                <span
                  className={cn(
                    "line-clamp-2 w-full break-words px-1 text-center text-xs",
                    on ? "font-semibold" : "text-muted-foreground",
                  )}
                >
                  {p.name.split(" ")[0]}
                </span>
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
                  className="chip !pl-4"
                >
                  {p.name}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <ActionBar
        label={
          payer
            ? `You owe ${payer.name.split(" ")[0]}`
            : picked.length === 0
              ? "Pick who to split with"
              : `Each, between ${people}`
        }
        value={total > 0 ? inr(each) : "₹0"}
        tone={payer ? "pop-orange" : "pop-lime"}
      >
        <Button onClick={save} loading={saving} disabled={!(total > 0) || picked.length === 0}>
          Split
        </Button>
      </ActionBar>
    </div>
  );
}
