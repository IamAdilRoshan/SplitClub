import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, ReceiptText } from "lucide-react";
import { MemberShell } from "@/components/app-shell";
import { Avatar, buttonClass, EmptyState, PageHeader } from "@/components/kit";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { inFolder, type Folder } from "@/lib/folders";
import { friendBalances, totals } from "@/lib/insights";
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

/** Two folders, one number each. The detail lives one tap deeper. */
function Bills() {
  const { user, profile } = useAuth();
  const { bills, ready } = useData();
  if (!user) return null;

  const open = bills.filter((b) => inFolder(b, "open"));
  const settled = bills.filter((b) => inFolder(b, "settled"));
  const { owedToMe, iOwe } = totals(friendBalances(bills, user.uid, profile?.nicknames));
  // Faces of people money is still moving with, on the Open folder.
  const pending = friendBalances(open, user.uid, profile?.nicknames).filter((f) => Math.round(f.net) !== 0);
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
          <div className="card h-44 animate-pulse" />
          <div className="card h-44 animate-pulse" />
        </div>
      ) : bills.length === 0 ? (
        <EmptyState
          icon={<ReceiptText className="h-5 w-5" />}
          title="No bills yet"
          body="Bills you host or join show up here, with who still owes what."
          action={
            <Link to="/create" className={buttonClass("primary")}>
              Add your first bill
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          <p className="px-1 text-sm text-muted-foreground">
            <span className="num font-medium text-primary">{inr(owedToMe)}</span> to collect
            <span className="mx-2 text-border">·</span>
            <span
              className={cn("num font-medium", Math.round(iOwe) > 0 ? "text-destructive" : "")}
            >
              {inr(iOwe)}
            </span>{" "}
            to pay
          </p>
          <div className="grid grid-cols-2 gap-3">
            <FolderCard folder="open" label="Open" count={open.length} accent>
              {pending.length > 0 ? (
                <div className="flex items-center">
                  {pending.slice(0, 3).map((f, i) => (
                    <span
                      key={f.key}
                      className={cn("rounded-full ring-2 ring-[var(--folder)]", i > 0 && "-ml-2")}
                    >
                      <Avatar name={f.name} size={26} />
                    </span>
                  ))}
                  {pending.length > 3 && (
                    <span className="num ml-1.5 text-xs text-muted-foreground">
                      +{pending.length - 3}
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-xs text-muted-foreground">Everyone's paid</span>
              )}
            </FolderCard>
            <FolderCard folder="settled" label="Settled" count={settled.length}>
              <p className="num text-sm font-medium">{inr(settledTotal)}</p>
              <p className="text-xs text-muted-foreground">
                split{since ? ` since ${since}` : ""}
              </p>
            </FolderCard>
          </div>
        </div>
      )}
    </div>
  );
}

/** A folder: a tab on top-left and a body, same fill, with a big count. */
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
      className="press group block"
      style={
        {
          "--folder": accent
            ? "color-mix(in srgb, var(--primary) 12%, var(--card))"
            : "var(--card)",
        } as React.CSSProperties
      }
    >
      <div className="h-4 w-[52%] rounded-t-[12px] bg-[var(--folder)]" />
      <div className="flex min-h-40 flex-col rounded-[20px] rounded-tl-none bg-[var(--folder)] p-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.04)]">
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">{label}</span>
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-background/40 text-muted-foreground transition-colors group-hover:text-foreground">
            <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        </div>
        <p className="num mt-1 text-[40px] font-semibold leading-none">{count}</p>
        <div className="mt-auto pt-4">{children}</div>
      </div>
    </Link>
  );
}
