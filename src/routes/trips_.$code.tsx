import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Check, Keyboard, Plus, ScanLine, Share2 } from "lucide-react";
import { toast } from "sonner";
import { MemberShell } from "@/components/app-shell";
import { BottomFade } from "@/components/bottom-fade";
import {
  Avatar,
  Button,
  buttonClass,
  EmptyState,
  PageHeader,
  SectionTitle,
  Sheet,
  Spinner,
} from "@/components/kit";
import { Notifications } from "@/components/reminders";
import { UpiPay } from "@/components/upi-pay";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { useDraft, useSavedDraft } from "@/hooks/use-draft";
import { createTripExpense } from "@/lib/bills";
import { saveDraft } from "@/lib/draft";
import { PUBLIC_URL } from "@/lib/firebase";
import { inviteFriends } from "@/lib/invite";
import {
  friendBalances,
  isTypedExpense,
  myShare,
  myTripBills,
  tripName,
  tripSettle,
} from "@/lib/insights";
import { breakdown, claimOf, inr, isUpi, payerOf } from "@/lib/split";
import { confirmTripReceived, joinTrip, setTripSent, setTripUpi } from "@/lib/trips";
import type { Bill, TripView } from "@/lib/types";
import { canScan } from "@/lib/scan";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/trips_/$code")({
  head: () => ({ meta: [{ title: "Trip — SplitClub" }] }),
  component: () => (
    <MemberShell back="/trips">
      <TripPage />
    </MemberShell>
  ),
});

function TripPage() {
  const code = Route.useParams().code.trim().toUpperCase();
  const { user, profile } = useAuth();
  const { trips } = useData();
  const view = trips.find((v) => v.trip.code === code);
  const [failed, setFailed] = useState<string | null>(null);
  const me = view && user ? view.trip.members[user.uid] : undefined;

  // Opening a trip's link or code joins it. Joining twice changes nothing.
  const joining = Boolean(!view && user && profile?.displayName);
  useEffect(() => {
    if (!joining) return;
    setFailed(null);
    joinTrip(code, user!.uid, { name: profile!.displayName, upi: profile!.upi }).catch(
      (e: unknown) => setFailed(authErrorMessage(e)),
    );
  }, [joining, code, user, profile]);

  // Friends pay me on whatever UPI ID my profile says now.
  const upi = profile?.upi ?? "";
  const stale = Boolean(me && upi && me.upi !== upi);
  useEffect(() => {
    if (stale) void setTripUpi(code, user!.uid, upi).catch(() => {});
  }, [stale, code, user, upi]);

  if (view && user) return <Room view={view} uid={user.uid} />;
  return (
    <div>
      <PageHeader title="Trip" back="/trips" />
      {failed ? (
        <EmptyState icon="peace" title="Couldn't open this trip" body={failed} />
      ) : (
        <Spinner />
      )}
    </div>
  );
}

type Panel = "add" | "settle" | "mine" | null;

