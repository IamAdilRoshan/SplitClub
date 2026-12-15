import { fail } from "@/lib/fail";
import { useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { HandCoins, ReceiptText, UserPlus, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import doneArt from "@/assets/3d/done.webp";
import walletArt from "@/assets/3d/wallet.webp";
import { MemberShell } from "@/components/app-shell";
import { Avatar, Button, PageHeader } from "@/components/kit";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { createLoan, addedByName } from "@/lib/bills";
import { loadDraft, saveDraft } from "@/lib/draft";
import { payKey, type PendingPay } from "@/lib/upi";
import { friendBalances } from "@/lib/insights";
import { cn } from "@/lib/utils";
import { addExpense } from "@/lib/profile";
import { scanQr } from "@/lib/scan";
import { inr, MAX_RUPEES } from "@/lib/split";
import {
  isPersonal,
  openUpiApp,
  parseUpiQr,
  payLink,
  payUpi,
  upiApps,
  type UpiApp,
  type UpiTarget,
} from "@/lib/upi";

const text = (v: unknown) =>
  typeof v === "string" || typeof v === "number" ? String(v) : undefined;

export const Route = createFileRoute("/pay")({
  // From a payment screenshot that was read: already paid, how much and to whom.
  validateSearch: (
    s: Record<string, unknown>,
  ): { paid?: string | undefined; to?: string | undefined } => ({
    paid: text(s["paid"]),
    to: text(s["to"]),
  }),
  head: () => ({ meta: [{ title: "Scan & pay — SplitClub" }] }),
  component: () => (
    <MemberShell back="/">
      <ScanPay />
    </MemberShell>
  ),
});

type Step = "scan" | "amount" | "inapp" | "confirm" | "paid" | "lend";

/**
 * Scan a shop’s UPI QR, pay it in the UPI app the user picks, then decide what it was:
 * split equally, split by items, or just my own expense.
 */
function ScanPay() {
  const navigate = useNavigate();
  const router = useRouter();
  const { user } = useAuth();
  const search = Route.useSearch();
  // A payment screenshot shared in: it’s paid already, so straight to what it was.
  const [shot] = useState(() => ({
    paid: parseFloat(search.paid ?? "") || 0,
    to: search.to ?? "",
  }));
  // Kept in state, and off the URL: Back must not open this payment again to save it twice.
  useEffect(() => {
    if (search.paid !== undefined) void navigate({ to: "/pay", search: {}, replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [apps, setApps] = useState<UpiApp[] | null>(null);
  // A payment left unfinished: a call, or Android closing us while the UPI app was open.
  const [pending] = useState(() => (shot.paid ? null : loadDraft<PendingPay>(payKey(user?.uid))));
  // Why we’re suggesting paying inside the UPI app, if a payment was just refused.
  const [blocked, setBlocked] = useState(false);
  const [step, setStep] = useState<Step>(shot.paid ? "paid" : (pending?.value.step ?? "scan"));
  const [target, setTarget] = useState<UpiTarget | null>(() =>
    pending ? parseUpiQr(pending.value.raw) : null,
  );
  const [amount, setAmount] = useState(
    shot.paid ? String(shot.paid) : (pending?.value.amount ?? ""),
  );
  const [busy, setBusy] = useState(false);
  const total = target?.am ?? Math.round((parseFloat(amount) || 0) * 100) / 100;
  const shop = target?.pn ?? shot.to;
  const remember = (at: PendingPay["step"]) =>
    target && saveDraft<PendingPay>(payKey(user?.uid), { raw: target.raw, amount, step: at });
  // Only a QR payment is remembered, so a screenshot must not wipe one that’s unfinished.
  const forget = () => !shot.paid && saveDraft(payKey(user?.uid), null);

  // There is no page of our own before the camera, so leaving it goes where they came from.
  const leave = () => {
    // The phone’s back gesture may already have taken us away: don’t go back twice.
    if (target || router.state.location.pathname !== "/pay") return;
    if (router.history.canGoBack()) router.history.back();
    else void navigate({ to: "/" });
  };

  const scan = async () => {
    setBusy(true);
    try {
      const text = await scanQr();
      // Backed out of the camera before scanning anything: leave, like Back would.
      if (text === null) return leave();
      const t = parseUpiQr(text);
      if (!t) {
        toast.error("That QR isn’t a UPI payment code.");
        return leave();
      }
      setTarget(t);
      setAmount(t.am ? String(t.am) : "");
      setStep("amount");
    } catch (e) {
      toast.error(authErrorMessage(e));
      leave();
    } finally {
      setBusy(false);
    }
  };

  // Straight into the camera: this page is opened to scan, unless a screenshot was read.
  const started = useRef(Boolean(pending) || shot.paid > 0);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void scan();
  });

  useEffect(() => {
    if (step === "inapp" && apps === null) void upiApps().then(setApps);
  }, [step, apps]);

  const payInApp = async (app: UpiApp) => {
    if (!target) return;
    // Handy if they pay by UPI ID rather than scanning the QR again.
    await navigator.clipboard?.writeText(target.pa).catch(() => {});
    remember("confirm"); // before leaving: we may not be here when they come back
    try {
      await openUpiApp(app.id);
      setStep("confirm");
    } catch (e) {
      forget();
      toast.error(authErrorMessage(e));
    }
  };

  const pay = async () => {
    if (!target || !(total > 0)) return void fail("pay-amount", "Enter the amount to pay.");
    if (total > MAX_RUPEES) return void fail("pay-amount", "That amount is too big. Check it.");
    setBusy(true);
    remember("confirm");
    try {
      // A person’s QR goes out exactly as scanned (amount typed in the UPI app): the closest
      // thing to scanning it there, which UPI apps are less likely to refuse.
      const { status } = await payUpi(
        isPersonal(target) ? target.raw : payLink(target, total, "SplitClub"),
      );
      if (status === "success") {
        remember("paid");
        setStep("paid");
      } else if (status === "failure") {
        forget();
        // Usually the UPI app refusing a payment started by another app. Offer the way round.
        setBlocked(true);
        setStep("inapp");
      }
      // No clear answer from the UPI app: ask instead of guessing.
      else setStep("confirm");
    } catch (e) {
      forget();
      toast.error(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const justMine = async () => {
    if (!user) return;
    setBusy(true);
    // Forgotten first: the expense is queued on the phone, so asking again would add it twice.
    forget();
    try {
      await addExpense(user.uid, total, shop.slice(0, 80));
      toast.success(`Added ${inr(total)} · ${shop}`);
      void navigate({ to: "/" });
    } catch (e) {
      remember("paid");
      toast.error(authErrorMessage(e));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {step !== "scan" && <PageHeader title={shot.paid ? "Payment" : "Scan & pay"} back="/" />}

      {step === "amount" && target && (
        <section className="space-y-4">
          <div className="pop pop-orange relative mt-3 px-5 pb-4 pt-5 text-center">
            <img
              src={walletArt}
              alt=""
              aria-hidden
              className="float pointer-events-none absolute -right-4 -top-9 h-24 w-24"
            />
            <p className="text-sm">Paying</p>
            <p className="break-words px-8 text-xl font-bold">{shop}</p>
            <p className="break-all font-mono text-xs">{target.pa}</p>
            <label className="mt-4 block text-sm" htmlFor="pay-amount">
              Amount (₹)
            </label>
            <input
              id="pay-amount"
              className="big-amount"
              inputMode="decimal"
              autoFocus={!target.am}
              placeholder="0"
              // A QR with its own amount is paid exactly as printed.
              readOnly={target.am !== null}
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
            />
            {target.am !== null && <p className="mt-1 text-sm">Amount set by the shop’s QR.</p>}
          </div>
          {isPersonal(target) ? (
            <>
              <p className="text-sm text-muted-foreground">
                This is a personal UPI ID. Google Pay often refuses these when another app starts
                the payment, so pay in your UPI app and come back.
              </p>
              <Button block onClick={() => setStep("inapp")} disabled={!(total > 0)}>
                Pay in my UPI app
              </Button>
              <Button
                variant="secondary"
                block
                onClick={pay}
                loading={busy}
                disabled={!(total > 0)}
              >
                Try paying from SplitClub
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                If you try, type {inr(total, { decimals: total % 1 !== 0 })} in the UPI app.
              </p>
            </>
          ) : (
            <Button block onClick={pay} loading={busy} disabled={!(total > 0)}>
              Pay {total > 0 ? inr(total, { decimals: total % 1 !== 0 }) : ""}
            </Button>
          )}
          <button
            type="button"
            onClick={() => {
              forget();
              started.current = false; // the effect above opens the camera again
              setTarget(null);
              setStep("scan");
            }}
            className="w-full text-center text-sm text-muted-foreground"
          >
            Scan a different QR
          </button>
        </section>
      )}

      {step === "inapp" && target && (
        <section className="card space-y-4 p-5">
          <div>
            <p className="font-medium">
              Pay {inr(total, { decimals: total % 1 !== 0 })} to {shop} in your UPI app
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {blocked
                ? "Your UPI app refused the payment SplitClub started, and nothing was debited. Paying inside the app itself usually works. "
                : ""}
              Scan the QR again there, or paste the UPI ID (we copy it for you):{" "}
              <span className="font-mono text-foreground">{target.pa}</span>. Then come back here.
            </p>
          </div>
          {apps === null ? (
            <p className="text-sm text-muted-foreground">Finding your UPI apps…</p>
          ) : apps.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No UPI apps found. Pay from any UPI app, then come back.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {apps.map((a) => (
                <Button key={a.id} variant="secondary" onClick={() => void payInApp(a)}>
                  {a.name}
                </Button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              remember("confirm");
              setStep("confirm");
            }}
            className="w-full text-center text-sm text-muted-foreground"
          >
            I’ve already paid
          </button>
        </section>
      )}

      {step === "lend" && <Lend amount={total} payee={shop} onSaved={forget} />}

      {step === "confirm" && (
        <section className="card space-y-4 p-5 text-center">
          <p className="font-medium">
            Did {inr(total, { decimals: total % 1 !== 0 })} to {shop} go through?
          </p>
          <p className="text-sm text-muted-foreground">
            {pending &&
              `Started ${new Date(pending.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}. `}
            Check your UPI app or bank before paying again. If it shows pending, wait.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                forget();
                setStep("amount");
              }}
            >
              No
            </Button>
            <Button
              onClick={() => {
                remember("paid");
                setStep("paid");
              }}
            >
              Yes, paid
            </Button>
          </div>
        </section>
      )}

      {step === "paid" && (
        <section className="space-y-4">
          <div className="pop pop-lav relative mt-3 p-5">
            <img
              src={doneArt}
              alt=""
              aria-hidden
              className="float pointer-events-none absolute -right-2 -top-6 h-24 w-24"
            />
            <p className="text-sm">Paid</p>
            <p className="num text-amount font-bold leading-tight">
              {inr(total, { decimals: total % 1 !== 0 })}
            </p>
            <p className="truncate text-sm">{shop}</p>
          </div>
          <p className="px-1 text-sm text-muted-foreground">What was it?</p>
          <div className="grid grid-cols-2 gap-2.5">
            <Choice
              icon={Users}
              title="Split equally"
              tone="pop-lav"
              hint="Chai, snacks: everyone pays the same"
              // Still remembered until that screen saves it.
              onClick={() =>
                void navigate({ to: "/quick", search: { amount: String(total), note: shop } })
              }
            />
            <Choice
              icon={ReceiptText}
              title="Split by items"
              tone="pop-blue"
              hint="Each person pays for what they had"
              // Still remembered until that screen saves it.
              onClick={() =>
                void navigate({ to: "/create", search: { place: shop, paid: String(total) } })
              }
            />
            <Choice
              icon={HandCoins}
              title="I lent it"
              tone="pop-lime"
              hint="They owe you all of it back"
              onClick={() => setStep("lend")}
            />
            <Choice
              icon={Wallet}
              title="Just me"
              tone="pop-lav"
              hint="Save it as your own expense"
              onClick={() => void justMine()}
            />
          </div>
        </section>
      )}
    </div>
  );
}

/** Pick who you lent the money to; they then owe all of it. */
function Lend({ amount, payee, onSaved }: { amount: number; payee: string; onSaved: () => void }) {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { bills, trips } = useData();
  const friends = user
    ? friendBalances(bills, user.uid, profile?.nicknames, profile?.friends, trips)
    : [];
  // Guess the friend from the name on their UPI QR ("Ravi Kumar" → Ravi Kumar).
  const first = payee.split(" ")[0]?.toLowerCase() ?? "";
  const guess = friends.find((f) => first.length > 1 && f.realName.toLowerCase().startsWith(first));
  const [key, setKey] = useState<string | null>(guess?.key ?? null);
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);
  const picked = friends.find((f) => f.key === key);
  const name = picked?.name ?? newName.trim();

  const save = async () => {
    if (!user || !profile || !name) return;
    setSaving(true);
    try {
      const { byName } = await createLoan(user.uid, {
        note: `Lent to ${name}`.slice(0, 60),
        upi: profile.upi || "",
        hostName: profile.displayName || "Me",
        amount,
        friend: picked
          ? { uid: picked.key.startsWith("n_") ? undefined : picked.key, name: picked.realName }
          : { name: name.slice(0, 40) },
      });
      onSaved();
      toast.success(`${name} owes you ${inr(amount)}`);
      if (byName.length) toast(addedByName(byName));
      void navigate({ to: "/friends" });
    } catch (e) {
      toast.error(authErrorMessage(e));
      setSaving(false);
    }
  };

  return (
    <section className="card space-y-4 p-4">
      <p className="font-medium">
        Who did you lend {inr(amount, { decimals: amount % 1 !== 0 })} to?
      </p>
      {friends.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {friends.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={key === f.key}
              onClick={() => {
                setKey(f.key);
                setNewName("");
              }}
              className="chip"
            >
              <Avatar name={f.name} uid={f.key} size={26} />
              {f.name}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <UserPlus className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input
          aria-label="Someone else"
          className="field flex-1"
          maxLength={40}
          placeholder="Someone else"
          value={newName}
          onChange={(e) => {
            setNewName(e.target.value);
            setKey(null);
          }}
        />
      </div>
      <Button block onClick={save} loading={saving} disabled={!name}>
        {name ? `${name.split(" ")[0]} owes me ${inr(amount)}` : "Pick a friend"}
      </Button>
    </section>
  );
}

function Choice({
  icon: Icon,
  tone,
  title,
  hint,
  onClick,
}: {
  icon: typeof Users;
  tone: string;
  title: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("pop press flex flex-col items-start gap-3 p-4 text-left", tone)}
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ink text-white">
        <Icon className="h-5 w-5" />
      </span>
      <span>
        <span className="block font-bold leading-tight">{title}</span>
        <span className="mt-1 block text-xs">{hint}</span>
      </span>
    </button>
  );
}
