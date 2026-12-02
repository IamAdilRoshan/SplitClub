import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import QRCode from "qrcode";
import { Capacitor } from "@capacitor/core";
import { PUBLIC_URL } from "@/lib/firebase";
import {
  Check,
  Copy,
  Lock,
  Minus,
  MoreHorizontal,
  Plus,
  Share2,
  Trash2,
  Unlock,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import {
  addOfflineMember,
  deleteBill,
  setClaim,
  setPaid,
  setSaidPaid,
  setStatus,
} from "@/lib/bills";
import {
  breakdown,
  claimedPortions,
  payerOf,
  inr,
  portionsLeft,
  upiLink,
  type Breakdown,
  type PersonShare,
} from "@/lib/split";
import type { Bill, Item } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Avatar, Button, buttonClass, SectionTitle, Sheet } from "./kit";

// The Android app runs on https://localhost, so links it shares point at the hosted website.
const billUrl = (code: string) =>
  typeof window === "undefined"
    ? `/bill/${code}`
    : `${Capacitor.isNativePlatform() ? PUBLIC_URL : window.location.origin}/bill/${code}`;

export function BillRoom({ bill, uid }: { bill: Bill; uid: string }) {
  const { isMember } = useAuth();
  const isHost = bill.hostId === uid;
  const b = useMemo(() => breakdown(bill), [bill]);
  const me = b.people.find((p) => p.uid === uid);
  const open = bill.status === "open";
  // The host can tick items on behalf of people without a phone.
  const [actingFor, setActingFor] = useState(uid);
  const actingName = bill.members[actingFor]?.name ?? "you";

  return (
    <div className={cn("space-y-6", !isHost && "pb-48")}>
      <header className="pt-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-[22px] font-semibold">{bill.restaurant}</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {isHost ? "You're hosting" : `Hosted by ${bill.hostName}`} · Room{" "}
              <span className="font-mono text-foreground">{bill.code}</span>
            </p>
          </div>
          {bill.status !== "open" && (
            <span className="mt-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground">
              <Lock className="h-3 w-3" /> {bill.status === "locked" ? "Locked" : "Closed"}
            </span>
          )}
        </div>
      </header>

      {isHost && <HostPanel bill={bill} b={b} />}

      {isHost && open && bill.memberIds.length > 0 && (
        <ClaimingFor bill={bill} value={actingFor} onChange={setActingFor} />
      )}

      <section>
        <SectionTitle>
          {open
            ? isHost && actingFor !== uid
              ? `Tick what ${actingName} had`
              : "Tick what you had"
            : "Items"}
        </SectionTitle>
        <div className="card divide-y divide-border overflow-hidden">
          {bill.items.map((item) => (
            <ItemRow
              key={item.id}
              bill={bill}
              item={item}
              memberId={actingFor}
              who={isHost && actingFor !== uid ? actingName : "I"}
              editable={open}
            />
          ))}
        </div>
        {!open && !isHost && (
          <p className="mt-2 px-1 text-sm text-muted-foreground">
            The host has locked the bill, so picks can't change.
          </p>
        )}
      </section>

      <Totals bill={bill} b={b} isHost={isHost} />

      <People bill={bill} b={b} isHost={isHost} uid={uid} />

      {isHost && <HostActions bill={bill} />}

      {!isHost && !isMember && (
        <p className="text-center text-sm text-muted-foreground">
          Want to track what you spend and owe?{" "}
          <Link to="/" className="font-medium text-primary">
            Create a free account
          </Link>
        </p>
      )}

      {!isHost && me && !me.isPayer && (
        <PayBar bill={bill} uid={uid} amount={me.total} paid={me.paid} />
      )}
    </div>
  );
}

/** Copy text, and say so only if it worked (clipboard can be blocked or missing). */
async function copy(text: string, done: string) {
  try {
    if (!navigator.clipboard) throw new Error("no clipboard");
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error(`Couldn't copy. Here it is: ${text}`);
  }
}

