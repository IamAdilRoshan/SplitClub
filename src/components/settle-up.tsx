import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { toast } from "sonner";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import {
  confirmReceived,
  setMemberUpi,
  setPaid,
  setPayers,
  setSent,
  undoReceived,
} from "@/lib/bills";
import { paidFlow } from "./paid-flow";
import { UpiPay } from "./upi-pay";
import { fillAmounts, inr, isUpi, payerOf, splitEvenly, upiOf, type Breakdown } from "@/lib/split";
import type { Bill } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button, SectionTitle, Sheet } from "./kit";

const run = (p: Promise<unknown>, then?: () => void) =>
  p.then(then).catch((e) => toast.error(authErrorMessage(e)));

const nameIn = (bill: Bill, uid: string) => (id: string) =>
  id === uid ? "You" : (bill.members[id]?.name ?? "Guest");

/** The host’s answer to "who paid at the counter": themselves, one other person, or several. */
export function WhoPaid({ bill, b, uid }: { bill: Bill; b: Breakdown; uid: string }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const name = nameIn(bill, uid);
  const paidIn = b.settle?.paidIn ?? { [payerOf(bill)]: b.grandTotal };
  const payers = Object.keys(paidIn);
  const several = picked.length > 1;
  const fill = fillAmounts(picked, typed, b.grandTotal);

  const start = () => {
    setPicked(payers.length ? payers : [bill.hostId]);
    setTyped(
      payers.length > 1 ? Object.fromEntries(payers.map((id) => [id, String(paidIn[id])])) : {},
    );
    setOpen(true);
  };
  const toggle = (id: string) => {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
    setTyped({}); // amounts typed for a different group of people mean nothing
  };
  const equally = () => {
    const shares = splitEvenly(b.grandTotal, picked.length);
    setTyped(Object.fromEntries(picked.map((id, i) => [id, String(shares[i])])));
  };
  const save = async () => {
    setBusy(true);
    try {
      await setPayers(bill.code, several ? fill.amounts : { [picked[0]!]: b.grandTotal });
      setOpen(false);
    } catch (e) {
      toast.error(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card flex items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">Who paid?</p>
        <p className="num font-medium">
          {payers.length > 1
            ? payers.map((id) => `${name(id)} ${inr(paidIn[id]!)}`).join(" · ")
            : `${name(payers[0] ?? bill.hostId)} paid`}
        </p>
      </div>
      <Button size="sm" variant="secondary" className="h-12 shrink-0" onClick={start}>
        Change
      </Button>

      <Sheet open={open} onClose={() => setOpen(false)} title={`Who paid ${inr(b.grandTotal)}?`}>
        <p className="mb-3 text-sm text-muted-foreground">Tap everyone who paid.</p>
        <div className="flex flex-wrap gap-2">
          {bill.memberIds.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={picked.includes(id)}
              onClick={() => toggle(id)}
              className="chip !pl-4"
            >
              {id === uid ? "Me" : name(id)}
            </button>
          ))}
        </div>

        {several && (
          <div className="mt-4 space-y-2">
            {picked.map((id) => (
              <label key={id} className="flex flex-wrap items-center justify-end gap-3">
                <span className="max-w-full flex-1 break-words font-medium">{name(id)}</span>
                <span className="text-muted-foreground">₹</span>
                <input
                  aria-label={`${name(id)} paid, in rupees`}
                  className="field num w-28 text-right"
                  inputMode="decimal"
                  value={fill.auto === id ? String(fill.amounts[id]) : (typed[id] ?? "")}
                  onChange={(e) =>
                    setTyped((t) => ({ ...t, [id]: e.target.value.replace(/[^0-9.]/g, "") }))
                  }
                />
                <span className="num w-11 text-right text-sm text-muted-foreground">
                  {Math.round(((fill.amounts[id] ?? 0) / b.grandTotal) * 100) || 0}%
                </span>
              </label>
            ))}
            <div className="flex items-center justify-between gap-3 pt-1">
              <Button size="sm" variant="secondary" className="h-12" onClick={equally}>
                Split equally
              </Button>
              <p className="num text-sm" aria-live="polite">
                {fill.left < 0 ? `${inr(-fill.left)} too much` : `Left to cover: ${inr(fill.left)}`}
              </p>
            </div>
          </div>
        )}

        <Button
          block
          className="mt-5"
          loading={busy}
          disabled={picked.length === 0 || (several && !fill.ok)}
          onClick={save}
        >
          Done
        </Button>
      </Sheet>
    </section>
  );
}

