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
  Pencil,
  Plus,
  Share2,
  Trash2,
  Unlock,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import receiptArt from "@/assets/3d/receipt.webp";
import { UpiPay } from "./upi-pay";
import { BottomFade } from "./bottom-fade";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import {
  addOfflineMember,
  deleteBill,
  setClaim,
  setPaid,
  setRestaurant,
  setSaidPaid,
  setStatus,
} from "@/lib/bills";
import {
  breakdown,
  claimedPortions,
  claimOf,
  inr,
  portionsLeft,
  r2,
  upiOf,
  type Breakdown,
  type PersonShare,
} from "@/lib/split";
import type { Bill, Item } from "@/lib/types";
import { cn, textZoom } from "@/lib/utils";
import { Avatar, Button, buttonClass, SectionTitle, Sheet } from "./kit";
import { paidFlow } from "./paid-flow";
import { Remind } from "./remind";
import { SettleUp, WhoPaid } from "./settle-up";
import { Ticket } from "./ticket";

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
  // When only the host paid, everyone else gets the pay bar. Otherwise "Settle up" lists payments.
  // On a trip I’m in, money moves once in the trip, so paying and ticking off aren’t offered here.
  const { trips } = useData();
  const inTrip = trips.some((v) => v.trip.code === bill.trip);
  const owes = !inTrip && !b.settle && me !== undefined && !me.isPayer;
  // The host can tick items on behalf of people without a phone.
  const [actingFor, setActingFor] = useState(uid);
  const actingName = bill.members[actingFor]?.name ?? "you";

  return (
    <div className={cn("space-y-5", owes && "pb-56")}>
      <header className="pt-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-words text-title font-bold leading-tight">{bill.restaurant}</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {isHost ? "Your bill" : `${bill.hostName}’s bill`} · Code{" "}
              <span className="font-mono text-foreground">{bill.code}</span>
            </p>
            {bill.status !== "open" && (
              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground">
                <Lock className="h-3 w-3" /> {bill.status === "locked" ? "No changes" : "Finished"}
              </span>
            )}
          </div>
          {isHost && <RenameBill bill={bill} />}
        </div>
      </header>

      {isHost && <HostPanel bill={bill} b={b} inTrip={inTrip} />}
      {!isHost && <BillTotal bill={bill} total={b.grandTotal} />}

      {!inTrip && <SettleUp bill={bill} b={b} uid={uid} />}

      {isHost && open && bill.memberIds.length > 0 && (
        <ClaimingFor bill={bill} value={actingFor} onChange={setActingFor} />
      )}

      <section>
        <SectionTitle>
          {open
            ? isHost && actingFor !== uid
              ? `What did ${actingName} have?`
              : "What did you have?"
            : "Items"}
        </SectionTitle>
        <div className="space-y-2">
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
            {bill.hostName} has stopped changes. You can still pay.
          </p>
        )}
      </section>

      <Totals bill={bill} b={b} isHost={isHost} />

      {isHost && bill.memberIds.length > 1 && <WhoPaid bill={bill} b={b} uid={uid} />}

      <People bill={bill} b={b} isHost={isHost} uid={uid} inTrip={inTrip} />

      {isHost && <HostActions bill={bill} />}

      {!isHost && !isMember && (
        <p className="text-center text-sm text-muted-foreground">
          Want to see what you spend and owe?{" "}
          <Link to="/" className="font-medium text-primary">
            Create a free account
          </Link>
        </p>
      )}

      {owes && (
        <PayBar bill={bill} uid={uid} amount={me.total} total={b.grandTotal} paid={me.paid} />
      )}
    </div>
  );
}

/** Someone at this bill, with my own photo or the avatar they made. */
function Who({ bill, id, name, size }: { bill: Bill; id: string; name: string; size: number }) {
  const { user, profile } = useAuth();
  return (
    <Avatar
      name={name}
      size={size}
      src={id === user?.uid ? profile?.avatar || undefined : undefined}
      uid={bill.members[id]?.offline ? undefined : id}
    />
  );
}

