import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ReceiptText, ScanLine } from "lucide-react";
import { MemberShell } from "@/components/app-shell";
import { BillList } from "@/components/bill-row";
import { ExpenseSheet } from "@/components/expense-sheet";
import { Avatar, EmptyState, SectionTitle } from "@/components/kit";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import {
  daysLeftInMonth,
  friendBalances,
  recentActivity,
  spendBetween,
  startOfMonth,
  totals,
} from "@/lib/insights";
import { inFolder } from "@/lib/folders";
import { DEFAULT_BUDGET } from "@/lib/profile";
import { canScan } from "@/lib/scan";
import { inr } from "@/lib/split";
import { cn } from "@/lib/utils";

/** "just now", "5 min ago", "3 h ago", "2 d ago", then a date. */
function ago(at: number) {
  const m = Math.round((Date.now() - at) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 24 * 60) return `${Math.round(m / 60)} h ago`;
  if (m < 7 * 24 * 60) return `${Math.round(m / 1440)} d ago`;
  return new Date(at).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export const Route = createFileRoute("/")({
  component: () => (
    <MemberShell>
      <Home />
    </MemberShell>
  ),
});

function Home() {
  const { user, profile } = useAuth();
  const { bills, expenses, ready } = useData();
  const [expenseOpen, setExpenseOpen] = useState(false);
  if (!user) return null;

  const name = profile?.displayName || "there";
  const budget = profile?.monthlyBudget || DEFAULT_BUDGET;
  const spent = spendBetween(bills, expenses, user.uid, startOfMonth(), Infinity);
  const pct = Math.min(100, Math.round((spent / budget) * 100));
  const over = spent > budget;
  const friends = friendBalances(bills, user.uid, profile?.nicknames);
  const { owedToMe, iOwe } = totals(friends);
  const owesMe = friends.filter((f) => Math.round(f.net) > 0);
  const open = bills.filter((b) => inFolder(b, "open")).slice(0, 4);
  const activity = recentActivity(bills, expenses, user.uid);

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between pt-3">
        <div>
          <p className="text-sm text-muted-foreground">
            {new Date().toLocaleDateString("en-IN", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </p>
          <h1 className="mt-0.5 text-[22px] font-semibold">Hi, {name.split(" ")[0]}</h1>
        </div>
        <div className="flex items-center gap-2">
          {canScan() && (
            <Link
              to="/pay"
              aria-label="Scan & pay"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-primary"
            >
              <ScanLine className="h-5 w-5" strokeWidth={1.75} />
            </Link>
          )}
          <Link to="/profile" aria-label="Profile">
            <Avatar name={name} src={profile?.avatar} size={40} />
          </Link>
        </div>
      </header>

      <section className="hero p-5">
        <div className="flex items-baseline justify-between">
          <p className="text-sm text-muted-foreground">Spent this month</p>
          <p className="text-sm text-muted-foreground">
            {daysLeftInMonth() === 1 ? "Last day" : `${daysLeftInMonth()} days left`}
          </p>
        </div>
        <div
          className="relative mx-auto mt-3 w-full max-w-[240px]"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={budget}
          aria-valuenow={Math.round(spent)}
          aria-label="Monthly budget used"
        >
          <svg viewBox="0 0 200 108" className="w-full" aria-hidden>
            <path
              d="M12 100 A88 88 0 0 1 188 100"
              fill="none"
              strokeWidth="10"
              strokeLinecap="round"
              className="stroke-input"
            />
            <path
              d="M12 100 A88 88 0 0 1 188 100"
              fill="none"
              strokeWidth="10"
              strokeLinecap="round"
              pathLength={100}
              // Amber from 80% so the warning comes before the limit, not after.
              className={cn("arc-fill", pct >= 80 ? "stroke-destructive" : "stroke-primary")}
              style={{ "--to": pct } as React.CSSProperties}
            />
          </svg>
          <div className="absolute inset-x-0 bottom-0 text-center">
            <p className="num text-[32px] font-semibold leading-tight">{inr(spent)}</p>
            <p className="num text-sm text-muted-foreground">of {inr(budget)}</p>
          </div>
        </div>
        <div className="mt-4 flex justify-between text-sm">
          <span className={over ? "text-destructive" : "text-muted-foreground"}>
            {over ? `${inr(spent - budget)} over budget` : `${inr(budget - spent)} left`}
          </span>
          <button
            type="button"
            onClick={() => setExpenseOpen(true)}
            className="font-medium text-primary"
          >
            + Add expense
          </button>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <Link to="/friends" className="card press p-4 hover:border-input">
          <p className="text-sm text-muted-foreground">You'll get back</p>
          <p
            className={cn(
              "num mt-1 text-xl font-semibold",
              Math.round(owedToMe) > 0 ? "text-primary" : "text-muted-foreground",
            )}
          >
            {inr(owedToMe)}
          </p>
        </Link>
        <Link to="/friends" className="card press p-4 hover:border-input">
          <p className="text-sm text-muted-foreground">You owe</p>
          <p
            className={cn(
              "num mt-1 text-xl font-semibold",
              Math.round(iOwe) > 0 ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {inr(iOwe)}
          </p>
        </Link>
      </section>

      {owesMe.length > 0 && (
        <section>
          <SectionTitle>Settle up</SectionTitle>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4">
            {owesMe.map((f) => (
              <Link
                key={f.key}
                to="/friends"
                className="card press flex w-[88px] shrink-0 flex-col items-center px-2 py-3 text-center hover:border-input"
              >
                <Avatar name={f.name} size={40} />
                <span className="mt-2 w-full truncate text-sm">
                  {f.name === f.realName ? f.name.split(" ")[0] : f.name}
                </span>
                <span className="num text-sm font-medium text-primary">{inr(f.net)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionTitle
          action={
            bills.length > 0 && (
              <Link to="/bills" className="text-sm font-medium text-primary">
                See all
              </Link>
            )
          }
        >
          Open bills
        </SectionTitle>
        {!ready ? (
          <div className="card h-24 animate-pulse" />
        ) : open.length > 0 ? (
          <BillList bills={open} uid={user.uid} />
        ) : (
          <EmptyState
            icon={<ReceiptText className="h-5 w-5" />}
            title="No open bills"
            body="Paying for the table? Add the bill and share the room code so everyone can pick what they ate."
          />
        )}
      </section>

      {activity.length > 0 && (
        <section>
          <SectionTitle>Recent activity</SectionTitle>
          <ul className="divide-y divide-border border-y border-border">
            {activity.map((a) => {
              const row = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{a.title}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {a.detail} · {ago(a.at)}
                    </span>
                  </span>
                  {Math.round(a.amount) !== 0 && (
                    <span
                      className={cn(
                        "num shrink-0 text-sm",
                        a.amount > 0 ? "text-primary" : "text-muted-foreground",
                      )}
                    >
                      {a.amount > 0 ? "+" : "−"}
                      {inr(Math.abs(a.amount))}
                    </span>
                  )}
                </>
              );
              return (
                <li key={a.id}>
                  {a.code ? (
                    <Link
                      to="/bill/$code"
                      params={{ code: a.code }}
                      className="-mx-2 flex items-center gap-3 rounded-[14px] px-2 py-3 active:bg-secondary"
                    >
                      {row}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3 py-3">{row}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <ExpenseSheet open={expenseOpen} onClose={() => setExpenseOpen(false)} />
    </div>
  );
}
