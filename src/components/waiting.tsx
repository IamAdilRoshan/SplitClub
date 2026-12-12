import { Link, useNavigate } from "@tanstack/react-router";
import { CloudOff, TriangleAlert, X } from "lucide-react";
import { Button, SectionTitle } from "@/components/kit";
import { useData } from "@/context/DataContext";
import { useOutbox } from "@/hooks/use-outbox";
import { saveDraft } from "@/lib/draft";
import { dropQueued, expenseDraftKey, type Queued } from "@/lib/outbox";
import { inr } from "@/lib/split";

/**
 * Expenses not on the server yet. Hidden when there are none. Inside a trip (`trip`) only the ones
 * that didn’t send are listed, since waiting ones already show in the expense list.
 */
export function Waiting({
  uid,
  trip,
  onAgain,
}: {
  uid: string;
  trip?: string;
  /** Already on the trip: open the form instead of going there. */
  onAgain?: () => void;
}) {
  const { trips } = useData();
  const { waiting, failed } = useOutbox(uid);
  const navigate = useNavigate();
  const list = trip ? failed.filter((q) => q.trip === trip) : [...failed, ...waiting];
  if (list.length === 0) return null;

  const again = (q: Queued) => {
    const members = trips.find((v) => v.trip.code === q.trip)?.trip.memberIds ?? [];
    saveDraft(expenseDraftKey(uid, q.trip), {
      note: q.note,
      amount: String(q.amount),
      skip: members.filter((id) => !q.sharers.includes(id)),
    });
    dropQueued(uid, q.code);
    if (onAgain) onAgain();
    else void navigate({ to: "/trips/$code", params: { code: q.trip } });
  };

  return (
    <section>
      <SectionTitle>
        {trip ? "Didn’t send" : "Waiting"} · {list.length}
      </SectionTitle>
      <ul className="divide-y divide-border rounded-[22px] bg-card px-3">
        {list.map((q) => {
          const where = trips.find((v) => v.trip.code === q.trip)?.trip.name;
          const Icon = q.failed ? TriangleAlert : CloudOff;
          const text = (
            <span className="min-w-0 flex-1">
              <span className="num line-clamp-2 break-words font-semibold">
                {inr(q.amount)} · {q.note}
              </span>
              <span className="block text-xs text-muted-foreground">
                {q.failed ? "Didn’t send. Nobody was charged." : "Sends when signal is back"}
                {!trip && where ? ` · ${where}` : ""}
              </span>
            </span>
          );
          const icon = (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary">
              <Icon className="h-5 w-5" />
            </span>
          );
          return (
            <li key={q.code}>
              {q.failed ? (
                <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 py-3">
                  <span className="flex w-full items-center gap-3">
                    {icon}
                    {text}
                  </span>
                  <Button size="sm" className="!h-12 shrink-0" onClick={() => again(q)}>
                    Add again
                  </Button>
                  <button
                    type="button"
                    aria-label={`Dismiss ${q.note}`}
                    onClick={() => dropQueued(uid, q.code)}
                    className="press flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <Link
                  to="/trips/$code"
                  params={{ code: q.trip }}
                  className="press flex items-center gap-3 py-3"
                >
                  {icon}
                  {text}
                  <span className="shrink-0 rounded-full border border-input px-3 py-1.5 text-xs font-semibold">
                    Queued
                  </span>
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