/** Who sends what to whom. */
export function SettleUp({ bill, b, uid }: { bill: Bill; b: Breakdown; uid: string }) {
  const s = b.settle;
  if (!s) return null;
  const isHost = bill.hostId === uid;
  const name = nameIn(bill, uid);
  // Whoever paid the bill says when money reaches them. The host speaks for everyone else:
  // people without a phone, and anyone owed money back who didn’t pay at the counter.
  const paid = (id: string) => id in s.paidIn;
  const mayConfirm = (to: string) =>
    (to === uid && (isHost || paid(to))) ||
    (isHost && (Boolean(bill.members[to]?.offline) || !paid(to)));
  const total = Object.values(s.paidIn).reduce((n, v) => n + v, 0);
  // People waiting for money whose UPI ID I can fill in: me, or someone without a phone.
  const needUpi = [...new Set(s.transfers.map((t) => t.to))].filter(
    (id) => !upiOf(bill, id) && (id === uid || (isHost && bill.members[id]?.offline)),
  );

  return (
    <section>
      <SectionTitle>Settle up</SectionTitle>
      {s.problem === "unclaimed" && (
        <p className="card p-4 text-sm">
          {inr(b.unclaimed)} isn’t picked yet.{" "}
          {isHost
            ? "Pick it, or choose for someone, to see who pays whom."
            : "Payments show once everything is picked."}
        </p>
      )}
      {s.problem === "amounts" && (
        <p className="card p-4 text-sm">
          The payments add up to {inr(total)}, but the bill is {inr(b.grandTotal)}.{" "}
          {isHost ? "Change who paid." : `${bill.hostName} needs to update who paid.`}
        </p>
      )}

      {needUpi.map((id) => (
        <UpiAsk key={id} bill={bill} id={id} mine={id === uid} who={name(id)} />
      ))}

      <div className="space-y-2">
        {s.transfers.map((t) => {
          const iSend = t.from === uid;
          const canConfirm = mayConfirm(t.to);
          const upi = upiOf(bill, t.to);
          const said = bill.members[t.from]?.sent?.[t.to] === t.amount;
          return (
            <div
              key={`${t.from}-${t.to}`}
              className={
                iSend || t.to === uid
                  ? cn("pop !rounded-[22px] px-4 py-3", iSend ? "pop-orange" : "pop-lime")
                  : "rounded-[22px] bg-card px-4 py-3"
              }
            >
              <div className="flex items-center gap-2">
                <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 font-medium">
                  <span className="max-w-full break-words">{name(t.from)}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-label="pays" />
                  <span className="max-w-full break-words">{name(t.to)}</span>
                </p>
                <span className="num text-lg font-bold">{inr(t.amount)}</span>
              </div>
              {said && !iSend && <p className="text-xs">{name(t.from)} says it’s sent.</p>}
              {t.to === uid && !canConfirm && (
                <p className="text-xs">Ask {bill.hostName} to mark it once it arrives.</p>
              )}
              {(iSend || canConfirm) && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {iSend && upi && (
                    <UpiPay upi={upi} amount={t.amount} name={bill.members[t.to]?.name ?? "them"} />
                  )}
                  {iSend && !canConfirm && (
                    <Button
                      variant="secondary"
                      onClick={(e) => {
                        const from = e.currentTarget.getBoundingClientRect();
                        void run(setSent(bill.code, uid, t.to, said ? null : t.amount), () => {
                          if (!said)
                            paidFlow(from, `${inr(t.amount)} paid`, `${name(t.to)} will check it.`);
                        });
                      }}
                    >
                      {said ? "Undo" : "I’ve paid"}
                    </Button>
                  )}
                  {canConfirm && (
                    <Button
                      variant={t.to === uid ? "primary" : "secondary"}
                      onClick={(e) => {
                        const from = e.currentTarget.getBoundingClientRect();
                        void run(confirmReceived(bill.code, t), () => {
                          if (iSend) paidFlow(from, `${inr(t.amount)} paid`, `To ${name(t.to)}`);
                          else if (t.to === uid)
                            paidFlow(from, `${inr(t.amount)} received`, `From ${name(t.from)}`);
                        });
                      }}
                    >
                      <Check className="h-4 w-4" /> {iSend ? "Mark paid" : "Mark received"}
                    </Button>
                  )}
                  {iSend && (
                    <p className="w-full text-xs">
                      {upi
                        ? `Or send to ${upi}`
                        : `${name(t.to)} hasn’t added a UPI ID. Pay by hand.`}
                      {said && ` Waiting for ${name(t.to)} to tap Mark received.`}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {s.done.map((t) => (
          <div
            key={`done-${t.from}-${t.to}-${t.ticked ? 1 : 0}`}
            className="flex items-center gap-3 rounded-[22px] bg-card px-4 py-3"
          >
            <Check className="h-4 w-4 shrink-0 text-primary" />
            <p className="num min-w-0 flex-1 break-words text-sm">
              {name(t.from)} paid {name(t.to).replace(/^You$/, "you")} {inr(t.amount)}
            </p>
            {(t.ticked ? isHost : mayConfirm(t.to)) && (
              <Button
                size="sm"
                variant="ghost"
                className="h-12"
                onClick={() =>
                  run(
                    t.ticked
                      ? setPaid(bill.code, t.from, false, t.amount)
                      : undoReceived(bill.code, t.from, t.to),
                  )
                }
              >
                Undo
              </Button>
            )}
          </div>
        ))}
      </div>
      {!s.problem && s.transfers.length === 0 && (
        <p className="mt-2 flex items-center gap-1.5 px-1 text-sm text-muted-foreground animate-in fade-in slide-in-from-bottom-2 duration-300">
          <Check className="h-4 w-4 animate-in zoom-in-90 duration-300" /> All settled.
        </p>
      )}
    </section>
  );
}

/** Whoever is owed money says where to send it. */
function UpiAsk({ bill, id, mine, who }: { bill: Bill; id: string; mine: boolean; who: string }) {
  const { profile } = useAuth();
  const [typed, setTyped] = useState<string | null>(null);
  const value = typed ?? (mine ? (profile?.upi ?? "") : "");
  return (
    <form
      className="card mb-2 space-y-2 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!isUpi(value)) return void toast.error("Enter a valid UPI ID, like name@okhdfcbank.");
        void run(setMemberUpi(bill.code, id, value.trim()));
      }}
    >
      <label className="label" htmlFor={`upi-${id}`}>
        {mine ? "Your UPI ID, so friends can pay you" : `${who}’s UPI ID`}
      </label>
      <div className="flex gap-2">
        <input
          id={`upi-${id}`}
          className="field min-w-0 flex-1"
          placeholder="name@okhdfcbank"
          autoCapitalize="none"
          autoCorrect="off"
          maxLength={60}
          value={value}
          onChange={(e) => setTyped(e.target.value)}
        />
        <Button type="submit">Save</Button>
      </div>
      <p className="text-xs text-muted-foreground">Anyone with this bill’s code can see it.</p>
    </form>
  );
}
