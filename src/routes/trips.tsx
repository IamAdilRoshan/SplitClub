import { useCallback, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Hash, Plus } from "lucide-react";
import { toast } from "sonner";
import { MemberShell } from "@/components/app-shell";
import { Button, buttonClass, EmptyState, PageHeader, SectionTitle, Sheet } from "@/components/kit";
import { Notifications } from "@/components/reminders";
import { TripRow } from "@/components/trip-row";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { tripNews, tripSettle } from "@/lib/insights";
import { createTrip } from "@/lib/trips";
import type { TripView } from "@/lib/types";

export const Route = createFileRoute("/trips")({
  head: () => ({ meta: [{ title: "Trips — SplitClub" }] }),
  component: () => (
    <MemberShell>
      <Trips />
    </MemberShell>
  ),
});

function Trips() {
  const { user } = useAuth();
  const { trips, seen, ready, problem } = useData();
  const [making, setMaking] = useState(false);
  const close = useCallback(() => setMaking(false), []);
  if (!user) return null;

  const fresh = new Set(
    tripNews(trips, user.uid)
      .filter((n) => n.open || n.at > seen)
      .map((n) => n.trip),
  );
  const settled = (v: TripView) => v.bills.length > 0 && tripSettle(v).transfers.length === 0;
  const groups = [
    ["Going on", trips.filter((v) => !settled(v))],
    ["Settled", trips.filter(settled)],
  ] as const;

  return (
    <div className="space-y-5">
      <PageHeader title="Trips" action={<Notifications />} />
      <div className="!mt-0 grid grid-cols-2 gap-2.5">
        <Button block className="!h-14" onClick={() => setMaking(true)}>
          <Plus className="h-5 w-5" /> New trip
        </Button>
        <Link to="/join" className={`${buttonClass("secondary", "md", true)} !h-14`}>
          <Hash className="h-5 w-5" /> Join
        </Link>
      </div>
      {ready && !problem && trips.length === 0 && (
        <EmptyState
          icon="planning"
          title="No trips yet"
          body="One room for a whole trip: bills, Uber, metro and who owes whom."
        />
      )}
      {groups.map(
        ([title, list]) =>
          list.length > 0 && (
            <section key={title}>
              <SectionTitle>{title}</SectionTitle>
              <div className="space-y-2">
                {list.map((v) => (
                  <TripRow key={v.trip.code} view={v} uid={user.uid} dot={fresh.has(v.trip.code)} />
                ))}
              </div>
            </section>
          ),
      )}
      <Sheet open={making} onClose={close} title="New trip">
        <NewTrip />
      </Sheet>
    </div>
  );
}

function NewTrip() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const make = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !name.trim()) return;
    setBusy(true);
    try {
      const code = await createTrip(user.uid, name, {
        name: profile.displayName,
        upi: profile.upi,
      });
      void navigate({ to: "/trips/$code", params: { code } });
    } catch (err) {
      toast.error(authErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={make} className="space-y-3">
      <label className="label" htmlFor="trip-name">
        What's the trip?
      </label>
      <input
        id="trip-name"
        autoFocus
        autoComplete="off"
        className="field"
        maxLength={40}
        placeholder="Name it"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Button type="submit" block loading={busy} disabled={!name.trim()}>
        Make the room
      </Button>
    </form>
  );
}