/** What everyone is splitting, and who is on the bill. */
function BillTotal({ bill, total }: { bill: Bill; total: number }) {
  return (
    <Ticket
      name={`bill-${bill.code}`}
      art={
        <img
          src={receiptArt}
          alt=""
          aria-hidden
          className="float pointer-events-none absolute z-10 -right-3 -top-7 h-28 w-28 rotate-12"
        />
      }
      tone="pop-blue"
      className="relative z-10"
      stub={
        <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4">
          <div className="flex pl-1">
            {bill.memberIds.slice(0, 6).map((id) => (
              <span key={id} className="-ml-1 flex rounded-full bg-white ring-2 ring-ink">
                <Who bill={bill} id={id} name={bill.members[id]?.name ?? "Guest"} size={30} />
              </span>
            ))}
          </div>
          <p className="text-sm font-medium">
            {bill.items.length} {bill.items.length === 1 ? "item" : "items"}
          </p>
        </div>
      }
    >
      <div className="relative p-4 pb-5">
        <p className="text-xs">Bill total</p>
        <p className="num text-display font-bold leading-tight">{inr(total)}</p>
      </div>
    </Ticket>
  );
}

/** Pencil beside the title: the host fixes a place name the bill photo got wrong. */
function RenameBill({ bill }: { bill: Bill }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const value = name.trim().slice(0, 80);
    if (!value) return void toast.error("Enter the name.");
    // Not awaited: the title updates from the local cache at once, even with no signal.
    setRestaurant(bill.code, value).catch((err) => toast.error(authErrorMessage(err)));
    setOpen(false);
  };

  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        aria-label="Change name"
        onClick={() => {
          setName(bill.restaurant);
          setOpen(true);
        }}
      >
        <Pencil className="h-4 w-4" />
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Change name">
        <form onSubmit={save} className="space-y-3">
          <label className="label" htmlFor="place-name">
            Place
          </label>
          <input
            id="place-name"
            autoFocus
            className="field"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" block>
            Save
          </Button>
        </form>
      </Sheet>
    </>
  );
}

/** Copy text, and say so only if it worked (clipboard can be blocked or missing). */
async function copy(text: string, done: string) {
  try {
    if (!navigator.clipboard) throw new Error("no clipboard");
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error(`Couldn’t copy. Here it is: ${text}`);
  }
}

function HostPanel({ bill, b, inTrip }: { bill: Bill; b: Breakdown; inTrip: boolean }) {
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
    const text = `${bill.restaurant}: choose what you had and pay your share.`;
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
    <Ticket
      name={`bill-${bill.code}`}
      tone="pop-blue"
      stub={
        <div className="px-4 pb-3 pt-5">
          {b.toCollect > 0 && !inTrip ? (
            <div>
              <div className="flex flex-wrap justify-between gap-x-3 text-sm">
                <span className="text-muted-foreground">Paid back</span>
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
                aria-label="Paid back"
              >
                <div
                  className="meter-fill h-full rounded-full bg-primary"
                  style={{ width: `${pct}%` }}
                />
              </div>
              {!b.settle && <StillOwes bill={bill} b={b} />}
            </div>
          ) : (
            <p className="text-sm">
              {bill.items.length} {bill.items.length === 1 ? "item" : "items"} · {inr(b.grandTotal)}
            </p>
          )}
        </div>
      }
    >
      <div className="p-4 pb-5">
        {bill.status === "open" ? (
          <div className="flex flex-wrap items-center gap-4">
            <div className="h-28 w-28 shrink-0 rounded-[14px] bg-white p-1.5 max-[359px]:h-24 max-[359px]:w-24">
              {qr ? (
                <img src={qr} alt={`QR code for bill ${bill.code}`} className="h-full w-full" />
              ) : null}
            </div>
            <div className="min-w-[9rem] flex-1">
              <p className="text-sm text-muted-foreground">Friends scan this, or type</p>
              <p className="mt-0.5 font-mono text-2xl font-medium tracking-[0.2em]">{bill.code}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" onClick={share}>
                  <Share2 className="h-4 w-4" /> Share
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label="Copy bill code"
                  onClick={() => void copy(bill.code, "Code copied")}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs">Bill total</p>
              <p className="num text-display font-bold leading-tight">{inr(b.grandTotal)}</p>
            </div>
            <Button size="sm" className="h-12" onClick={share}>
              <Share2 className="h-4 w-4" /> Share
            </Button>
          </div>
        )}
      </div>
    </Ticket>
  );
}

