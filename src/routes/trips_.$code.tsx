import { type FormEvent, useCallback, useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Check,
  CloudUpload,
  Eye,
  EyeOff,
  Keyboard,
  LogOut,
  MoreHorizontal,
  Pencil,
  Plus,
  ScanLine,
  Share2,
  Trash2,
  UserPlus,
  WifiOff,
} from "lucide-react";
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
import { paidFlow } from "@/components/paid-flow";
import { Notifications } from "@/components/reminders";
import { UpiPay } from "@/components/upi-pay";
import { Waiting } from "@/components/waiting";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { useDraft, useSavedDraft } from "@/hooks/use-draft";
import { useOutbox } from "@/hooks/use-outbox";
import { createTripExpense, deleteBill, updateTripExpense } from "@/lib/bills";
import { saveDraft } from "@/lib/draft";
import { PUBLIC_URL } from "@/lib/firebase";
import { setTripHidden } from "@/lib/profile";
import { inviteFriends } from "@/lib/invite";
import {
  canEditExpense,
  friendBalances,
  hideProblem,
  isTypedExpense,
  leaveProblem,
  myShare,
  myTripBills,
  tripName,
  tripSettle,
} from "@/lib/insights";
import { dropQueued, expenseDraftKey, patchQueued } from "@/lib/outbox";
import { queued } from "@/lib/queued";
import { breakdown, claimOf, inr, isUpi, payerOf, r2 } from "@/lib/split";
import {
  addTripFriend,
  confirmTripReceived,
  deleteTrip,
  joinTrip,
  leaveTrip,
  renameTrip,
  setTripSent,
  setTripUpi,
  undoTripReceived,
  type Received,
} from "@/lib/trips";
import type { Bill, Trip, TripView } from "@/lib/types";
import { canScan } from "@/lib/scan";
import { cn, textZoom } from "@/lib/utils";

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
  const [attempt, setAttempt] = useState(0);
  const me = view && user ? view.trip.members[user.uid] : undefined;

  // Opening a trip’s link or code joins it. Joining twice changes nothing.
  const joining = Boolean(!view && user && profile?.displayName);
  useEffect(() => {
    if (!joining) return;
    setFailed(null);
    joinTrip(code, user!.uid, { name: profile!.displayName, upi: profile!.upi }).catch(
      (e: unknown) => setFailed(authErrorMessage(e)),
    );
  }, [joining, code, user, profile, attempt]);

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
        <EmptyState
          icon="peace"
          title="Couldn’t open this trip"
          body={failed}
          action={<Button onClick={() => setAttempt((n) => n + 1)}>Try again</Button>}
        />
      ) : (
        <Spinner />
      )}
    </div>
  );
}

type Panel = "add" | "edit" | "settle" | "mine" | "invite" | "more" | "rename" | "leave" | null;

