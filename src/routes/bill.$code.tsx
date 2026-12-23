import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEdgeSwipeBack } from "@/hooks/use-edge-swipe";
import { ChevronLeft, SearchX } from "lucide-react";
import { toast } from "sonner";
import receiptArt from "@/assets/3d/receipt.webp";
import { Brand } from "@/components/app-shell";
import { BillRoom } from "@/components/bill-room";
import { Button, buttonClass, Spinner } from "@/components/kit";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { joinBill, watchBill } from "@/lib/bills";
import { useData } from "@/context/DataContext";
import { joinTrip, tripExists } from "@/lib/trips";
import { breakdown, inr } from "@/lib/split";
import type { Bill } from "@/lib/types";

export const Route = createFileRoute("/bill/$code")({
  head: () => ({
    meta: [
      { title: "Your share — SplitClub" },
      {
        name: "description",
        content: "Choose what you had and pay your share on UPI.",
      },
      { property: "og:title", content: "Join the bill on SplitClub" },
      {
        property: "og:description",
        content: "Pay only for what you had.",
      },
    ],
  }),
  component: BillPage,
});

function BillPage() {
  const code = Route.useParams().code.trim().toUpperCase();
  const { user, profile, isMember, loading, configured, ensureUser } = useAuth();
  const { trips } = useData();
  const navigate = useNavigate();
  const [bill, setBill] = useState<Bill | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  // Guests get a silent anonymous account so they can claim items.
  useEffect(() => {
    if (!configured || loading || user) return;
    ensureUser().catch((e: unknown) => setError(authErrorMessage(e)));
  }, [configured, loading, user, ensureUser]);

  useEffect(() => {
    if (!user) return;
    setBill(undefined);
    return watchBill(
      code,
      (b) => {
        setError(null);
        setBill(b);
      },
      (e) => setError(authErrorMessage(e)),
    );
  }, [user, code]);

  // One code box takes both: a code that isn’t a bill may be a trip.
  useEffect(() => {
    if (bill !== null) return;
    void tripExists(code).then(
      (yes) => {
        if (yes) void navigate({ to: "/trips/$code", params: { code }, replace: true });
      },
      () => {},
    );
  }, [bill, code, navigate]);

  // Taking part in a trip’s bill puts you on the trip, so everyone adds up the same way.
  const joinable =
    user && isMember && profile?.displayName && bill?.trip && bill.memberIds.includes(user.uid)
      ? bill.trip
      : null;
  const onTrip = trips.find((v) => v.trip.code === bill?.trip)?.trip;
  useEffect(() => {
    if (!joinable || onTrip) return;
    void joinTrip(joinable, user!.uid, { name: profile!.displayName, upi: profile!.upi }).catch(
      () => {},
    );
  }, [joinable, onTrip, user, profile]);

  // Guests have nowhere to go back to.
  const swipe = useEdgeSwipeBack(isMember ? "/bills" : undefined);

  let body: React.ReactNode;
  if (!configured)
    body = (
      <Message title="SplitClub isn’t set up yet" body="The app isn’t connected to its database." />
    );
  else if (error) body = <Message title="Couldn’t open this bill" body={error} retry />;
  else if (!user || bill === undefined) body = <Spinner />;
  else if (bill === null)
    body = (
      <Message
        title={`No bill with code ${code}`}
        body="Check the code with your host. The bill may also have been deleted."
        icon
        // Guests can’t read trips, so they get a way to sign in for one.
        trip={isMember ? undefined : code}
      />
    );
  else if (!bill.memberIds.includes(user.uid)) body = <JoinPrompt bill={bill} />;
  else body = <BillRoom bill={bill} uid={user.uid} />;

  return (
    <div className="min-h-dvh overflow-x-clip" {...swipe.handlers}>
      <main
        style={swipe.style}
        className="mx-auto w-full max-w-md px-4 pb-10 pt-[max(0.5rem,env(safe-area-inset-top))]"
      >
        <nav className="flex h-12 items-center">
          {isMember ? (
            <Link
              to="/bills"
              className="-ml-2 flex min-h-12 items-center gap-1 rounded-full px-2 text-sm text-muted-foreground hover:bg-secondary"
            >
              <ChevronLeft className="h-4 w-4" /> Bills
            </Link>
          ) : (
            <Brand />
          )}
        </nav>
        {onTrip && (
          <Link
            to="/trips/$code"
            params={{ code: onTrip.code }}
            className="pop pop-blue press mb-3 block p-3 text-sm font-semibold"
          >
            Part of {onTrip.name}
            <span className="block font-normal">Settle once, in the trip.</span>
          </Link>
        )}
        {body}
      </main>
    </div>
  );
}

