import { useCallback, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bell, Luggage, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { dismissReminder, requestFrom } from "@/lib/friends";
import { cn } from "@/lib/utils";
import { setClaim } from "@/lib/bills";
import { friendBalances, tripNews, type TripNews } from "@/lib/insights";
import { inr, r2 } from "@/lib/split";
import { Sheet } from "./kit";

/** The bell: payment reminders, friend requests and what happened on my trips, in one list. */
export function Notifications() {
  const { reminders, incoming, bills, ready, trips, seen, markSeen } = useData();
  const { user, profile } = useAuth();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => {
    setOpen(false);
    markSeen();
  }, [markSeen]);
  if (!user) return null;
  // Once I’ve paid them there is nothing to remind me of; show what is owed now.
  const owed = new Map(
    friendBalances(bills, user.uid, {}, {}, trips).map((f) => [f.key, -r2(f.net)]),
  );
  const live = ready ? reminders.filter((r) => (owed.get(r.from) ?? 0) > 0) : [];
  // Old news drops off after two weeks; anything still waiting on me stays.
  const news = tripNews(trips, user.uid, profile?.hiddenTrips).filter(
    (n) => n.open || n.at > Date.now() - 14 * 86_400_000,
  );
  const count = live.length + incoming.length + news.filter((n) => n.open || n.at > seen).length;
  const total = live.length + incoming.length + news.length;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={count ? `Notifications, ${count} new` : "Notifications"}
        className="press relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-card"
      >
        <Bell className="h-5 w-5" />
        {count > 0 && (
          <span className="num absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-[var(--c-pink)] px-1 text-center text-xs font-semibold leading-5 text-ink">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>
      <Sheet open={open} onClose={close} title="Notifications">
        {total === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Nothing new.</p>
        ) : (
          <ul className="space-y-2">
            {live.map((r) => (
              <li key={r.from} className="pop pop-pink flex items-center gap-3 p-3">
                <Bell className="h-5 w-5 shrink-0" />
                <Link
                  to="/friends/$key"
                  params={{ key: r.from }}
                  onClick={close}
                  className="min-w-0 flex-1"
                >
                  <span className="block break-words font-semibold">
                    {r.fromName} sent a reminder
                  </span>
                  <span className="num block text-sm">
                    {inr(owed.get(r.from)!)} to pay · tap to see
                  </span>
                </Link>
                <button
                  type="button"
                  aria-label="Dismiss reminder"
                  onClick={() => void dismissReminder(r).catch(() => {})}
                  className="press flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
                >
                  <X className="h-5 w-5" />
                </button>
              </li>
            ))}
            {news.map((n) => (
              <TripLine key={n.id} news={n} uid={user.uid} close={close} />
            ))}
            {incoming.map((r) => (
              <li key={r.from}>
                <Link
                  to="/friends"
                  onClick={close}
                  className="press flex items-center gap-3 rounded-[22px] bg-secondary p-3"
                >
                  <UserPlus className="h-5 w-5 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-semibold">
                      {r.fromName} wants to be friends
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {requestFrom(r)} · tap to answer
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </>
  );
}

/** One thing from a trip. Someone wrongly added can untick themselves right here. */
function TripLine({ news, uid, close }: { news: TripNews; uid: string; close: () => void }) {
  const [busy, setBusy] = useState(false);
  // It changes what others are owed, so it asks first.
  const [asking, setAsking] = useState(false);
  const body = (
    <>
      <Luggage className="h-5 w-5 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted-foreground">{news.tripName}</span>
        <span className="block break-words font-semibold">{news.title}</span>
        <span className="num block text-sm text-muted-foreground">{news.detail}</span>
      </span>
    </>
  );
  const look = "press flex min-w-0 flex-1 items-center gap-3 p-3 text-left";
  const leave = async () => {
    setBusy(true);
    try {
      await setClaim(news.bill!.code, uid, news.bill!.items[0]!.id, 0);
      toast.success("Taken off. Your share is gone.");
    } catch (e) {
      toast.error(authErrorMessage(e));
      setBusy(false);
    }
  };
  const choice =
    "press min-h-12 rounded-full border border-input px-4 text-sm font-semibold disabled:opacity-50";
  return (
    <li className="rounded-[22px] bg-secondary">
      <div className="flex">
        {news.bill && news.kind !== "added" ? (
          <Link to="/bill/$code" params={{ code: news.bill.code }} onClick={close} className={look}>
            {body}
          </Link>
        ) : (
          <Link to="/trips/$code" params={{ code: news.trip }} onClick={close} className={look}>
            {body}
          </Link>
        )}
      </div>
      {news.kind === "added" &&
        (asking ? (
          <div className="mb-3 ml-11 mr-3 space-y-2">
            <p className="text-sm">Remove your share of this bill?</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => void leave()} className={choice}>
                Remove my share
              </button>
              <button type="button" onClick={() => setAsking(false)} className={choice}>
                Keep it
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAsking(true)}
            className={cn(choice, "mb-3 ml-11")}
          >
            I wasn’t there
          </button>
        ))}
    </li>
  );
}