function Room({ view, uid }: { view: TripView; uid: string }) {
  const { trip, bills } = view;
  const addKey = expenseDraftKey(uid, trip.code);
  const kept = useSavedDraft<ExpenseDraft>(addKey);
  // A half-typed expense comes back open.
  const [panel, setPanel] = useState<Panel>(kept ? "add" : null);
  const close = useCallback(() => setPanel(null), []);
  const [editCode, setEditCode] = useState("");
  const editing = bills.find((b) => b.code === editCode);
  const { net, transfers, unpicked, broken } = tripSettle(view);
  const mine = net[uid] ?? 0;
  const toPay = transfers.filter((t) => t.from === uid);
  const toGet = transfers.filter((t) => t.to === uid);
  const paidByMe = myTripBills(view, uid);
  const cleared = paidByMe.filter((x) => x.cleared).length;
  const paidTotal = paidByMe.reduce((s, x) => s + breakdown(x.bill).grandTotal, 0);
  const { waiting, online } = useOutbox(uid);
  const unsent = new Set(waiting.filter((q) => q.trip === trip.code).map((q) => q.code));
  // What others will owe me from expenses they can’t see yet.
  const unsentBack = bills
    .filter((b) => unsent.has(b.code))
    .reduce(
      (s, b) => s + breakdown(b).grandTotal - (b.memberIds.includes(uid) ? myShare(b, uid) : 0),
      0,
    );

  const days = new Map<string, Bill[]>();
  for (const b of bills) {
    const day = new Date(b.createdAt).toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
    days.set(day, [...(days.get(day) ?? []), b]);
  }
  const people = trip.memberIds.length;
  const big = "!min-h-14 flex-1";
  const host = trip.hostId === uid;
  const cantLeave = leaveProblem(view, uid, unsent);
  const { profile } = useAuth();
  const navigate = useNavigate();
  const hiddenNow = Boolean(profile?.hiddenTrips?.[trip.code]);
  const cantHide = hideProblem(view, uid, unsent);
  // Not awaited: with no signal it changes on the phone at once and is sent later.
  const setHidden = (hide: boolean) =>
    setTripHidden(uid, trip.code, hide).catch((e: unknown) => toast.error(authErrorMessage(e)));
  const hide = async () => {
    close();
    await navigate({ to: "/trips", replace: true });
    void setHidden(true);
    toast.success(`${trip.name} hidden`, {
      duration: 8000,
      action: { label: "Undo", onClick: () => void setHidden(false) },
    });
  };

  return (
    <div className="space-y-4 pb-20">
      <PageHeader
        title={trip.name}
        back="/trips"
        action={
          <div className="flex gap-2">
            <button
              type="button"
              aria-label="Add friends to this trip"
              onClick={() => setPanel("invite")}
              className="press flex h-12 w-12 items-center justify-center rounded-full bg-card"
            >
              <UserPlus className="h-5 w-5" />
            </button>
            <Notifications />
          </div>
        }
      />
      <p className="!-mt-4 px-1 text-xs text-muted-foreground">
        {people} {people === 1 ? "person" : "people"} · code {trip.code}
      </p>

      {/* A state, not a mistake: one quiet line. The queued rows below carry the detail. */}
      {(!online || unsent.size > 0) && (
        <p
          role="status"
          className="!mt-2 flex w-fit max-w-full items-center gap-2 rounded-[18px] bg-secondary px-3.5 py-1.5 text-xs font-medium"
        >
          {online ? (
            <CloudUpload className="h-4 w-4 shrink-0 text-destructive" />
          ) : (
            <WifiOff className="h-4 w-4 shrink-0 text-destructive" />
          )}
          {online
            ? `${unsent.size} not sent yet · sends by itself`
            : unsent.size
              ? `No signal · ${unsent.size} will send later`
              : "No signal · + Expense still works"}
        </p>
      )}

      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => setPanel("settle")}
          className="pop pop-lime press flex-1 basis-[calc(50%-0.3125rem)] p-4 text-left"
        >
          <span className="block text-xs">You’ll get back</span>
          <span className="num block text-display font-bold leading-tight">
            {inr(Math.max(0, mine))}
          </span>
          <span className="block text-xs">
            {toGet.length
              ? `from ${toGet.length} ${toGet.length === 1 ? "person" : "people"}`
              : "nothing"}
          </span>
          {mine > 0 && unsentBack > 0 && (
            <span className="num block text-xs font-semibold">
              {inr(Math.min(mine, unsentBack))} of this not sent
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setPanel("settle")}
          className="pop pop-orange press flex-1 basis-[calc(50%-0.3125rem)] p-4 text-left"
        >
          <span className="block text-xs">You owe</span>
          <span className="num block text-display font-bold leading-tight">
            {inr(Math.max(0, -mine))}
          </span>
          <span className="block text-xs">
            {toPay.length ? `to ${toPay.map((t) => tripName(view, t.to)).join(", ")}` : "nothing"}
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
              className="block h-full rounded-full bg-ink"
              style={{ width: `${(cleared / paidByMe.length) * 100}%` }}
            />
          </span>
        </button>
      )}

      {(transfers.length > 0 || lastGot.has(trip.code)) && (
        <Button variant="secondary" block onClick={() => setPanel("settle")}>
          {transfers.length
            ? `Settle up · ${transfers.length} ${transfers.length === 1 ? "payment" : "payments"}`
            : "Settled · see last payment"}
        </Button>
      )}
      <Unfinished unpicked={unpicked} broken={broken} />
      <Waiting uid={uid} trip={trip.code} onAgain={() => setPanel("add")} />

      {bills.length === 0 ? (
        <EmptyState
          icon="planning"
          title="Nothing added yet"
          body="Invite your friends, then add the first expense."
          action={
            <Button variant="secondary" onClick={() => setPanel("invite")}>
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
                  <ExpenseRow
                    bill={b}
                    view={view}
                    uid={uid}
                    queued={unsent.has(b.code)}
                    edit={
                      b.hostId === uid && canEditExpense(b)
                        ? () => {
                            setEditCode(b.code);
                            setPanel("edit");
                          }
                        : undefined
                    }
                  />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      <Button variant="ghost" block onClick={() => setPanel("more")}>
        <MoreHorizontal className="h-4 w-4" /> More
      </Button>

      <div className="fixed inset-x-0 bottom-[var(--bar-shift,0px)] z-30 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <BottomFade />
        <div className="relative mx-auto flex max-w-md flex-wrap gap-2">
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

      <Sheet open={panel === "invite"} onClose={close} title="Add friends">
        <Invite view={view} uid={uid} />
      </Sheet>
      <Sheet open={panel === "add"} onClose={close} title="Add expense">
        <AddExpense view={view} uid={uid} draftKey={addKey} done={close} />
      </Sheet>
      <Sheet open={panel === "edit" && Boolean(editing)} onClose={close} title="Edit expense">
        {editing && (
          <AddExpense
            key={editing.code}
            view={view}
            uid={uid}
            draftKey={`${addKey}:edit`}
            editing={editing}
            done={close}
          />
        )}
      </Sheet>
      <Sheet open={panel === "more"} onClose={close} title="More">
        <div className="space-y-2">
          {host && (
            <Button variant="secondary" block onClick={() => setPanel("rename")}>
              <Pencil className="h-4 w-4" /> Rename trip
            </Button>
          )}
          {hiddenNow ? (
            <Button
              variant="secondary"
              block
              onClick={() => {
                void setHidden(false);
                close();
                toast.success(`${trip.name} is back in your trips`);
              }}
            >
              <Eye className="h-4 w-4" /> Show in my trips
            </Button>
          ) : cantHide ? (
            <p className="px-1 py-2 text-sm text-muted-foreground">{cantHide}</p>
          ) : (
            <Button variant="secondary" block onClick={() => void hide()}>
              <EyeOff className="h-4 w-4" /> Hide trip
            </Button>
          )}
          {cantLeave ? (
            <p className="px-1 py-2 text-sm text-muted-foreground">{cantLeave}</p>
          ) : (
            <Button variant="danger" block onClick={() => setPanel("leave")}>
              {host ? <Trash2 className="h-4 w-4" /> : <LogOut className="h-4 w-4" />}
              {host ? "Delete trip" : "Leave trip"}
            </Button>
          )}
        </div>
      </Sheet>
      <Sheet open={panel === "rename"} onClose={close} title="Rename trip">
        <RenameTrip key={trip.name} trip={trip} done={close} />
      </Sheet>
      <Sheet open={panel === "leave"} onClose={close} title={host ? "Delete trip?" : "Leave trip?"}>
        <LeaveTrip trip={trip} uid={uid} onCancel={close} />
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
                <span className="min-w-0 flex-1 break-words font-medium">{x.bill.restaurant}</span>
                <span className="num text-sm">{inr(breakdown(x.bill).grandTotal)}</span>
                <span
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-semibold text-ink",
                    x.cleared ? "bg-[var(--c-lime)]" : "bg-[var(--c-blue)]",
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

/** The trip's maker fixes its name. Not awaited: the title changes from the local cache at once. */
function RenameTrip({ trip, done }: { trip: Trip; done: () => void }) {
  const [name, setName] = useState(trip.name);
  const save = (e: FormEvent) => {
    e.preventDefault();
    const value = name.trim().slice(0, 40);
    if (!value) return void toast.error("Enter the trip’s name.");
    renameTrip(trip.code, value).catch((err: unknown) => toast.error(authErrorMessage(err)));
    done();
  };
  return (
    <form onSubmit={save} className="space-y-3">
      <label className="label" htmlFor="trip-name">
        Trip name
      </label>
      <input
        id="trip-name"
        autoFocus
        className="field"
        maxLength={40}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Button type="submit" block>
        Save
      </Button>
    </form>
  );
}

/**
 * Leave the trip, or for its maker (alone on it) delete it. Goes to the trip list first: this
 * page joins whoever opens it, so leaving while it's still open would join again at once.
 */
function LeaveTrip({ trip, uid, onCancel }: { trip: Trip; uid: string; onCancel: () => void }) {
  const navigate = useNavigate();
  const host = trip.hostId === uid;
  const go = async () => {
    await navigate({ to: "/trips", replace: true });
    // Not awaited: with no signal it's done on the phone at once and sent later.
    (host ? deleteTrip(trip.code) : leaveTrip(trip.code, uid)).catch((e: unknown) =>
      toast.error(authErrorMessage(e)),
    );
    toast.success(host ? `${trip.name} deleted` : `You left ${trip.name}`);
  };
  return (
    <>
      <p className="text-sm text-muted-foreground">
        {host
          ? `${trip.name} will be deleted. This can’t be undone.`
          : `You’ll leave ${trip.name}. You can join again with the code ${trip.code}.`}
      </p>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {host ? "Keep it" : "Stay"}
        </Button>
        <button
          type="button"
          className={cn(buttonClass("primary"), "bg-destructive hover:bg-destructive/90")}
          onClick={() => void go()}
        >
          {host ? "Delete trip" : "Leave trip"}
        </button>
      </div>
    </>
  );
}

/** My friends in the app, one tap each; the link is for people who aren’t there yet. */
function Invite({ view, uid }: { view: TripView; uid: string }) {
  const { profile } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const { trip } = view;
  // Their own name goes on the trip, never my nickname for them: everyone there reads it.
  const friends = Object.values(profile?.friends ?? {})
    .flatMap((f) => (f.uid && f.uid !== uid ? [{ uid: f.uid, name: f.name }] : []))
    .sort((a, b) => a.name.localeCompare(b.name));
  const path = `/trips/${trip.code}`;
  const add = async (f: { uid: string; name: string }) => {
    setBusy(f.uid);
    try {
      await addTripFriend(trip.code, uid, f);
      toast.success(`${f.name} is on the trip`);
    } catch (e) {
      const refused = (e as { code?: string }).code === "permission-denied";
      toast.error(
        refused
          ? `Couldn’t add ${f.name}. They need to have you as a friend too, or send them the link.`
          : authErrorMessage(e),
      );
    } finally {
      setBusy(null);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${PUBLIC_URL}${path}`);
      toast.success("Link copied");
    } catch {
      toast.error(`Couldn’t copy. The trip code is ${trip.code}`);
    }
  };

  return (
    <div className="space-y-3">
      {friends.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No friends in the app yet.{" "}
          <Link to="/friends" className="font-medium text-primary">
            Add them on People
          </Link>
          , or send the link.
        </p>
      ) : (
        <ul className="space-y-2">
          {friends.map((f) => (
            <li
              key={f.uid}
              className="flex flex-wrap items-center gap-3 rounded-[22px] bg-secondary p-3"
            >
              <Avatar name={f.name} uid={f.uid} size={40} />
              <span className="max-w-full flex-1 break-words font-medium">
                {profile?.nicknames?.[f.uid] || f.name}
              </span>
              {trip.memberIds.includes(f.uid) ? (
                <span className="ml-auto flex items-center gap-1 px-2 text-sm text-muted-foreground">
                  <Check className="h-4 w-4" /> On the trip
                </span>
              ) : (
                <Button
                  size="sm"
                  className="!h-12"
                  loading={busy === f.uid}
                  disabled={busy !== null}
                  onClick={() => void add(f)}
                >
                  Add
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="pt-1 text-center text-xs text-muted-foreground">
        Not on SplitClub yet? Send the link, or tell them code {trip.code}.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => void copy()}>
          Copy link
        </Button>
        <Button
          variant="secondary"
          onClick={() => void inviteFriends(`Join "${trip.name}" on SplitClub:`, path)}
        >
          <Share2 className="h-4 w-4" /> Share
        </Button>
      </div>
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
          {broken.includes(b) ? "who paid doesn’t add up" : "not everything is picked"}
        </Link>
      ))}
    </div>
  );
}

function ExpenseRow({
  bill,
  view,
  uid,
  queued,
  edit,
}: {
  bill: Bill;
  view: TripView;
  uid: string;
  queued: boolean;
  /** Mine to change: tapping opens that instead of the bill. */
  edit?: (() => void) | undefined;
}) {
  const b = breakdown(bill);
  const sharers = isTypedExpense(bill)
    ? bill.memberIds.filter((id) => claimOf(bill, bill.items[0]!, id)).length
    : bill.memberIds.length;
  const payers = Object.keys(bill.payments ?? { [payerOf(bill)]: 1 });
  const who = payers.map((id) => (id === uid ? "You" : tripName(view, id))).join(" + ");
  const mine = bill.memberIds.includes(uid) ? myShare(bill, uid) : 0;
  // Dashed means not sent yet.
  const look = cn(
    "press flex w-full items-center gap-3 rounded-[22px] px-4 py-3 text-left",
    queued ? "border-2 border-dashed border-muted-foreground" : "bg-card",
  );
  const inner = (
    <>
      <span className="max-w-full flex-1">
        <span className="block break-words font-semibold">{bill.restaurant}</span>
        <span className="block text-xs text-muted-foreground">
          {queued ? "Queued · " : ""}
          {who} paid ·{" "}
          {sharers === 0
            ? "nobody picked yet"
            : `${sharers} ${sharers === 1 ? "person" : "people"}`}
        </span>
      </span>
      <span className="ml-auto text-right">
        <span className="num block font-semibold">{inr(b.grandTotal)}</span>
        <span className="num block text-xs text-muted-foreground">yours {inr(mine)}</span>
      </span>
    </>
  );
  return edit ? (
    <button type="button" onClick={edit} className={look}>
      {inner}
    </button>
  ) : (
    <Link to="/bill/$code" params={{ code: bill.code }} className={look}>
      {inner}
    </Link>
  );
}

type ExpenseDraft = { note: string; amount: string; skip: string[] };

/** What an amount box keeps: up to seven digits of rupees, and paise. */
const typedRupees = (s: string) => s.replace(/[^0-9.]/g, "").match(/^\d{0,7}(\.\d{0,2})?/)![0];

/** What it was, how much, who shares it. Whoever adds it paid it. Also edits one I added. */
function AddExpense({
  view,
  uid,
  draftKey,
  editing,
  done,
}: {
  view: TripView;
  uid: string;
  draftKey: string;
  editing?: Bill;
  done: () => void;
}) {
  const { profile } = useAuth();
  const saved = useSavedDraft<ExpenseDraft>(draftKey);
  const item = editing?.items[0];
  const ticked = editing ? editing.memberIds.filter((id) => claimOf(editing, item!, id)) : [];
  const ids = [...new Set([uid, ...view.trip.memberIds, ...ticked])];
  const [note, setNote] = useState(editing?.restaurant ?? saved?.note ?? "");
  const [amount, setAmount] = useState(item ? String(item.price) : (saved?.amount ?? ""));
  const [discount, setDiscount] = useState(editing?.discount ? String(editing.discount) : "");
  // Remembered as who is left out, so someone who joins meanwhile is in. An edit starts from who
  // is ticked now: anyone who unticked themselves, or joined since, stays out.
  const [skip, setSkip] = useState<string[]>(() =>
    editing ? ids.filter((id) => !ticked.includes(id)) : (saved?.skip ?? []),
  );
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  useDraft<ExpenseDraft>(draftKey, !editing && (note || amount) ? { note, amount, skip } : null);

  const sharing = ids.filter((id) => !skip.includes(id));
  const rupees = Number(amount);
  const off = Number(discount);
  const splits = r2(rupees - off);
  const ok = note.trim() && rupees > 0 && splits > 0 && sharing.length > 0;
  const onlyMe = sharing.length === 1 && sharing[0] === uid;

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true);
    try {
      if (editing) {
        const name = note.trim().slice(0, 80);
        await queued(
          updateTripExpense(editing, {
            note: name,
            amount: rupees,
            discount: off,
            sharers: sharing.map((id) => ({ uid: id, name: tripName(view, id).slice(0, 40) })),
          }),
          (err) => toast.error(`Changes to ${name} weren’t saved. ${authErrorMessage(err)}`),
        );
        patchQueued(uid, editing.code, { note: name, amount: rupees, sharers: sharing });
        toast.success(navigator.onLine ? "Saved" : "Saved here. It sends when signal is back.");
        done();
        return;
      }
      const { sent } = await createTripExpense(uid, {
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
      const name = note.trim().slice(0, 80);
      sent.catch((err: unknown) => toast.error(`${name} didn’t send. ${authErrorMessage(err)}`));
      toast.success(navigator.onLine ? "Added" : "Saved here. It sends when signal is back.");
      done();
    } catch (err) {
      toast.error(authErrorMessage(err));
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      // Dropped first: a removed expense mustn’t be reported as one that didn’t send.
      dropQueued(uid, editing!.code);
      await queued(deleteBill(editing!.code), (err) =>
        toast.error(`${editing!.restaurant} wasn’t removed. ${authErrorMessage(err)}`),
      );
      toast.success(navigator.onLine ? "Removed" : "Removed here. It sends when signal is back.");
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
        inputMode="decimal"
        placeholder="0"
        value={amount}
        onChange={(e) => setAmount(typedRupees(e.target.value))}
      />
      {editing && (
        <>
          <label className="label" htmlFor="exp-off">
            Discount in rupees
          </label>
          <input
            id="exp-off"
            className="field num"
            inputMode="decimal"
            placeholder="0"
            value={discount}
            onChange={(e) => setDiscount(typedRupees(e.target.value))}
          />
          {off > 0 && (
            <p className="num text-sm text-muted-foreground">
              {splits > 0
                ? `Splits ${inr(splits)}`
                : "The discount has to be less than the amount."}
            </p>
          )}
        </>
      )}
      <div className="flex items-center justify-between pt-1">
        <p className="label !mb-0">Who shares it?</p>
        <button
          type="button"
          onClick={() => setSkip([])}
          className="h-12 px-2 text-sm font-medium text-primary"
        >
          Everyone
        </button>
      </div>
      <div
        className="grid gap-y-3"
        style={{
          gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${3.4 * textZoom()}em), 1fr))`,
        }}
      >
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
                  <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--c-lav)] text-ink">
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </span>
                )}
              </span>
              <span className="line-clamp-2 w-full break-words text-center text-xs">
                {name.split(" ")[0]}
              </span>
            </button>
          );
        })}
      </div>
      {splits > 0 && sharing.length > 0 && (
        <div className="pop pop-lav p-3 text-center">
          <p className="text-xs">
            {sharing.length} {sharing.length === 1 ? "person" : "people"}
          </p>
          <p className="num text-2xl font-bold">
            {splits % sharing.length ? "about " : ""}
            {inr(Math.round(splits / sharing.length))} each
          </p>
        </div>
      )}
      <Button type="submit" block loading={busy} disabled={!ok}>
        {editing ? (onlyMe ? "Save" : "Save and tell them") : onlyMe ? "Add" : "Add and tell them"}
      </Button>
      {editing &&
        (removing ? (
          <div className="space-y-2 rounded-[22px] bg-secondary p-3 text-sm">
            <p>Remove {editing.restaurant} for everyone? It can’t be brought back yet.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setRemoving(false)}>
                Keep it
              </Button>
              <Button variant="danger" disabled={busy} onClick={() => void remove()}>
                Remove
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex justify-between">
            <Button variant="danger" size="sm" className="!h-12" onClick={() => setRemoving(true)}>
              Remove expense
            </Button>
            <Link
              to="/bill/$code"
              params={{ code: editing.code }}
              className={cn(buttonClass("ghost", "sm"), "!h-12")}
            >
              Open as bill
            </Link>
          </div>
        ))}
    </form>
  );
}

