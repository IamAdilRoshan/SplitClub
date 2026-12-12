import { Link } from "@tanstack/react-router";
import { Luggage } from "lucide-react";
import { tripSettle } from "@/lib/insights";
import { inr } from "@/lib/split";
import type { TripView } from "@/lib/types";
import { cn } from "@/lib/utils";

/** A trip in a list: its name, size, and where I stand in it. */
export function TripRow({ view, uid, dot }: { view: TripView; uid: string; dot?: boolean }) {
  const net = tripSettle(view).net[uid] ?? 0;
  const people = view.trip.memberIds.length;
  const count = view.bills.length;
  return (
    <Link
      to="/trips/$code"
      params={{ code: view.trip.code }}
      className="press flex flex-wrap items-center gap-3 rounded-[22px] bg-card p-3"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary">
        <Luggage className="h-5 w-5" />
      </span>
      <span className="max-w-full flex-1">
        <span className="flex items-center gap-2">
          <span className="break-words font-semibold">{view.trip.name}</span>
          {dot && (
            <span
              role="img"
              aria-label="something new"
              className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--c-pink)]"
            />
          )}
        </span>
        <span className="block text-xs text-muted-foreground">
          {people} {people === 1 ? "person" : "people"} · {count}{" "}
          {count === 1 ? "expense" : "expenses"}
        </span>
      </span>
      {net !== 0 ? (
        <span
          className={cn(
            "num ml-auto shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold text-ink",
            net < 0 ? "bg-[var(--c-orange)]" : "bg-[var(--c-lime)]",
          )}
        >
          {net < 0 ? `Owe ${inr(-net)}` : `+${inr(net)}`}
        </span>
      ) : (
        <span className="ml-auto shrink-0 text-sm text-muted-foreground">All clear</span>
      )}
    </Link>
  );
}
