import { useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { Check, ReceiptText, ScanLine, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { MemberShell } from "@/components/app-shell";
import { Button, PageHeader } from "@/components/kit";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { addExpense } from "@/lib/profile";
import { scanQr } from "@/lib/scan";
import { inr } from "@/lib/split";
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

export const Route = createFileRoute("/pay")({
  head: () => ({ meta: [{ title: "Scan & pay — SplitClub" }] }),
  component: () => (
    <MemberShell back="/">
      <ScanPay />
    </MemberShell>
  ),
});

type Step = "scan" | "amount" | "inapp" | "confirm" | "paid";

/**
 * Scan a shop's UPI QR, pay it in the UPI app the user picks, then decide what it was:
 * split equally, split by items, or just my own expense.
 */
function ScanPay() {
  const navigate = useNavigate();
  const router = useRouter();
  const { user } = useAuth();
  const [apps, setApps] = useState<UpiApp[] | null>(null);
  // Why we're suggesting paying inside the UPI app, if a payment was just refused.
  const [blocked, setBlocked] = useState(false);
  const [step, setStep] = useState<Step>("scan");
  const [target, setTarget] = useState<UpiTarget | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const total = target?.am ?? Math.round((parseFloat(amount) || 0) * 100) / 100;
  const shop = target?.pn ?? "";

  const scan = async () => {
    setBusy(true);
    try {
      const text = await scanQr();
      if (text === null) {
        // Backed out of the camera before scanning anything: leave, like Back would.
        if (!target) {
          if (router.history.canGoBack()) router.history.back();
          else void navigate({ to: "/" });
        }
        return;
      }
      const t = parseUpiQr(text);
      if (!t) return void toast.error("That QR isn't a UPI payment code.");
      setTarget(t);
      setAmount(t.am ? String(t.am) : "");
      setStep("amount");
    } catch (e) {
      toast.error(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  // Straight into the camera: this page is only ever opened to scan.
  const started = useRef(false);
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
    try {
      await openUpiApp(app.id);
      setStep("confirm");
    } catch (e) {
      toast.error(authErrorMessage(e));
    }
  };

  const pay = async () => {
    if (!target || !(total > 0)) return void toast.error("Enter the amount to pay.");
    setBusy(true);
    try {
      const { status } = await payUpi(payLink(target, total, "SplitClub"));
      if (status === "success") setStep("paid");
      else if (status === "failure") {
        // Usually the UPI app refusing a payment started by another app. Offer the way round.
        setBlocked(true);
        setStep("inapp");
      }
      // No clear answer from the UPI app: ask instead of guessing.
      else setStep("confirm");
    } catch (e) {
      toast.error(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const justMine = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await addExpense(user.uid, total, shop.slice(0, 80));
      toast.success(`Added ${inr(total)} · ${shop}`);
      void navigate({ to: "/" });
    } catch (e) {
      toast.error(authErrorMessage(e));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Scan & pay" back="/" />

      {step === "scan" && (
        <section className="card flex flex-col items-center px-6 py-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
            <ScanLine className="h-6 w-6" />
          </span>
          <p className="mt-3 font-medium">Scan the shop's UPI QR</p>
          <p className="mt-1 text-sm text-muted-foreground">
            You'll pay in GPay, PhonePe or any UPI app, then come back here to split it.
          </p>
          <Button className="mt-5" onClick={scan} loading={busy}>
            <ScanLine className="h-4 w-4" /> Open scanner
          </Button>
        </section>
      )}

      {step === "amount" && target && (
        <section className="card space-y-4 p-4">
          <div>
            <p className="text-sm text-muted-foreground">Paying</p>
            <p className="truncate text-lg font-semibold">{shop}</p>
            <p className="truncate font-mono text-xs text-muted-foreground">{target.pa}</p>
          </div>
          <div>
            <label className="label" htmlFor="pay-amount">
              Amount (₹)
            </label>
            <input
              id="pay-amount"
              className="field num h-14 text-2xl"
              inputMode="decimal"
              autoFocus={!target.am}
              // A QR with its own amount is paid exactly as printed.
              readOnly={target.am !== null}
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
            />
            {target.am !== null && (
              <p className="mt-1 text-sm text-muted-foreground">Amount set by the shop's QR.</p>
            )}
          </div>
          {isPersonal(target) ? (
            <>
              <p className="text-sm text-muted-foreground">
                This is a person's UPI ID. Google Pay often refuses these when another app starts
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
            </>
          ) : (
            <Button block onClick={pay} loading={busy} disabled={!(total > 0)}>
              Pay {total > 0 ? inr(total, { decimals: total % 1 !== 0 }) : ""}
            </Button>
          )}
          <button
            type="button"
            onClick={() => setStep("scan")}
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
            onClick={() => setStep("confirm")}
            className="w-full text-center text-sm text-muted-foreground"
          >
            I've already paid
          </button>
        </section>
      )}

      {step === "confirm" && (
        <section className="card space-y-4 p-5 text-center">
          <p className="font-medium">
            Did {inr(total, { decimals: total % 1 !== 0 })} to {shop} go through?
          </p>
          <p className="text-sm text-muted-foreground">
            Your UPI app didn't say. Check it, then tell us.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setStep("amount")}>
              No
            </Button>
            <Button onClick={() => setStep("paid")}>Yes, paid</Button>
          </div>
        </section>
      )}

      {step === "paid" && (
        <section className="space-y-4">
          <div className="card flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
              <Check className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="font-medium">Paid {inr(total, { decimals: total % 1 !== 0 })}</p>
              <p className="truncate text-sm text-muted-foreground">{shop}</p>
            </div>
          </div>
          <p className="px-1 text-sm text-muted-foreground">What was it?</p>
          <div className="card divide-y divide-border overflow-hidden">
            <Choice
              icon={Users}
              title="Split equally"
              hint="Chai, snacks: everyone pays the same"
              onClick={() =>
                void navigate({ to: "/quick", search: { amount: String(total), note: shop } })
              }
            />
            <Choice
              icon={ReceiptText}
              title="Split by items"
              hint="Each person pays for what they had"
              onClick={() =>
                void navigate({ to: "/create", search: { place: shop, paid: String(total) } })
              }
            />
            <Choice
              icon={Wallet}
              title="Just mine"
              hint="Save it as your own expense"
              onClick={() => void justMine()}
            />
          </div>
        </section>
      )}
    </div>
  );
}

function Choice({
  icon: Icon,
  title,
  hint,
  onClick,
}: {
  icon: typeof Users;
  title: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-secondary/60"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
        <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </span>
      <span className="min-w-0">
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-muted-foreground">{hint}</span>
      </span>
    </button>
  );
}