// The last "Got it" on each trip, so it can be taken back after the sheet is closed.
// shortcut: forgotten when the app closes; store it on the trip if people need it later.
const lastGot = new Map<string, Received>();

/** The fewest payments that clear the whole trip. */
function Settle({ view, uid }: { view: TripView; uid: string }) {
  const { profile } = useAuth();
  const { bills, trips } = useData();
  const [busy, setBusy] = useState(false);
  const { trip } = view;
  const { transfers, unpicked, broken, odd } = tripSettle(view);
  const friends = friendBalances(bills, uid, profile?.nicknames, profile?.friends, trips);
  const name = (id: string) => (id === uid ? "You" : tripName(view, id));
  const run = async (job: Promise<void>, then?: () => void) => {
    setBusy(true);
    try {
      await job;
      then?.();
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

  // Offered only while the record is still exactly as that tap left it.
  const last = lastGot.get(trip.code);
  const undoable =
    last && last.to === uid && trip.members[uid]?.got?.[last.from] === last.before + last.amount
      ? last
      : null;
  // Mine first.
  const sorted = [...transfers].sort(
    (a, b) => Number(b.from === uid || b.to === uid) - Number(a.from === uid || a.to === uid),
  );
  return (
    <div className="space-y-3">
      <Unfinished unpicked={unpicked} broken={broken} />
      {odd.map((r) => (
        <p
          key={`${r.to}-${r.amount}-${r.counted}`}
          className="pop pop-pink !rounded-[22px] p-3 text-sm"
        >
          {tripName(view, r.to)} marked {inr(r.amount)} as received
          {r.counted
            ? ", more than they’ve put in for others. Check it with them."
            : " but hasn’t paid for anyone on this trip, so it isn’t counted."}
        </p>
      ))}
      {undoable && (
        <div className="flex items-center gap-3 rounded-[22px] bg-secondary p-3">
          <Avatar name={tripName(view, undoable.from)} uid={undoable.from} size={36} />
          <p className="num min-w-0 flex-1 text-sm font-medium">
            {tripName(view, undoable.from)} paid you {inr(undoable.amount)}
            <span className="block text-xs font-normal text-muted-foreground">Marked just now</span>
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="!h-12"
            disabled={busy}
            onClick={() => void run(undoTripReceived(trip.code, undoable))}
          >
            Undo
          </Button>
        </div>
      )}
      {transfers.length === 0 && (
        <p className="py-4 text-center text-sm text-muted-foreground">All clear.</p>
      )}
      {sorted.map((t) => {
        const got = trip.members[t.to]?.got?.[t.from] ?? 0;
        const to = trip.members[t.to]?.upi ?? "";
        const friend = friends.find((f) => f.key === t.from);
        return (
          <div key={`${t.from}-${t.to}`} className="space-y-2 rounded-[22px] bg-secondary p-3">
            <div className="flex flex-wrap items-center gap-3">
              <Avatar
                name={tripName(view, t.from === uid ? t.to : t.from)}
                uid={t.from === uid ? t.to : t.from}
                size={40}
              />
              <p className="max-w-full flex-1 break-words font-semibold">
                {name(t.from)} {t.from === uid ? "pay" : "pays"} {t.to === uid ? "you" : name(t.to)}
              </p>
              <span className="num ml-auto font-bold">{inr(t.amount)}</span>
            </div>
            {/* Someone added by hand on one bill can’t confirm anything here. */}
            {t.from === uid && !trip.members[t.to] && (
              <p className="text-sm text-muted-foreground">
                {name(t.to)} was added by hand, so the app can’t record this one. Pay them directly.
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
                      {name(t.to)} hasn’t added a UPI ID. Ask them, or pay in cash.
                    </p>
                  )}
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={(e) => {
                      const from = e.currentTarget.getBoundingClientRect();
                      void run(setTripSent(trip.code, uid, t.to, got + t.amount), () =>
                        paidFlow(from, `${inr(t.amount)} paid`, `${name(t.to)} will check it.`),
                      );
                    }}
                  >
                    I’ve paid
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
                    onClick={(e) => {
                      const from = e.currentTarget.getBoundingClientRect();
                      const amount = t.said || t.amount;
                      void run(
                        confirmTripReceived(trip.code, t.from, uid, amount, got).then(() => {
                          lastGot.set(trip.code, { from: t.from, to: uid, before: got, amount });
                        }),
                        () => paidFlow(from, `${inr(amount)} received`, `From ${name(t.from)}`),
                      );
                    }}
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
      {transfers.length > 0 && (
        <a
          href={`https://wa.me/?text=${encodeURIComponent(summary)}`}
          target="_blank"
          rel="noreferrer"
          className={buttonClass("secondary", "md", true)}
        >
          Share summary on WhatsApp
        </a>
      )}
    </div>
  );
}