function Room({ view, uid }: { view: TripView; uid: string }) {
  const { trip, bills } = view;
  const addKey = `trip-expense:${uid}:${trip.code}`;
  const kept = useSavedDraft<ExpenseDraft>(addKey);
  // A half-typed expense comes back open.
  const [panel, setPanel] = useState<Panel>(kept ? "add" : null);
  const close = useCallback(() => setPanel(null), []);
  const { net, transfers, unpicked, broken } = tripSettle(view);
  const mine = net[uid] ?? 0;
  const toPay = transfers.filter((t) => t.from === uid);
  const toGet = transfers.filter((t) => t.to === uid);
  const paidByMe = myTripBills(view, uid);
  const cleared = paidByMe.filter((x) => x.cleared).length;
  const paidTotal = paidByMe.reduce((s, x) => s + breakdown(x.bill).grandTotal, 0);

  const days = new Map<string, Bill[]>();
  for (const b of bills) {
    const day = new Date(b.createdAt).toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
    days.set(day, [...(days.get(day) ?? []), b]);
  }
  const share = () =>
    void inviteFriends(`Join "${trip.name}" on SplitClub:`, `/trips/${trip.code}`);
  const people = trip.memberIds.length;
  const big = "!h-14 min-w-0 flex-1 whitespace-nowrap";

  return (
    <div className="space-y-4 pb-20">
      <PageHeader
        title={trip.name}
        back="/trips"
        action={
          <div className="flex gap-2">
            <button
              type="button"
              aria-label="Invite friends to this trip"
              onClick={share}
              className="press flex h-12 w-12 items-center justify-center rounded-full bg-card"
            >
              <Share2 className="h-5 w-5" />
            </button>
            <Notifications />
          </div>
        }
      />
      <p className="!-mt-4 px-1 text-xs text-muted-foreground">
        {people} {people === 1 ? "person" : "people"} · code {trip.code}
      </p>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setPanel("settle")}
          className="pop pop-orange press p-4 text-left"
        >
          <span className="block text-xs">You owe</span>
          <span className="num block text-[28px] font-bold leading-tight">
            {inr(Math.max(0, -mine))}
          </span>
          <span className="block text-xs">
            {toPay.length ? `to ${toPay.map((t) => tripName(view, t.to)).join(", ")}` : "nothing"}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setPanel("settle")}
          className="pop pop-lime press p-4 text-left"
        >
          <span className="block text-xs">You'll get back</span>
          <span className="num block text-[28px] font-bold leading-tight">
            {inr(Math.max(0, mine))}
          </span>
          <span className="block text-xs">
            {toGet.length
              ? `from ${toGet.length} ${toGet.length === 1 ? "person" : "people"}`
              : "nothing"}
          </span>
        </button>
      </div>

      {paidByMe.length > 0 && (
        <button
          type="button"
          onClick={() => setPanel("mine")}
          className="pop pop-blue press block w-full p-4 text-left"
        >
          <span className="block text-xs">Your bills · you paid {inr(paidTotal)}</span>
          <span className="num block text-lg font-bold">
            {cleared} of {paidByMe.length} cleared
          </span>
          <span className="mt-2 block h-2 overflow-hidden rounded-full bg-[rgb(16_16_20/0.18)]">
            <span
              className="block h-full rounded-full bg-[#101014]"
              style={{ width: `${(cleared / paidByMe.length) * 100}%` }}
            />
          </span>
        </button>
      )}

      {transfers.length > 0 && (
        <Button variant="secondary" block onClick={() => setPanel("settle")}>
          Settle up · {transfers.length} {transfers.length === 1 ? "payment" : "payments"}
        </Button>
      )}
      <Unfinished unpicked={unpicked} broken={broken} />

      {bills.length === 0 ? (
        <EmptyState
          icon="planning"
          title="Nothing added yet"
          body="Invite your friends, then add the first expense."
          action={
            <Button variant="secondary" onClick={share}>
              Invite friends
            </Button>
          }
        />
      ) : (
        [...days].map(([day, list]) => (
          <section key={day}>
            <SectionTitle>{day}</SectionTitle>
            <ul className="space-y-2">
              {list.map((b) => (
                <li key={b.code}>
                  <ExpenseRow bill={b} view={view} uid={uid} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <BottomFade />
        <div className="relative mx-auto flex max-w-md gap-2">
          <Button className={big} onClick={() => setPanel("add")}>
            <Plus className="h-5 w-5" /> Expense
          </Button>
          <Link
            to="/create"
            search={canScan() ? { scan: "1", trip: trip.code } : { mode: "type", trip: trip.code }}
            className={cn(buttonClass("secondary"), big)}
          >
            {canScan() ? <ScanLine className="h-5 w-5" /> : <Keyboard className="h-5 w-5" />}
            {canScan() ? "Scan bill" : "Type a bill"}
          </Link>
        </div>
      </div>

      <Sheet open={panel === "add"} onClose={close} title="Add expense">
        <AddExpense view={view} uid={uid} draftKey={addKey} done={close} />
      </Sheet>
      <Sheet open={panel === "settle"} onClose={close} title={`Settle ${trip.name}`}>
        <Settle view={view} uid={uid} />
      </Sheet>
      <Sheet open={panel === "mine"} onClose={close} title="Your bills">
        <ul className="space-y-2">
          {paidByMe.map((x) => (
            <li key={x.bill.code}>
              <Link
                to="/bill/$code"
                params={{ code: x.bill.code }}
                className="press flex items-center gap-3 rounded-[22px] bg-secondary px-4 py-3"
              >
                <span className="min-w-0 flex-1 truncate font-medium">{x.bill.restaurant}</span>
                <span className="num text-sm">{inr(breakdown(x.bill).grandTotal)}</span>
                <span
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-semibold text-[#101014]",
                    x.cleared ? "bg-[#d3f564]" : "bg-[#8fa3ff]",
                  )}
                >
                  {x.cleared ? "Cleared" : "Open"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">
          Trip money is paid in one go, so the oldest bills clear first.
        </p>
      </Sheet>
    </div>
  );
}

function Unfinished({ unpicked, broken }: { unpicked: Bill[]; broken: Bill[] }) {
  const list = [...unpicked, ...broken.filter((b) => !unpicked.includes(b))];
  if (list.length === 0) return null;
  return (
    <div className="pop pop-pink space-y-1 p-4 text-sm">
      <p className="font-semibold">Not final yet</p>
      {list.map((b) => (
        <Link key={b.code} to="/bill/$code" params={{ code: b.code }} className="block underline">
          {b.restaurant}:{" "}
          {broken.includes(b) ? "who paid doesn't add up" : "not everything is picked"}
        </Link>
      ))}
    </div>
  );
}

function ExpenseRow({ bill, view, uid }: { bill: Bill; view: TripView; uid: string }) {
  const b = breakdown(bill);
  const sharers = isTypedExpense(bill)
    ? bill.memberIds.filter((id) => claimOf(bill, bill.items[0]!, id)).length
    : bill.memberIds.length;
  const payers = Object.keys(bill.payments ?? { [payerOf(bill)]: 1 });
  const who = payers.map((id) => (id === uid ? "You" : tripName(view, id))).join(" + ");
  const mine = bill.memberIds.includes(uid) ? myShare(bill, uid) : 0;
  return (
    <Link
      to="/bill/$code"
      params={{ code: bill.code }}
      className="press flex items-center gap-3 rounded-[22px] bg-card px-4 py-3"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{bill.restaurant}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {who} paid ·{" "}
          {sharers === 0
            ? "nobody picked yet"
            : `${sharers} ${sharers === 1 ? "person" : "people"}`}
        </span>
      </span>
      <span className="text-right">
        <span className="num block font-semibold">{inr(b.grandTotal)}</span>
        <span className="num block text-xs text-muted-foreground">yours {inr(mine)}</span>
      </span>
    </Link>
  );
}

type ExpenseDraft = { note: string; amount: string; skip: string[] };

/** What it was, how much, who shares it. Whoever adds it paid it. */
function AddExpense({
  view,
  uid,
  draftKey,
  done,
}: {
  view: TripView;
  uid: string;
  draftKey: string;
  done: () => void;
}) {
  const { profile } = useAuth();
  const saved = useSavedDraft<ExpenseDraft>(draftKey);
  const [note, setNote] = useState(saved?.note ?? "");
  const [amount, setAmount] = useState(saved?.amount ?? "");
  // Remembered as who is left out, so someone who joins meanwhile is in.
  const [skip, setSkip] = useState<string[]>(saved?.skip ?? []);
  const [busy, setBusy] = useState(false);
  useDraft<ExpenseDraft>(draftKey, note || amount ? { note, amount, skip } : null);

  const ids = [uid, ...view.trip.memberIds.filter((id) => id !== uid)];
  const sharing = ids.filter((id) => !skip.includes(id));
  const rupees = Number(amount);
  const ok = note.trim() && rupees > 0 && sharing.length > 0;
  const onlyMe = sharing.length === 1 && sharing[0] === uid;

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true);
    try {
      await createTripExpense(uid, {
        trip: view.trip.code,
        note: note.trim().slice(0, 80),
        amount: rupees,
        upi: profile?.upi ?? "",
        hostName: view.trip.members[uid]!.name,
        mine: sharing.includes(uid),
        others: sharing
          .filter((id) => id !== uid)
          .map((id) => ({ uid: id, name: view.trip.members[id]!.name })),
      });
      saveDraft(draftKey, null);
      toast.success("Added");
      done();
    } catch (err) {
      toast.error(authErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={add} className="space-y-3">
      <p className="!mt-0 -translate-y-2 text-sm text-muted-foreground">
        {view.trip.name} · paid by you
      </p>
      <label className="label" htmlFor="exp-note">
        What was it?
      </label>
      <input
        id="exp-note"
        className="field"
        autoComplete="off"
        maxLength={80}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <label className="label" htmlFor="exp-amount">
        Amount in rupees
      </label>
      <input
        id="exp-amount"
        className="field num text-2xl font-bold"
        inputMode="numeric"
        placeholder="0"
        value={amount}
        // Whole rupees; seven digits is plenty for a trip.
        onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, "").slice(0, 7))}
      />
      <div className="flex items-center justify-between pt-1">
        <p className="label !mb-0">Who shares it?</p>
        <button
          type="button"
          onClick={() => setSkip([])}
          className="h-9 px-2 text-sm font-medium text-primary"
        >
          Everyone
        </button>
      </div>
      <div className="grid grid-cols-5 gap-y-3">
        {ids.map((id) => {
          const on = !skip.includes(id);
          const name = id === uid ? "You" : tripName(view, id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => setSkip((s) => (on ? [...s, id] : s.filter((x) => x !== id)))}
              className={cn("press flex min-w-0 flex-col items-center gap-1", !on && "opacity-40")}
            >
              <span className="relative">
                <Avatar name={tripName(view, id)} uid={id} size={48} />
                {on && (
                  <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#d3f564] text-[#101014]">
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </span>
                )}
              </span>
              <span className="w-full truncate text-center text-xs">{name.split(" ")[0]}</span>
            </button>
          );
        })}
      </div>
      {rupees > 0 && sharing.length > 0 && (
        <div className="pop pop-lav p-3 text-center">
          <p className="text-xs">
            {sharing.length} {sharing.length === 1 ? "person" : "people"}
          </p>
          <p className="num text-2xl font-bold">
            {rupees % sharing.length ? "about " : ""}
            {inr(Math.round(rupees / sharing.length))} each
          </p>
        </div>
      )}
      <Button type="submit" block loading={busy} disabled={!ok}>
        {onlyMe ? "Add" : "Add and tell them"}
      </Button>
    </form>
  );
}

/** The fewest payments that clear the whole trip. */
function Settle({ view, uid }: { view: TripView; uid: string }) {
  const { profile } = useAuth();
  const { bills, trips } = useData();
  const [busy, setBusy] = useState(false);
  const { trip } = view;
  const { transfers, unpicked, broken } = tripSettle(view);
  const friends = friendBalances(bills, uid, profile?.nicknames, profile?.friends, trips);
  const name = (id: string) => (id === uid ? "You" : tripName(view, id));
  const run = async (job: Promise<void>) => {
    setBusy(true);
    try {
      await job;
    } catch (e) {
      toast.error(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const summary = [
    `${trip.name} on SplitClub:`,
    ...transfers.map(
      (t) => `• ${tripName(view, t.from)} pays ${tripName(view, t.to)} ${inr(t.amount)}`,
    ),
    `${PUBLIC_URL}/trips/${trip.code}`,
  ].join("\n");

  if (transfers.length === 0)
    return <p className="py-6 text-center text-sm text-muted-foreground">All clear.</p>;
  // Mine first.
  const sorted = [...transfers].sort(
    (a, b) => Number(b.from === uid || b.to === uid) - Number(a.from === uid || a.to === uid),
  );
  return (
    <div className="space-y-3">
      <Unfinished unpicked={unpicked} broken={broken} />
      {sorted.map((t) => {
        const got = trip.members[t.to]?.got?.[t.from] ?? 0;
        const to = trip.members[t.to]?.upi ?? "";
        const friend = friends.find((f) => f.key === t.from);
        return (
          <div key={`${t.from}-${t.to}`} className="space-y-2 rounded-[22px] bg-secondary p-3">
            <div className="flex items-center gap-3">
              <Avatar
                name={tripName(view, t.from === uid ? t.to : t.from)}
                uid={t.from === uid ? t.to : t.from}
                size={40}
              />
              <p className="min-w-0 flex-1 font-semibold">
                {name(t.from)} {t.from === uid ? "pay" : "pays"} {t.to === uid ? "you" : name(t.to)}
              </p>
              <span className="num font-bold">{inr(t.amount)}</span>
            </div>
            {/* Someone added by hand on one bill can't confirm anything here. */}
            {t.from === uid && !trip.members[t.to] && (
              <p className="text-sm text-muted-foreground">
                {name(t.to)} was added by hand, so the app can't record this one. Pay them directly.
              </p>
            )}
            {t.from === uid &&
              trip.members[t.to] &&
              (t.said > 0 ? (
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span>
                    You said you paid {inr(t.said)}. Waiting for {name(t.to)}.
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => void run(setTripSent(trip.code, uid, t.to, null))}
                  >
                    Undo
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {isUpi(to) ? (
                    <UpiPay upi={to} amount={t.amount} name={name(t.to)} />
                  ) : (
                    <p className="w-full text-sm text-muted-foreground">
                      {name(t.to)} hasn't added a UPI ID. Ask them, or pay in cash.
                    </p>
                  )}
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void run(setTripSent(trip.code, uid, t.to, got + t.amount))}
                  >
                    I've paid
                  </Button>
                </div>
              ))}
            {t.to === uid && (
              <>
                {t.said > 0 && (
                  <p className="text-sm">
                    {name(t.from)} says they paid {inr(t.said)}.
                  </p>
                )}
                <div className="flex gap-2">
                  <Button
                    className="min-w-0 flex-1"
                    disabled={busy}
                    onClick={() =>
                      void run(confirmTripReceived(trip.code, t.from, uid, t.said || t.amount, got))
                    }
                  >
                    Got {inr(t.said || t.amount)}
                  </Button>
                  {/* Their page has both ways to remind. */}
                  {t.said === 0 && friend && friend.net > 0 && (
                    <Link
                      to="/friends/$key"
                      params={{ key: friend.key }}
                      className={buttonClass("secondary")}
                    >
                      Remind
                    </Link>
                  )}
                </div>
              </>
            )}
          </div>
        );
      })}
      <a
        href={`https://wa.me/?text=${encodeURIComponent(summary)}`}
        target="_blank"
        rel="noreferrer"
        className={buttonClass("secondary", "md", true)}
      >
        Share summary on WhatsApp
      </a>
    </div>
  );
}