function JoinPrompt({ bill }: { bill: Bill }) {
  const { user, profile, isMember } = useAuth();
  const [name, setName] = useState(profile?.displayName ?? "");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const taken = (value: string) =>
    bill.memberIds.some((id) => bill.members[id]?.name.toLowerCase() === value.toLowerCase());
  // Someone with an account already has a name: join with it, no form.
  const own = isMember ? (profile?.displayName ?? "").trim().slice(0, 40) : "";
  // Looking at a trip bill mustn’t charge anyone, so those ask first.
  const auto = Boolean(
    user && own && bill.status === "open" && !bill.trip && !taken(own) && !failed,
  );
  const tried = useRef(false);

  useEffect(() => {
    if (!auto || tried.current) return;
    tried.current = true;
    joinBill(bill.code, user!.uid, own).catch((e: unknown) => {
      toast.error(authErrorMessage(e));
      setFailed(true);
    });
  }, [auto, bill.code, user, own]);
  const total = breakdown(bill).grandTotal;

  useEffect(() => {
    if (profile?.displayName) setName((n) => n || profile.displayName);
  }, [profile]);

  if (bill.status !== "open") {
    return (
      <Message
        title={`${bill.restaurant} is closed`}
        body={`New people can’t join. Ask ${bill.hostName} to allow changes.`}
      />
    );
  }

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = name.trim();
    if (!user || !value) return;
    if (taken(value)) {
      toast.error(`Someone called ${value} is already here. Add an initial?`);
      return;
    }
    setBusy(true);
    try {
      await joinBill(bill.code, user.uid, value.slice(0, 40));
    } catch (err) {
      toast.error(authErrorMessage(err));
      setBusy(false);
    }
  };

  if (auto) return <Spinner />;

  return (
    <div className="pt-8">
      <section className="pop pop-blue relative p-5">
        <img
          src={receiptArt}
          alt=""
          aria-hidden
          className="float pointer-events-none absolute -right-3 -top-9 h-28 w-28 rotate-12"
        />
        <p className="max-w-[70%] text-sm">{bill.hostName} invited you</p>
        <h1 className="mt-1 max-w-[75%] text-title font-bold leading-tight">{bill.restaurant}</h1>
        <p className="num mt-3 text-amount font-bold leading-none">{inr(total)}</p>
        <p className="mt-1 text-sm">
          {bill.items.length} {bill.items.length === 1 ? "item" : "items"} · {bill.memberIds.length}{" "}
          {bill.memberIds.length === 1 ? "person" : "people"}
        </p>
      </section>
      <form onSubmit={join} className="mt-8 space-y-3">
        <label className="label" htmlFor="guest-name">
          Your name
        </label>
        <input
          id="guest-name"
          autoFocus
          autoComplete="given-name"
          className="field"
          maxLength={40}
          placeholder="So friends know it’s you"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" block loading={busy} disabled={!name.trim()}>
          Join and choose what you had
        </Button>
      </form>
    </div>
  );
}

function Message({
  title,
  body,
  icon = false,
  retry = false,
  trip,
}: {
  title: string;
  body: string;
  icon?: boolean;
  retry?: boolean;
  trip?: string | undefined;
}) {
  return (
    <div className="flex flex-col items-center pt-16 text-center">
      {icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
          <SearchX className="h-5 w-5" />
        </div>
      )}
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="mt-1 max-w-xs text-sm text-muted-foreground">{body}</p>
      {retry && (
        <Button className="mt-6" onClick={() => window.location.reload()}>
          Try again
        </Button>
      )}
      {trip && (
        <Link
          to="/trips/$code"
          params={{ code: trip }}
          className={`${buttonClass("primary")} mt-6`}
        >
          Trip code? Sign in
        </Link>
      )}
      <Link to="/join" className={`${buttonClass("secondary")} mt-3`}>
        Try another code
      </Link>
    </div>
  );
}
