import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus, ReceiptText, ScanLine } from "lucide-react";
import { MemberShell } from "@/components/app-shell";
import { BillList } from "@/components/bill-row";
import { ExpenseSheet } from "@/components/expense-sheet";
import { Avatar, buttonClass, EmptyState, SectionTitle } from "@/components/kit";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import {
  daysLeftInMonth,
  friendBalances,
  spendBetween,
  startOfMonth,
  totals,
} from "@/lib/insights";
import { DEFAULT_BUDGET } from "@/lib/profile";
import { inr } from "@/lib/split";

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
  const { owedToMe, iOwe } = totals(friendBalances(bills, user.uid));
  const open = bills.filter((b) => b.status !== "closed").slice(0, 4);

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
        <Link to="/profile" aria-label="Profile">
          <Avatar name={name} src={profile?.avatar} size={40} />
        </Link>
      </header>

      <section className="card p-5">
        <div className="flex items-baseline justify-between">
          <p className="text-sm text-muted-foreground">Spent this month</p>
          <p className="text-sm text-muted-foreground">
            {daysLeftInMonth() === 1 ? "Last day" : `${daysLeftInMonth()} days left`}
          </p>
        </div>
        <p className="num mt-1 text-[32px] font-semibold leading-tight">{inr(spent)}</p>
        <div
          className="mt-4 h-1.5 overflow-hidden rounded-full bg-secondary"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={budget}
          aria-valuenow={Math.round(spent)}
          aria-label="Monthly budget used"
        >
          <div
            className={
              over ? "h-full rounded-full bg-destructive" : "h-full rounded-full bg-primary"
            }
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-2 flex justify-between text-sm">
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
        <Link to="/friends" className="card p-4">
          <p className="text-sm text-muted-foreground">You'll get back</p>
          <p className="num mt-1 text-xl font-semibold text-primary">{inr(owedToMe)}</p>
        </Link>
        <Link to="/friends" className="card p-4">
          <p className="text-sm text-muted-foreground">You owe</p>
          <p className="num mt-1 text-xl font-semibold">{inr(iOwe)}</p>
        </Link>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <Link to="/create" className={buttonClass("primary", "md", true)}>
          <Plus className="h-4 w-4" /> New bill
        </Link>
        <Link to="/join" className={buttonClass("secondary", "md", true)}>
          <ScanLine className="h-4 w-4" /> Join a table
        </Link>
      </section>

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

      <ExpenseSheet open={expenseOpen} onClose={() => setExpenseOpen(false)} />
    </div>
  );
}