function HostPanel({ bill, b }: { bill: Bill; b: Breakdown }) {
  const [qr, setQr] = useState<string | null>(null);
  const url = billUrl(bill.code);

  useEffect(() => {
    void QRCode.toDataURL(url, {
      margin: 1,
      width: 320,
      color: { dark: "#18181b", light: "#ffffff" },
    }).then(setQr);
  }, [url]);

  const share = async () => {
    const text = `Join my SplitClub table for ${bill.restaurant}: tick what you had and pay your share.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: bill.restaurant, text, url });
        return;
      } catch {
        /* user cancelled — fall back to copy */
      }
    }
    await copy(url, "Link copied");
  };

  const pct = b.toCollect > 0 ? Math.round((b.collected / b.toCollect) * 100) : 0;

  return (
    <section className="hero p-4">
      <div className="flex items-center gap-4">
        <div className="h-28 w-28 shrink-0 rounded-[14px] bg-white p-1.5">
          {qr ? (
            <img src={qr} alt={`QR code to join room ${bill.code}`} className="h-full w-full" />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted-foreground">Friends scan this, or enter</p>
          <p className="mt-0.5 font-mono text-2xl font-medium tracking-[0.2em]">{bill.code}</p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" onClick={share}>
              <Share2 className="h-4 w-4" /> Share
            </Button>
            <Button
              size="sm"
              variant="secondary"
              aria-label="Copy room code"
              onClick={() => void copy(bill.code, "Code copied")}
            >
              <Copy className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
      {b.toCollect > 0 && (
        <div className="mt-4 border-t border-border pt-4">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Collected</span>
            <span className="num">
              <span className="font-medium">{inr(b.collected)}</span>
              <span className="text-muted-foreground"> of {inr(b.toCollect)}</span>
            </span>
          </div>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary"
            role="meter"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Collected"
          >
            <div
              className="meter-fill h-full rounded-full bg-primary"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function ClaimingFor({
  bill,
  value,
  onChange,
}: {
  bill: Bill;
  value: string;
  onChange: (id: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await addOfflineMember(bill.code, name.trim().slice(0, 40));
      setName("");
      setAdding(false);
    } catch (err) {
      toast.error(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <SectionTitle>Picking for</SectionTitle>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {bill.memberIds.map((id) => {
          const m = bill.members[id];
          if (!m) return null;
          const active = id === value;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              className={cn(
                "flex h-9 shrink-0 items-center gap-2 rounded-full border pl-1 pr-3 text-sm transition-colors",
                active
                  ? "border-primary bg-primary-soft font-medium text-primary"
                  : "border-border bg-card",
              )}
            >
              <Avatar name={m.name} size={26} />
              {id === bill.hostId ? "Me" : m.name}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-dashed border-input px-3 text-sm text-muted-foreground"
        >
          <UserPlus className="h-4 w-4" /> Add person
        </button>
      </div>
      <p className="mt-2 px-1 text-sm text-muted-foreground">
        Friends with phones pick for themselves. Add anyone without one and pick for them.
      </p>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add someone without a phone">
        <form onSubmit={add} className="space-y-3">
          <label className="label" htmlFor="offline-name">
            Name
          </label>
          <input
            id="offline-name"
            autoFocus
            className="field"
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" block loading={busy}>
            Add to table
          </Button>
        </form>
      </Sheet>
    </section>
  );
}

function ItemRow({
  bill,
  item,
  memberId,
  who,
  editable,
}: {
  bill: Bill;
  item: Item;
  memberId: string;
  /** Who is ticking, for the screen-reader label ("I", or a name when the host picks for someone). */
  who: string;
  editable: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const mine = bill.members[memberId]?.claims?.[item.id] ?? 0;
  const claimed = claimedPortions(bill, item.id);
  const left = portionsLeft(bill, item, memberId);
  const claimers = bill.memberIds
    .filter((id) => (bill.members[id]?.claims?.[item.id] ?? 0) > 0)
    .map((id) => {
      const n = bill.members[id]?.claims?.[item.id] ?? 0;
      const name = bill.members[id]?.name ?? "Guest";
      return item.portions > 1 && n > 1 ? `${name} ×${n}` : name;
    });

  const update = async (n: number) => {
    setBusy(true);
    try {
      await setClaim(bill.code, memberId, item.id, n);
    } catch (e) {
      toast.error(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  let detail: string;
  if (item.hostOnly) detail = `${bill.hostName} is paying for this`;
  else if (item.wholeTable)
    detail = `Split by the whole table · ${inr(item.price / Math.max(1, bill.memberIds.length))} each`;
  else if (item.portions > 1)
    detail = claimers.length
      ? `${claimed} of ${item.portions} taken · ${claimers.join(", ")}`
      : `${item.portions} portions, none taken`;
  else detail = claimers.length ? claimers.join(", ") : "Nobody yet";

  const claimable = !item.hostOnly && !item.wholeTable;

  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="truncate font-medium">{item.name}</p>
          <span className="num shrink-0 text-sm text-muted-foreground">
            {inr(item.price, { decimals: item.price % 1 !== 0 })}
          </span>
        </div>
        <p className="mt-0.5 truncate text-sm text-muted-foreground">{detail}</p>
      </div>
      {claimable &&
        (item.portions > 1 ? (
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              aria-label={`One less ${item.name}`}
              disabled={!editable || busy || mine === 0}
              onClick={() => update(mine - 1)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border disabled:opacity-40"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="num w-5 text-center font-medium" aria-label={`${mine} portions`}>
              {mine}
            </span>
            <button
              type="button"
              aria-label={`One more ${item.name}`}
              disabled={!editable || busy || mine >= left}
              onClick={() => update(mine + 1)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            role="checkbox"
            aria-checked={mine > 0}
            aria-label={`${who} had ${item.name}`}
            disabled={!editable || busy}
            onClick={() => update(mine > 0 ? 0 : 1)}
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors disabled:opacity-40",
              mine > 0
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-card",
            )}
          >
            {mine > 0 && <Check className="h-4 w-4" strokeWidth={2.5} />}
          </button>
        ))}
    </div>
  );
}

function Totals({ bill, b, isHost }: { bill: Bill; b: Breakdown; isHost: boolean }) {
  const rows = [
    { label: "Food", value: b.foodTotal },
    // With one rate across the bill, show it (₹83.50 on ₹1,670 → "GST · 5%").
    {
      label:
        bill.items.some((i) => typeof i.taxRate === "number") || b.foodTotal <= 0
          ? "GST · by item"
          : `GST · ${Math.round((b.taxTotal / b.foodTotal) * 10000) / 100}%`,
      value: b.taxTotal,
    },
    { label: "Service charge", value: bill.serviceCharge },
    { label: "Tip", value: bill.tip },
    { label: "Delivery & fees · split equally", value: b.feesTotal },
  ].filter((r) => r.value > 0);
  return (
    <section className="card p-4 text-sm">
      {rows.map((r) => (
        <div key={r.label} className="flex justify-between py-1">
          <span className="text-muted-foreground">{r.label}</span>
          <span className="num">{inr(r.value, { decimals: r.value % 1 !== 0 })}</span>
        </div>
      ))}
      <div className="mt-2 flex justify-between border-t border-border pt-3 text-[15px] font-semibold">
        <span>Total</span>
        <span className="num">{inr(b.grandTotal)}</span>
      </div>
      {isHost && b.unclaimed > 0 && (
        <p className="mt-3 rounded-[10px] bg-secondary px-3 py-2 text-muted-foreground">
          {inr(b.unclaimed)} of items aren't picked yet — they count as yours until someone ticks
          them.
        </p>
      )}
    </section>
  );
}

function People({
  bill,
  b,
  isHost,
  uid,
}: {
  bill: Bill;
  b: Breakdown;
  isHost: boolean;
  uid: string;
}) {
  const toggle = async (memberId: string, paid: boolean, amount: number) => {
    try {
      await setPaid(bill.code, memberId, paid, amount);
    } catch (e) {
      toast.error(authErrorMessage(e));
    }
  };

  return (
    <section>
      <SectionTitle
        action={isHost && b.people.length > 1 ? <WhatsAppSummary bill={bill} b={b} /> : undefined}
      >
        Who pays what
      </SectionTitle>
      <div className="card divide-y divide-border overflow-hidden">
        {b.people.map((p) => (
          <div key={p.uid} className="flex items-center gap-3 px-4 py-3">
            <Avatar name={p.name} size={34} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">
                {p.name}
                {p.uid === uid && <span className="font-normal text-muted-foreground"> (you)</span>}
              </p>
              <p className="num text-sm text-muted-foreground">
                {p.isPayer
                  ? "Paid the bill"
                  : p.frozen
                    ? "Settled at the amount they paid"
                    : !p.paid && bill.members[p.uid]?.saidPaid
                      ? `Says they paid ${inr(bill.members[p.uid]!.saidPaid!)}`
                      : shareParts(p)}
              </p>
            </div>
            <span className="num font-medium">{inr(p.total)}</span>
            {!p.isPayer &&
              (p.total === 0 && !p.frozen ? (
                <span className="shrink-0 text-sm text-muted-foreground">Nothing to pay</span>
              ) : isHost ? (
                <button
                  type="button"
                  onClick={() => toggle(p.uid, !p.paid, p.total)}
                  aria-pressed={p.paid}
                  className={cn(
                    "h-8 shrink-0 rounded-full border px-3 text-sm transition-colors",
                    p.paid
                      ? "border-primary bg-primary-soft font-medium text-primary"
                      : "border-border text-muted-foreground hover:bg-secondary",
                  )}
                >
                  {p.paid ? "Paid ✓" : "Mark paid"}
                </button>
              ) : (
                <span
                  className={cn(
                    "w-14 shrink-0 text-right text-sm",
                    p.paid ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  {p.paid ? "Paid ✓" : "Pending"}
                </span>
              ))}
          </div>
        ))}
      </div>
      {b.people.length === 1 && (
        <p className="mt-2 px-1 text-sm text-muted-foreground">
          Nobody has joined yet. Share the code above.
        </p>
      )}
    </section>
  );
}

/**
 * "₹447 food · ₹22 GST · ₹30 fees · ₹71 service & tip". Parts are rounded so they add up to
 * the total: service & tip takes whatever is left after rounded food, GST and fees.
 */
function shareParts(p: PersonShare): string {
  const food = Math.round(p.food);
  const gst = Math.round(p.tax);
  const fees = Math.round(p.fees);
  const rest = p.total - food - gst - fees;
  return [
    `${inr(food)} food`,
    gst > 0 && `${inr(gst)} GST`,
    fees > 0 && `${inr(fees)} fees`,
    rest > 0 && `${inr(rest)} service & tip`,
  ]
    .filter(Boolean)
    .join(" · ");
}

function WhatsAppSummary({ bill, b }: { bill: Bill; b: Breakdown }) {
  const lines = [
    `*${bill.restaurant}* — total ${inr(b.grandTotal)}`,
    "",
    ...b.people
      .filter((p) => !p.isPayer)
      .map((p) => `• ${p.name}: ${inr(p.total)}${p.paid ? " ✓ paid" : ""}`),
    "",
    payerOf(bill) === bill.hostId
      ? `Pay ${bill.hostName} on UPI: ${bill.upi}`
      : `Pay ${b.people[0]!.name}`,
    `Details: ${billUrl(bill.code)}`,
  ];
  return (
    <a
      href={`https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`}
      target="_blank"
      rel="noreferrer"
      className="text-sm font-medium text-primary"
    >
      Send on WhatsApp
    </a>
  );
}

function HostActions({ bill }: { bill: Bill }) {
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>, done?: string) => {
    setBusy(true);
    try {
      await fn();
      if (done) toast.success(done);
      setMenu(false);
    } catch (e) {
      toast.error(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-2">
      {bill.status === "open" ? (
        <Button
          variant="secondary"
          block
          loading={busy}
          onClick={() => run(() => setStatus(bill.code, "locked"), "Picks locked")}
        >
          <Lock className="h-4 w-4" /> Lock picks
        </Button>
      ) : (
        <Button
          variant="secondary"
          block
          loading={busy}
          onClick={() => run(() => setStatus(bill.code, "open"), "Bill reopened")}
        >
          <Unlock className="h-4 w-4" /> Reopen picks
        </Button>
      )}
      <Button variant="ghost" block onClick={() => setMenu(true)}>
        <MoreHorizontal className="h-4 w-4" /> More
      </Button>

      <Sheet open={menu} onClose={() => setMenu(false)} title="Bill options">
        <div className="space-y-2">
          {bill.status !== "closed" && (
            <Button
              variant="secondary"
              block
              loading={busy}
              onClick={() => run(() => setStatus(bill.code, "closed"), "Bill closed")}
            >
              <Check className="h-4 w-4" /> Close bill
            </Button>
          )}
          <p className="px-1 pb-2 text-sm text-muted-foreground">
            Closing stops new picks and keeps the bill in your history and stats. You can still mark
            payments, or reopen it.
          </p>
          <Button
            variant="danger"
            block
            onClick={() => {
              setMenu(false);
              setConfirmDelete(true);
            }}
          >
            <Trash2 className="h-4 w-4" /> Delete bill
          </Button>
        </div>
      </Sheet>

      <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete this bill?">
        <p className="text-sm text-muted-foreground">
          {bill.restaurant} will be removed for everyone at the table, including who paid. This
          can't be undone.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
            Keep it
          </Button>
          <button
            type="button"
            disabled={busy}
            className={cn(buttonClass("primary"), "bg-destructive hover:bg-destructive/90")}
            onClick={() =>
              run(async () => {
                await deleteBill(bill.code);
                void navigate({ to: "/bills" });
              }, "Bill deleted")
            }
          >
            Delete
          </button>
        </div>
      </Sheet>
    </section>
  );
}

function PayBar({
  bill,
  uid,
  amount,
  paid,
}: {
  bill: Bill;
  uid: string;
  amount: number;
  paid: boolean;
}) {
  const said = Boolean(bill.members[uid]?.saidPaid);
  const tellHost = async () => {
    try {
      await setSaidPaid(bill.code, uid, said ? null : amount);
    } catch (e) {
      toast.error(authErrorMessage(e));
    }
  };
  const payer = payerOf(bill);
  const payerName = bill.members[payer]?.name ?? bill.hostName;
  const host = payerName.split(" ")[0];
  // Only the host's UPI ID is on the bill; when a friend paid, pay them however you usually do.
  const upi = payer === bill.hostId ? bill.upi : "";

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/90 pb-[env(safe-area-inset-bottom)] shadow-[0_-16px_32px_-16px_var(--shadow)] backdrop-blur-md animate-in slide-in-from-bottom-4 fade-in duration-300">
      <div className="mx-auto flex max-w-md items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">Your share</p>
          <p className="num text-lg font-semibold">{inr(amount)}</p>
        </div>
        {amount === 0 ? (
          <span className="text-sm text-muted-foreground">
            {bill.status === "open" ? "Tick what you had" : "Nothing to pay"}
          </span>
        ) : paid ? (
          <span className="inline-flex h-11 items-center gap-1.5 rounded-full bg-primary-soft px-4 font-medium text-primary">
            <Check className="h-4 w-4" /> Paid
          </span>
        ) : !upi ? (
          <span className="text-sm text-muted-foreground">Pay {host}</span>
        ) : (
          <a
            href={upiLink(upi, amount, `SplitClub ${bill.restaurant}`, payerName)}
            className={buttonClass("primary")}
          >
            Pay {host} on UPI
          </a>
        )}
      </div>
      {!paid && amount > 0 && upi && (
        <p className="mx-auto max-w-md px-4 pb-2 text-xs text-muted-foreground">
          Not on your phone? Pay {inr(amount)} to <span className="font-mono">{bill.upi}</span>
        </p>
      )}
      {!paid && amount > 0 && (
        <p className="mx-auto max-w-md px-4 pb-3 text-sm text-muted-foreground">
          {said ? `Told ${host}. Waiting for them to confirm. ` : "Already paid? "}
          <button type="button" onClick={tellHost} className="font-medium text-primary">
            {said ? "Undo" : "I've paid"}
          </button>
        </p>
      )}
    </div>
  );
}
