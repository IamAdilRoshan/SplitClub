import { Link } from "@tanstack/react-router";
import { Bell, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { dismissReminder } from "@/lib/friends";
import { friendBalances } from "@/lib/insights";
import { inr } from "@/lib/split";

/** "Aslam reminds you" cards at the top of Home. */
export function Reminders() {
  const { reminders, bills, ready } = useData();
  const { user } = useAuth();
  if (!user || !ready) return null;
  // Once I've paid them there is nothing to remind me of; show what is owed now.
  const owed = new Map(friendBalances(bills, user.uid).map((f) => [f.key, -Math.round(f.net)]));
  const live = reminders.filter((r) => (owed.get(r.from) ?? 0) > 0);
  return live.map((r) => (
    <div key={r.from} className="pop pop-pink flex items-center gap-3 p-3">
      <Bell className="h-5 w-5 shrink-0" />
      <Link to="/friends/$key" params={{ key: r.from }} className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{r.fromName} sent a reminder</span>
        <span className="num block text-sm">{inr(owed.get(r.from)!)} to pay · tap to see</span>
      </Link>
      <button
        type="button"
        aria-label="Dismiss reminder"
        onClick={() => void dismissReminder(r).catch(() => {})}
        className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
      >
        <X className="h-5 w-5" />
      </button>
    </div>
  ));
}