/** The host ticks someone off. The last one finishes the bill, so that one is celebrated. */
async function markPaid(bill: Bill, b: Breakdown, p: PersonShare, paid: boolean, from: DOMRect) {
  try {
    await setPaid(bill.code, p.uid, paid, p.total);
  } catch (e) {
    return void toast.error(authErrorMessage(e));
  }
  const left = b.people.some((x) => x.uid !== p.uid && !x.isPayer && !x.paid && r2(x.total) > 0);
  if (paid && !left) paidFlow(from, "All paid back", `${inr(b.toCollect)} for ${bill.restaurant}`);
}

/** Who hasn’t paid me back yet, where I look first. The full list is further down. */
function StillOwes({ bill, b }: { bill: Bill; b: Breakdown }) {
  const [asking, setAsking] = useState<PersonShare | null>(null);
  const waiting = b.people.filter((p) => !p.isPayer && !p.paid && r2(p.total) > 0);
  const shown = waiting.slice(0, 3);
  const more = waiting.length - shown.length;
  return (
    <>
      <ul className="mt-3 space-y-2 empty:hidden">
        {shown.map((p) => {
          const said = Boolean(bill.members[p.uid]?.saidPaid);
          return (
            <li key={p.uid} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Who bill={bill} id={p.uid} name={p.name} size={36} />
              <p className="min-w-[6rem] flex-1 text-sm">
                <span className="block break-words font-semibold">{p.name}</span>
                <span className="num block">
                  {said ? `Says they paid ${inr(p.total)}` : `Owes ${inr(p.total)}`}
                </span>
              </p>
              {said ? (
                <Button
                  size="sm"
                  onClick={(e) =>
                    void markPaid(bill, b, p, true, e.currentTarget.getBoundingClientRect())
                  }
                >
                  Mark paid
                </Button>
              ) : (
                <Button size="sm" onClick={() => setAsking(p)}>
                  Remind
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {more > 0 && (
        <button
          type="button"
          className="mt-1 min-h-12 text-sm font-semibold underline"
          onClick={() => document.getElementById("shares")?.scrollIntoView({ block: "start" })}
        >
          {more} more to pay
        </button>
      )}
      <Sheet
        open={asking !== null}
        onClose={() => setAsking(null)}
        title={asking ? `Remind ${asking.name}` : ""}
      >
        {asking && (
          <Remind
            friend={{
              key: asking.uid,
              name: asking.name,
              realName: asking.name,
              net: asking.total,
              bills: [
                {
                  code: bill.code,
                  restaurant: bill.restaurant,
                  amount: asking.total,
                  createdAt: bill.createdAt,
                },
              ],
            }}
          />
        )}
      </Sheet>
    </>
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
    const who = name.trim().toLowerCase();
    if (!who) return void toast.error("Enter a name.");
    if (Object.values(bill.members).some((m) => m.name.toLowerCase() === who))
      return void toast.error(`Someone called ${name.trim()} is already here. Add an initial?`);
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
      <SectionTitle>Choosing for</SectionTitle>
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
                "flex h-12 shrink-0 items-center gap-2 rounded-full border pl-2 pr-4 text-sm transition-colors",
                active
                  ? "border-primary bg-primary-soft font-medium text-primary"
                  : "border-border bg-card",
              )}
            >
              <Who bill={bill} id={id} name={m.name} size={26} />
              {id === bill.hostId ? "Me" : m.name}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="flex h-12 shrink-0 items-center gap-1.5 rounded-full border border-dashed border-input px-3 text-sm text-muted-foreground"
        >
          <UserPlus className="h-4 w-4" /> Add person
        </button>
      </div>
      <p className="mt-2 px-1 text-sm text-muted-foreground">
        No phone? Add them and choose for them.
      </p>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a person">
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
            Add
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
  const mine = claimOf(bill, item, memberId);
  const claimed = claimedPortions(bill, item.id);
  const left = portionsLeft(bill, item, memberId);
  const claimers = bill.memberIds
    .filter((id) => claimOf(bill, item, id) > 0)
    .map((id) => {
      const n = claimOf(bill, item, id);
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
  if (item.hostOnly) detail = `${bill.hostName} pays for this`;
  else if (item.wholeTable)
    detail = `Everyone shares · ${inr(item.price / Math.max(1, bill.memberIds.length))} each`;
  else if (item.portions > 1)
    detail = claimers.length
      ? `${item.portions - claimed} left · ${claimers.join(", ")}`
      : `${item.portions} pieces`;
  else
    detail = claimers.length
      ? `${claimers.join(", ")} · ${inr(item.price / claimers.length)} each`
      : "Nobody yet";

  const claimable = !item.hostOnly && !item.wholeTable;
  if (claimable && item.portions > 1 && mine > 0)
    detail = `${who === "I" ? "You" : who} had ${mine} of ${item.portions} · ${item.portions - claimed} left`;

  return (
    <div
      className={cn(
        "flex items-center gap-3 px-4 py-3.5 transition-colors",
        mine > 0 ? "pop pop-lav !rounded-[22px]" : "rounded-[22px] bg-card",
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          {/* No min-w-0: a huge price moves below before the name breaks into letters. */}
          <p className="max-w-full break-words font-medium">{item.name}</p>
          <span className="num shrink-0 text-sm text-muted-foreground">
            {inr(item.price, { decimals: item.price % 1 !== 0 })}
          </span>
        </div>
        <p className="mt-0.5 break-words text-sm text-muted-foreground">{detail}</p>
      </div>
      {claimable &&
        (item.portions > 1 ? (
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              aria-label={`One less ${item.name}`}
              disabled={!editable || busy || mine === 0}
              onClick={() => update(mine - 1)}
              className="press flex h-12 w-12 items-center justify-center rounded-full border border-input disabled:opacity-40"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span
              className="num w-5 text-center font-medium"
              aria-label={`${mine} ${mine === 1 ? "piece" : "pieces"}`}
            >
              {mine}
            </span>
            <button
              type="button"
              aria-label={`One more ${item.name}`}
              disabled={!editable || busy || mine >= left}
              onClick={() => update(mine + 1)}
              className="press flex h-12 w-12 items-center justify-center rounded-full border border-input disabled:opacity-40"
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
              "press flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 transition-colors disabled:opacity-40",
              mine > 0 ? "border-primary bg-primary text-primary-foreground" : "border-input",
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
    { label: "Discount", value: -b.discountTotal },
  ].filter((r) => r.value !== 0);
  return (
    <section className="card p-4 text-sm">
      {rows.map((r) => (
        <div key={r.label} className="flex justify-between py-1">
          <span className="text-muted-foreground">{r.label}</span>
          <span className="num">
            {r.value < 0 && "−"}
            {inr(Math.abs(r.value), { decimals: r.value % 1 !== 0 })}
          </span>
        </div>
      ))}
      <div className="mt-2 flex justify-between border-t border-border pt-3 text-body font-semibold">
        <span>Total</span>
        <span className="num">{inr(b.grandTotal)}</span>
      </div>
      {isHost && b.unclaimed > 0 && (
        <p className="mt-3 rounded-[10px] bg-secondary px-3 py-2 text-muted-foreground">
          {inr(b.unclaimed)} of items not chosen yet.{" "}
          {b.settle ? "Payments wait until it is." : "It counts as yours for now."}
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
  inTrip,
}: {
  bill: Bill;
  b: Breakdown;
  isHost: boolean;
  uid: string;
  inTrip: boolean;
}) {
  return (
    <section id="shares" className="scroll-mt-4">
      <SectionTitle
        action={
          isHost && !inTrip && b.people.length > 1 ? (
            <WhatsAppSummary bill={bill} b={b} />
          ) : undefined
        }
      >
        Everyone’s share
      </SectionTitle>
      <div className="card divide-y divide-border overflow-hidden">
        {b.people.map((p) => (
          <div key={p.uid} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <Who bill={bill} id={p.uid} name={p.name} size={44} />
            <div className="min-w-[6.5rem] flex-1">
              <p className="break-words font-medium">
                {p.name}
                {p.uid === uid && <span className="font-normal text-muted-foreground"> (you)</span>}
              </p>
              <p className="num text-sm text-muted-foreground">
                {b.settle
                  ? p.isPayer
                    ? `Paid ${inr(b.settle.paidIn[p.uid]!)} at the counter`
                    : shareParts(p)
                  : p.isPayer
                    ? "Paid the bill"
                    : p.frozen
                      ? "Paid"
                      : !p.paid && bill.members[p.uid]?.saidPaid
                        ? `Says they paid ${inr(bill.members[p.uid]!.saidPaid!)}`
                        : shareParts(p)}
              </p>
            </div>
            <div className="ml-auto flex items-center gap-3">
              <span className="num font-medium">{inr(p.total)}</span>
              {!inTrip && b.settle && !b.settle.problem && (
                <Balance net={b.settle.net[p.uid] ?? 0} />
              )}
              {!inTrip &&
                !b.settle &&
                !p.isPayer &&
                (p.total === 0 && !p.frozen ? (
                  <span className="shrink-0 text-sm text-muted-foreground">Nothing to pay</span>
                ) : isHost ? (
                  <button
                    type="button"
                    onClick={(e) =>
                      void markPaid(bill, b, p, !p.paid, e.currentTarget.getBoundingClientRect())
                    }
                    aria-pressed={p.paid}
                    className={cn(
                      "press flex min-h-12 shrink-0 items-center gap-1 rounded-full border px-3.5 text-sm font-medium transition-colors",
                      p.paid
                        ? "border-[var(--c-lime)] bg-[var(--c-lime)] text-ink"
                        : "border-input",
                    )}
                  >
                    {p.paid && <Check className="h-4 w-4" />}
                    {p.paid ? "Paid" : "Mark paid"}
                  </button>
                ) : (
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-3 py-1 text-xs font-semibold text-ink",
                      p.paid ? "bg-[var(--c-lime)]" : "bg-[var(--c-orange)]",
                    )}
                  >
                    {p.paid ? "Paid" : "Not yet"}
                  </span>
                ))}
            </div>
          </div>
        ))}
      </div>
      {b.people.length === 1 && (
        <p className="mt-2 px-1 text-sm text-muted-foreground">
          No one has joined yet. Share the code.
        </p>
      )}
    </section>
  );
}

/** What someone still has to get or give, once several payments are in play. */
function Balance({ net }: { net: number }) {
  return (
    <span
      className={cn(
        "num shrink-0 rounded-full px-3 py-1 text-xs font-semibold text-ink",
        net < 0 ? "bg-[var(--c-orange)]" : "bg-[var(--c-lime)]",
      )}
    >
      {net < 0 ? `Owes ${inr(-net)}` : net > 0 ? `Gets ${inr(net)}` : "Settled"}
    </span>
  );
}

/**
 * "₹447 food · ₹22 GST · ₹30 fees · ₹71 service & tip". Parts are rounded so they add up to
 * the total: service & tip takes whatever is left after rounded food, GST and fees.
 */
function shareParts(p: PersonShare): string {
  const food = r2(p.food);
  const gst = r2(p.tax);
  const fees = r2(p.fees);
  const off = r2(p.off);
  const rest = r2(p.total + off - food - gst - fees);
  return [
    `${inr(food)} food`,
    gst > 0 && `${inr(gst)} GST`,
    fees > 0 && `${inr(fees)} fees`,
    rest > 0 && `${inr(rest)} service & tip`,
    off > 0 && `−${inr(off)} discount`,
  ]
    .filter(Boolean)
    .join(" · ");
}

function WhatsAppSummary({ bill, b }: { bill: Bill; b: Breakdown }) {
  const lines = [
    `*${bill.restaurant}* — total ${inr(b.grandTotal)}`,
    "",
    ...(b.settle
      ? b.settle.transfers.map((t) => {
          const upi = upiOf(bill, t.to);
          const to = bill.members[t.to]?.name ?? "Guest";
          return `• ${bill.members[t.from]?.name ?? "Guest"} pays ${to} ${inr(t.amount)}${upi ? ` (${upi})` : ""}`;
        })
      : [
          ...b.people
            .filter((p) => !p.isPayer)
            .map((p) => `• ${p.name}: ${inr(p.total)}${p.paid ? " ✓ paid" : ""}`),
          "",
          `Pay ${bill.hostName} on UPI: ${bill.upi}`,
        ]),
    `Details: ${billUrl(bill.code)}`,
  ];
  return (
    <a
      href={`https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`}
      target="_blank"
      rel="noreferrer"
      className="tap relative inline-flex min-h-6 items-center text-sm font-medium text-primary"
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
          onClick={() => run(() => setStatus(bill.code, "locked"), "Changes stopped")}
        >
          <Lock className="h-4 w-4" /> Stop changes
        </Button>
      ) : (
        <Button
          variant="secondary"
          block
          loading={busy}
          onClick={() => run(() => setStatus(bill.code, "open"), "Changes allowed")}
        >
          <Unlock className="h-4 w-4" /> Allow changes
        </Button>
      )}
      <Button variant="ghost" block onClick={() => setMenu(true)}>
        <MoreHorizontal className="h-4 w-4" /> More
      </Button>

      <Sheet open={menu} onClose={() => setMenu(false)} title="More">
        <div className="space-y-2">
          {bill.status !== "closed" && (
            <Button
              variant="secondary"
              block
              loading={busy}
              onClick={() => run(() => setStatus(bill.code, "closed"), "Bill finished")}
            >
              <Check className="h-4 w-4" /> Finish bill
            </Button>
          )}
          <p className="px-1 pb-2 text-sm text-muted-foreground">
            Finishing stops changes and keeps the bill in your history. You can still mark payments,
            or allow changes again.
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

      <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete bill?">
        <p className="text-sm text-muted-foreground">
          {bill.restaurant} will be removed for everyone. This can’t be undone.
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
            Delete bill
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
  total,
  paid,
}: {
  bill: Bill;
  uid: string;
  amount: number;
  total: number;
  paid: boolean;
}) {
  const said = Boolean(bill.members[uid]?.saidPaid);
  const tellHost = async (from: DOMRect) => {
    try {
      await setSaidPaid(bill.code, uid, said ? null : amount);
      if (!said) paidFlow(from, `${inr(amount)} paid`, `${host} will check it.`);
    } catch (e) {
      toast.error(authErrorMessage(e));
    }
  };
  const payerName = bill.members[bill.hostId]?.name ?? bill.hostName;
  const host = payerName.split(" ")[0];
  const upi = bill.upi;

  return (
    <div className="fixed inset-x-0 bottom-[var(--bar-shift,0px)] z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-none animate-in slide-in-from-bottom-4 fade-in duration-300">
      <BottomFade />
      <div
        className={cn(
          "pop relative mx-auto max-w-md py-1 shadow-[0_16px_32px_-12px_var(--shadow)] transition-colors duration-250",
          paid ? "pop-lime" : "pop-orange",
        )}
      >
        <div className="flex flex-wrap items-center justify-end gap-3 px-4 py-3">
          <ShareRing part={total > 0 ? amount / total : 0} />
          <div className="max-w-full flex-1">
            <p className="text-xs">Your share</p>
            <p className="num text-2xl font-bold leading-tight">{inr(amount)}</p>
          </div>
          {amount === 0 ? (
            <span className="text-sm text-muted-foreground">
              {bill.status === "open" ? "Choose what you had" : "Nothing to pay"}
            </span>
          ) : paid ? (
            <span className="inline-flex h-11 items-center gap-1.5 rounded-full bg-primary-soft px-4 font-medium text-primary animate-in fade-in zoom-in-95 duration-250">
              <Check className="h-4 w-4" /> Paid
            </span>
          ) : !upi ? (
            <span className="text-sm text-muted-foreground">Pay {host}</span>
          ) : (
            <UpiPay upi={upi} amount={amount} name={host ?? payerName} />
          )}
        </div>
        {!paid && amount > 0 && upi && (
          <p className="mx-auto max-w-md px-4 pb-2 text-xs text-muted-foreground">
            Or send {inr(amount)} to <span className="font-mono">{bill.upi}</span>
          </p>
        )}
        {!paid && amount > 0 && (
          <p className="mx-auto max-w-md px-4 pb-3 text-sm text-muted-foreground">
            {said ? `${host} will check. ` : "Paid another way? "}
            <button
              type="button"
              onClick={(e) => void tellHost(e.currentTarget.getBoundingClientRect())}
              className="press ml-1 min-h-12 rounded-full border border-input px-4 font-semibold text-primary"
            >
              {said ? "Undo" : "I’ve paid"}
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

/** How much of the bill is mine, as a ring. */
function ShareRing({ part }: { part: number }) {
  const pct = Math.min(100, Math.round(part * 100));
  return (
    <span className="relative h-14 w-14 shrink-0" aria-hidden>
      <svg viewBox="0 0 56 56" className="h-full w-full -rotate-90">
        <circle cx="28" cy="28" r="23" fill="none" strokeWidth="8" className="stroke-white/60" />
        {pct > 0 && (
          <circle
            cx="28"
            cy="28"
            r="23"
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${pct} 100`}
            className="stroke-ink transition-[stroke-dasharray] duration-500"
          />
        )}
      </svg>
      <span
        className="num absolute inset-0 flex items-center justify-center font-semibold"
        // The ring is a fixed size, so its figure mustn’t grow past it.
        style={{ fontSize: 12 / Math.max(1, textZoom() / 1.2) }}
      >
        {pct}%
      </span>
    </span>
  );
}
