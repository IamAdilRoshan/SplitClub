import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ReceiptText } from "lucide-react";
import { MemberShell } from "@/components/app-shell";
import { BillList } from "@/components/bill-row";
import { Avatar, buttonClass, EmptyState, PageHeader, SectionTitle } from "@/components/kit";
import { MoneyTiles } from "@/components/money-tiles";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { inFolder, type Folder } from "@/lib/folders";
import { friendBalances, totals, looseBills } from "@/lib/insights";
import { breakdown, inr } from "@/lib/split";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/bills")({
  head: () => ({ meta: [{ title: "Bills — SplitClub" }] }),
  component: () => (
    <MemberShell>
      <Bills />
    </MemberShell>
  ),
});

/** Two folders, one number each, then the latest bills so one tap opens them. */
function Bills() {
  const { user, profile } = useAuth();
  const { bills: all, ready, trips, problem } = useData();
  if (!user) return null;

  // A trip's bills are settled in the trip, so they live there.
  const bills = looseBills(all, trips);
  const open = bills.filter((b) => inFolder(b, "open"));
  const settled = bills.filter((b) => inFolder(b, "settled"));
  const { owedToMe, iOwe } = totals(friendBalances(all, user.uid, profile?.nicknames, {}, trips));
  // Faces of people money is still moving with, on the Open folder.
  const pending = friendBalances(open, user.uid, profile?.nicknames, profile?.friends).filter(
    (f) => Math.round(f.net) !== 0,
  );
  const settledTotal = settled.reduce((s, b) => s + breakdown(b).grandTotal, 0);
  const since = settled.length
    ? new Date(Math.min(...settled.map((b) => b.createdAt))).toLocaleDateString("en-IN", {
        month: "short",
        year: "numeric",
      })
    : null;

  return (
    <div>
      <PageHeader title="Bills" />
      {!ready ? (
        <div className="grid grid-cols-2 gap-3">
          <div className="card h-32 animate-pulse" />
          <div className="card h-32 animate-pulse" />
        </div>
      ) : bills.length === 0 && problem ? null : bills.length === 0 ? (
        <EmptyState
          icon="planning"
          title="No bills yet"
          body="Your bills show up here."
          action={
            <Link to="/create" className={buttonClass("primary")}>
              Add a bill
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          <MoneyTiles owedToMe={owedToMe} iOwe={iOwe} />
          <div className="grid grid-cols-2 gap-3">
            <FolderCard folder="open" label="Open" count={open.length} accent>
              {pending.length > 0 ? (
                <div className="flex items-center">
                  {pending.slice(0, 3).map((f, i) => (
                    <span
                      key={f.key}
                      className={cn("rounded-full ring-2 ring-[var(--folder)]", i > 0 && "-ml-1")}
                    >
                      <Avatar name={f.name} uid={f.key} size={26} />
                    </span>
                  ))}
                  {pending.length > 3 && (
                    <span className="num ml-1.5 text-xs text-muted-foreground">
                      +{pending.length - 3}
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-xs text-muted-foreground">All paid</span>
              )}
            </FolderCard>
            <FolderCard folder="settled" label="Done" count={settled.length}>
              <p className="num text-sm font-medium">{inr(settledTotal)}</p>
              <p className="text-xs text-muted-foreground">split{since ? ` since ${since}` : ""}</p>
            </FolderCard>
          </div>
          <section>
            <SectionTitle>Latest</SectionTitle>
            <BillList bills={bills.slice(0, 4)} uid={user.uid} />
          </section>
        </div>
      )}
    </div>
  );
}

/** A folder: tabbed back panel, a sheet of paper peeking out, and the front pocket. */
function FolderCard({
  folder,
  label,
  count,
  accent,
  children,
}: {
  folder: Folder;
  label: string;
  count: number;
  accent?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      to="/bills/$folder"
      params={{ folder }}
      aria-label={`${label}: ${count} ${count === 1 ? "bill" : "bills"}`}
      className="press group relative flex flex-col pt-8"
      style={
        {
          "--folder": accent ? "#c6a6ff" : "#8fa3ff",
          "--folder-back": accent ? "#9a74e6" : "#6377d6",
        } as React.CSSProperties
      }
    >
      <span className="absolute left-0 top-0 h-5 w-[44%] rounded-t-[10px] bg-[var(--folder-back)]" />
      <span className="absolute inset-x-0 bottom-0 top-3 rounded-[16px] rounded-tl-none bg-[var(--folder-back)]" />
      {count > 0 && (
        <span className="absolute inset-x-3 top-5 h-6 rounded-t-[6px] bg-white transition-transform group-active:-translate-y-1" />
      )}
      <div className="pop relative flex min-h-24 flex-1 flex-col justify-between gap-2 !rounded-[16px] !bg-[var(--folder)] p-3 shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_-6px_12px_-8px_var(--shadow)]">
        <p className="flex items-baseline gap-1.5">
          <span className="num text-[26px] font-semibold leading-none">{count}</span>
          <span className="text-sm text-muted-foreground">{label}</span>
        </p>
        <div>{children}</div>
      </div>
    </Link>
  );
}
