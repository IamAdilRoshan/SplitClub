import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeftRight, Hash, Plus, ScanLine } from "lucide-react";
import bellArt from "@/assets/3d/bell.webp";
import doneArt from "@/assets/3d/done.webp";
import walletArt from "@/assets/3d/wallet.webp";
import coinArt from "@/assets/3d/coin.webp";
import receiptArt from "@/assets/3d/receipt.webp";
import { Reminders } from "@/components/reminders";
import { Tour } from "@/components/tour";
import { MemberShell } from "@/components/app-shell";
import { BillList } from "@/components/bill-row";
import { ExpenseSheet } from "@/components/expense-sheet";
import { Avatar, EmptyState, SectionTitle } from "@/components/kit";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { useToday } from "@/hooks/use-draft";
import { loadDraft } from "@/lib/draft";
import { parseUpiQr, payKey, type PendingPay } from "@/lib/upi";
import {
  daysLeftInMonth,
  friendBalances,
  myBalanceOn,
  recentActivity,
  spendBetween,
  startOfMonth,
  totals,
} from "@/lib/insights";
import { inFolder } from "@/lib/folders";
import { DEFAULT_BUDGET } from "@/lib/profile";
import { inr } from "@/lib/split";
import { canScan } from "@/lib/scan";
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
  useToday(); // redraws the date, the week and days left after time away
  if (!user) return null;
  const unfinished = loadDraft<PendingPay>(payKey(user.uid))?.value;

  const name = profile?.displayName || "there";
  const budget = profile?.monthlyBudget || DEFAULT_BUDGET;
  const spent = spendBetween(bills, expenses, user.uid, startOfMonth(), Infinity);
  const pct = Math.min(100, Math.round((spent / budget) * 100));
  const over = spent > budget;
  const friends = friendBalances(bills, user.uid, profile?.nicknames, profile?.friends);
  const { owedToMe, iOwe } = totals(friends);
  const owesMe = friends.filter((f) => Math.round(f.net) > 0);
  const open = bills.filter((b) => inFolder(b, "open"));
  // Open bills where money still has to move between me and someone.
  const needsMe = open.filter((b) => Math.round(myBalanceOn(b, user.uid)) !== 0).slice(0, 3);
  const activity = recentActivity(bills, expenses, user.uid);
  const left = budget - spent;
  const days = daysLeftInMonth();
  // The last seven days, oldest first.
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (6 - i));
    const next = new Date(d);
    next.setDate(d.getDate() + 1);
    return {
      from: d.getTime(),
      label: i === 6 ? "Today" : d.toLocaleDateString("en-IN", { weekday: "short" }),
      amount: spendBetween(bills, expenses, user.uid, d.getTime(), next.getTime()),
    };
  });
  const quick = "press flex flex-col items-center gap-1 text-[11px] font-medium";
  const dot =
    "flex h-12 w-12 items-center justify-center rounded-full bg-background max-[359px]:h-10 max-[359px]:w-10";

  return (
    <div className="space-y-4">
      <Tour />
      <Reminders />
      {unfinished && (
        <Link to="/pay" className="pop pop-orange press mt-3 block p-4 text-sm font-semibold">
          Finish your payment to {parseUpiQr(unfinished.raw)?.pn ?? "the shop"}
          <span className="block font-normal">
            {unfinished.step === "paid" ? "Say what it was." : "Check it before paying again."}
          </span>
        </Link>
      )}
      <header className="flex items-center gap-2 pt-3">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-semibold leading-tight">
            Hello, {name.split(" ")[0]}
          </h1>
          <p className="text-xs text-muted-foreground">
            {new Date().toLocaleDateString("en-IN", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </p>
        </div>
        {/* Straight to the camera; only the app has a scanner. */}
        {canScan() && (
          <Link
            to="/pay"
            aria-label="Scan a QR to pay"
            className="press flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-card"
          >
            <ScanLine className="h-5 w-5" />
          </Link>
        )}
        <Link
          to="/profile"
          aria-label="Profile"
          className="press flex h-12 w-12 shrink-0 items-center justify-center rounded-full ring-2 ring-primary"
        >
          <Avatar name={name} src={profile?.avatar} uid={user.uid} size={44} />
        </Link>
      </header>

      {/* Turns orange from 80%, so the warning comes before the limit, not after. */}
      <section
        data-tour="budget"
        className={cn("pop relative z-10 px-4 pb-3 pt-4", pct >= 80 ? "pop-orange" : "pop-lav")}
      >
        <img
          src={walletArt}
          alt=""
          aria-hidden
          // Covers the corner, yet stays under the 16px gap below the avatar and the page edge.
          className="pointer-events-none absolute -right-[18px] -top-[26px] h-[88px] w-[88px] rotate-[-20deg]"
        />
        <div
          className="relative mx-auto aspect-square w-full max-w-[172px]"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={budget}
          aria-valuenow={Math.round(spent)}
          aria-label="Monthly budget used"
        >
          <svg viewBox="0 0 214 214" className="h-full w-full rotate-[135deg]" aria-hidden>
            <circle
              cx="107"
              cy="107"
              r="95"
              fill="none"
              strokeWidth="17"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray="75 100"
              className="stroke-white/60"
            />
            {pct > 0 && (
              <circle
                cx="107"
                cy="107"
                r="95"
                fill="none"
                strokeWidth="17"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={`${pct * 0.75} 100`}
                className="ring-fill stroke-[#101014]"
              />
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <p className="text-xs">Spent this month</p>
            <p className="num text-[31px] font-bold leading-tight tracking-tight">{inr(spent)}</p>
            <p className="num text-[11px]">of {inr(budget)}</p>
          </div>
        </div>
        {/* Pulled up into the ring's open bottom. */}
        <div className="num relative -mt-6 text-center">
          <p className="text-sm font-semibold">
            {over ? `Over budget by ${inr(-left)}` : `${inr(left)} left to spend`}
          </p>
          <p className="text-[11px]">
            {/* Today still has to be paid for, so the daily figure counts it too. */}
            {!over && days > 0 && `${inr(Math.floor(left / (days + 1)))} a day · `}
            {days === 0 ? "last day" : `${days} ${days === 1 ? "day" : "days"} left`}
          </p>
        </div>
      </section>

      <Link to="/stats" aria-label="Spending over the last seven days" className="flex gap-1.5">
        {week.map((d, i) => (
          <span
            key={d.from}
            className={cn(
              "flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center rounded-full border text-[10px]",
              i === 6 ? "border-foreground bg-foreground text-background" : "border-input",
            )}
          >
            {d.label}
            <b className="num text-[11px]">
              {d.amount === 0
                ? "–"
                : d.amount >= 1000
                  ? `₹${(d.amount / 1000).toFixed(1)}k`
                  : inr(Math.round(d.amount))}
            </b>
          </span>
        ))}
      </Link>

      <section className="grid grid-cols-2 gap-2.5">
        <Link
          to="/friends"
          data-tour="owed"
          className="pop pop-lime press relative row-span-2 flex scroll-mb-28 flex-col p-4"
        >
          <img
            src={coinArt}
            alt=""
            aria-hidden
            // Turned 4°, then stretched a little across the face so it tilts slightly toward the viewer.
            className="pointer-events-none absolute -bottom-3.5 -right-3 h-[84px] w-[84px] drop-shadow-[0_10px_8px_rgba(16,16,20,0.3)] max-[359px]:h-[72px] max-[359px]:w-[72px][transform:rotate(-26deg)_scaleX(1.15)_rotate(26deg)_rotate(4deg)]"
          />
          <span className="text-xs">You'll get back</span>
          <span className="num text-[28px] font-bold leading-tight">{inr(owedToMe)}</span>
          <span className="mt-2 flex pl-1">
            {owesMe.slice(0, 3).map((f) => (
              <span key={f.key} className="-ml-1 flex rounded-full bg-white ring-2 ring-[#101014]">
                <Avatar name={f.name} uid={f.key} size={28} />
              </span>
            ))}
          </span>
          {owesMe.length > 0 && (
            <span className="relative z-10 mt-auto self-start rounded-full bg-button px-4 py-2 text-xs font-semibold text-primary-foreground">
              See who
            </span>
          )}
        </Link>
        <Link to="/friends" className="pop pop-orange press relative min-h-[88px] p-4">
          <img
            src={bellArt}
            alt=""
            aria-hidden
            className="pointer-events-none absolute -right-3 -top-2 h-[72px] w-[72px]"
          />
          <span className="block text-xs">You owe</span>
          <span className="num block text-[28px] font-bold leading-tight">{inr(iOwe)}</span>
        </Link>
        <div
          data-tour="quick"
          className="flex scroll-mb-28 items-center justify-around rounded-[24px] bg-secondary px-1 py-2.5"
        >
          <button type="button" onClick={() => setExpenseOpen(true)} className={quick}>
            <span className={dot}>
              <Plus className="h-5 w-5" />
            </span>
            Expense
          </button>
          <Link to="/quick" className={quick}>
            <span className={dot}>
              <ArrowLeftRight className="h-5 w-5" />
            </span>
            Split
          </Link>
          <Link to="/join" className={quick}>
            <span className={dot}>
              <Hash className="h-5 w-5" />
            </span>
            Join
          </Link>
        </div>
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
          {needsMe.length > 0 ? "Needs you" : "Open bills"}
        </SectionTitle>
        {!ready ? (
          <div className="card h-24 animate-pulse" />
        ) : needsMe.length > 0 ? (
          <ul className="space-y-2">
            {needsMe.map((b) => {
              const net = Math.round(myBalanceOn(b, user.uid));
              return (
                <li key={b.code}>
                  <Link
                    to="/bill/$code"
                    params={{ code: b.code }}
                    viewTransition
                    className="press flex items-center gap-3 rounded-[22px] bg-card p-3"
                    style={{ viewTransitionName: `bill-${b.code}` }}
                  >
                    <img src={receiptArt} alt="" aria-hidden className="h-10 w-10" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{b.restaurant}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {net < 0 ? "You owe" : "They owe you"} · {ago(b.createdAt)}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "num shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold",
                        net < 0 ? "bg-[#ffbd59] text-[#101014]" : "bg-[#d3f564] text-[#101014]",
                      )}
                    >
                      {net < 0 ? `Pay ${inr(-net)}` : `+${inr(net)}`}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : open.length > 0 ? (
          <BillList bills={open.slice(0, 4)} uid={user.uid} />
        ) : (
          <EmptyState
            icon="peace"
            title="No open bills"
            body="Tap the green button to add a bill."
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
