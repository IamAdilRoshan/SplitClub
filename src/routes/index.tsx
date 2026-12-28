import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Hash, Keyboard, ScanLine } from "lucide-react";
import bagArt from "@/assets/3d/bag.webp";
import walletArt from "@/assets/3d/wallet.webp";
import coinArt from "@/assets/3d/coin.webp";
import receiptArt from "@/assets/3d/receipt.webp";
import { Notifications } from "@/components/reminders";
import { Tour } from "@/components/tour";
import { Waiting } from "@/components/waiting";
import { MemberShell } from "@/components/app-shell";
import { ExpenseSheet } from "@/components/expense-sheet";
import { BillList } from "@/components/bill-row";
import { TripRow } from "@/components/trip-row";
import { Avatar, EmptyState, InstallHint, SectionTitle } from "@/components/kit";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { useToday } from "@/hooks/use-draft";
import { loadDraft } from "@/lib/draft";
import { parseUpiQr, payKey, type PendingPay } from "@/lib/upi";
import {
  friendBalances,
  isHiddenTrip,
  looseBills,
  myBalanceOn,
  recentActivity,
  spendBetween,
  startOfMonth,
  totals,
  tripSettle,
} from "@/lib/insights";
import { inFolder } from "@/lib/folders";
import { DEFAULT_BUDGET } from "@/lib/profile";
import { inr, r2 } from "@/lib/split";
import { canScan } from "@/lib/scan";
import type { Expense } from "@/lib/types";
import { cn, textZoom } from "@/lib/utils";

/** "just now", "5 min ago", "3 h ago", "2 d ago", then a date. */
function ago(at: number) {
  const m = Math.round((Date.now() - at) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 24 * 60) return `${Math.round(m / 60)} h ago`;
  if (m < 7 * 24 * 60) return `${Math.round(m / 1440)} d ago`;
  return new Date(at).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

// The wallet hops on the first visits to draw a thumb to it, and never again once opened.
const WALLET = "splitclub:wallet-seen";
function walletSeen() {
  try {
    return localStorage.getItem(WALLET) === "1";
  } catch {
    return true;
  }
}
function sawWallet() {
  try {
    localStorage.setItem(WALLET, "1");
  } catch {
    // Storage blocked: nothing to remember.
  }
}

export const Route = createFileRoute("/")({
  component: () => (
    <MemberShell>
      <Home />
    </MemberShell>
  ),
});

/** The ring draws itself once per app open; after that only changes move it. */
let ringDrawn = false;

function Home() {
  const [drawRing] = useState(() => !ringDrawn);
  const { user, profile } = useAuth();
  const { bills, expenses, ready, trips, problem } = useData();
  useToday(); // redraws the date and this month after time away
  // The expense being fixed; kept while the sheet slides away, so it doesn’t change under it.
  // `n` counts openings, so a sheet closed without saving opens fresh next time.
  const [fixing, setFixing] = useState<{ expense: Expense; open: boolean; n: number } | null>(null);
  if (!user) return null;
  const unfinished = loadDraft<PendingPay>(payKey(user.uid))?.value;

  const name = profile?.displayName || "there";
  const budget = profile?.monthlyBudget || DEFAULT_BUDGET;
  const spent = spendBetween(bills, expenses, user.uid, startOfMonth(), Infinity);
  const pct = Math.min(100, Math.round((spent / budget) * 100));
  const over = spent > budget;
  const friends = friendBalances(bills, user.uid, profile?.nicknames, profile?.friends, trips);
  const { owedToMe, iOwe } = totals(friends);
  const open = looseBills(bills, trips).filter((b) => inFolder(b, "open"));
  // The newest trip that still has money to move.
  const listed = trips.filter((v) => !isHiddenTrip(v, user.uid, profile?.hiddenTrips));
  const trip = listed.find((v) => tripSettle(v).transfers.length > 0) ?? listed[0];
  // Open bills where money still has to move between me and someone.
  const needsMe = open.filter((b) => r2(myBalanceOn(b, user.uid)) !== 0).slice(0, 3);
  const activity = recentActivity(bills, expenses, user.uid);
  const left = budget - spent;
  const hopping = !walletSeen();
  const solid = "press flex min-h-14 items-center rounded-full bg-button text-primary-foreground";
  const quiet =
    "press flex h-14 items-center justify-center gap-2 rounded-full border border-input bg-card font-semibold";

  return (
    <div className="space-y-4">
      <Tour />
      {unfinished && (
        <Link to="/pay" className="pop pop-pink press mt-3 block p-4 text-sm font-semibold">
          Finish your payment to {parseUpiQr(unfinished.raw)?.pn ?? "the shop"}
          <span className="block font-normal">
            {unfinished.step === "paid" ? "Say what it was." : "Check it before paying again."}
          </span>
        </Link>
      )}
      <header className="flex items-center gap-2 pt-3">
        <div className="min-w-0 flex-1">
          <h1 className="line-clamp-2 break-words text-xl font-semibold leading-tight">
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
        <Notifications />
        <Link
          to="/profile"
          aria-label="Profile"
          className="press flex h-12 w-12 shrink-0 items-center justify-center rounded-full ring-2 ring-primary"
        >
          <Avatar name={name} src={profile?.avatar} uid={user.uid} size={44} />
        </Link>
      </header>

      {/* The card stays lavender: orange blocks mean money owed. The warning is the pill. */}
      {/* The whole card opens Money; the arrow says so, down where a thumb is. */}
      <Link
        to="/stats"
        data-tour="budget"
        aria-label={`Spent ${inr(spent)} of ${inr(budget)} this month. Open spending`}
        onClick={sawWallet}
        className="pop pop-lav press relative z-10 block p-4"
      >
        <img
          src={walletArt}
          alt=""
          aria-hidden
          // Covers the corner, yet stays under the 16px gap below the avatar and the page edge.
          className={cn(
            "absolute -right-[18px] -top-[26px] h-[88px] w-[88px] rotate-[-20deg]",
            hopping && "hop",
          )}
        />
        <span
          aria-hidden
          className="absolute bottom-3 right-3 flex h-12 w-12 items-center justify-center rounded-full bg-ink text-white"
        >
          <ArrowUpRight className="h-5 w-5" />
        </span>
        {/* Sized in em, so the ring grows with the phone’s text size and stays centred. */}
        <div
          className="relative mx-auto grid aspect-square place-items-center"
          // Grows with the phone’s text size, so the figures stay inside the ring.
          style={{ width: `min(100%, ${12 * textZoom()}em)` }}
          role="meter"
          aria-valuemin={0}
          aria-valuemax={budget}
          aria-valuenow={Math.round(spent)}
          aria-label="Monthly budget used"
        >
          <svg
            viewBox="0 0 214 214"
            className="absolute inset-0 h-full w-full rotate-[135deg]"
            aria-hidden
          >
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
                className={cn(
                  "stroke-ink",
                  drawRing ? "ring-fill" : "transition-[stroke-dasharray] duration-500",
                )}
                onAnimationEnd={() => (ringDrawn = true)}
              />
            )}
          </svg>
          <div className="relative w-full px-[13%] text-center [container-type:inline-size]">
            <p className="text-xs">Spent this month</p>
            <p
              className="num whitespace-nowrap font-bold leading-tight tracking-tight"
              // Sized to the ring’s own width, so a lakh or a crore still sits inside it.
              style={{
                fontSize: `min(${1.875}rem, ${(165 / inr(spent).length / textZoom()).toFixed(2)}cqw)`,
              }}
            >
              {inr(spent)}
            </p>
            <p className="num text-xs">of {inr(budget)}</p>
          </div>
        </div>
        {/* Pulled up into the ring’s open bottom; equal padding keeps it centred beside the arrow. */}
        <p className="num relative -mt-5 px-14 text-center text-sm font-semibold">
          {/* From 80%, so the warning comes before the limit, not after. */}
          <span
            className={cn(
              pct >= 80 && "inline-block rounded-[14px] bg-ink px-3 py-1 text-[#ff8fd0]",
            )}
          >
            {over ? `Over by ${inr(-left)}` : `${inr(left)} left to spend`}
          </span>
        </p>
      </Link>

      <div data-tour="start" className="flex scroll-mb-28 gap-2">
        {canScan() ? (
          <div className={cn(solid, "min-w-0 flex-1 pr-1.5")}>
            <Link
              to="/create"
              search={{ scan: "1" }}
              className="flex h-full min-w-0 flex-1 items-center gap-2 pl-5 font-semibold"
            >
              <ScanLine className="h-5 w-5 shrink-0" /> Scan bill
            </Link>
            <Link
              to="/create"
              search={{ mode: "type" }}
              aria-label="Type a bill"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[rgb(128_128_128/0.22)]"
            >
              <Keyboard className="h-5 w-5" />
            </Link>
          </div>
        ) : (
          <Link
            to="/create"
            search={{ mode: "type" }}
            className={cn(solid, "min-w-0 flex-1 justify-center gap-2 font-semibold")}
          >
            <Keyboard className="h-5 w-5" /> Type a bill
          </Link>
        )}
        <Link to="/join" className={cn(quiet, "w-[104px] shrink-0")}>
          <Hash className="h-5 w-5" /> Join
        </Link>
      </div>

      <Waiting uid={user.uid} />

      <section data-tour="owed" className="flex scroll-mb-28 flex-wrap gap-2.5">
        <Link
          to="/friends"
          className="pop pop-lime press relative min-h-[96px] flex-1 basis-[calc(50%-0.3125rem)] p-4"
        >
          <span className="block text-xs">You’ll get back</span>
          <span className="relative z-10 flex flex-wrap items-end">
            {/* A long amount steps down, so it stops short of the coin. */}
            <span
              className={cn(
                "num font-bold leading-tight",
                inr(owedToMe).length > 6 ? "text-2xl" : "text-display",
              )}
            >
              {inr(owedToMe)}
            </span>
            <span aria-hidden className="h-8 w-7" />
          </span>
          <img
            src={coinArt}
            alt=""
            aria-hidden
            // Turned 4°, then stretched a little across the face so it tilts slightly toward the viewer.
            className="pointer-events-none absolute -bottom-3 -right-3 h-16 w-16 drop-shadow-[0_10px_8px_rgba(16,16,20,0.3)] [transform:rotate(-26deg)_scaleX(1.15)_rotate(26deg)_rotate(4deg)]"
          />
        </Link>
        <Link
          to="/friends"
          className="pop pop-orange press relative min-h-[96px] flex-1 basis-[calc(50%-0.3125rem)] p-4"
        >
          <img
            src={bagArt}
            alt=""
            aria-hidden
            className="pointer-events-none absolute -right-3 -top-3 h-16 w-16"
          />
          <span className="block text-xs">You owe</span>
          <span className="num relative z-10 block break-words text-display font-bold leading-tight">
            {inr(iOwe)}
          </span>
        </Link>
      </section>

      <InstallHint hideable />

      {trip && <TripRow view={trip} uid={user.uid} />}

      <section>
        <SectionTitle
          action={
            bills.length > 0 && (
              <Link
                to="/bills"
                className="-my-3.5 -mr-1 flex min-h-12 min-w-12 items-center justify-end pr-1 text-sm font-medium text-primary"
              >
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
              const net = r2(myBalanceOn(b, user.uid));
              return (
                <li key={b.code}>
                  <Link
                    to="/bill/$code"
                    params={{ code: b.code }}
                    viewTransition
                    className="press flex flex-wrap items-center gap-3 rounded-[22px] bg-card p-3"
                    style={{ viewTransitionName: `bill-${b.code}` }}
                  >
                    <img src={receiptArt} alt="" aria-hidden className="h-10 w-10" />
                    <span className="max-w-full flex-1">
                      <span className="block break-words font-semibold">{b.restaurant}</span>
                      <span className="block text-xs text-muted-foreground">
                        {net < 0 ? "You owe" : "They owe you"} · {ago(b.createdAt)}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "num ml-auto shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold",
                        net < 0 ? "bg-[var(--c-orange)] text-ink" : "bg-[var(--c-lime)] text-ink",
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
        ) : problem ? null : (
          <EmptyState icon="peace" title="No open bills" body="Start one with the button above." />
        )}
      </section>

      {activity.length > 0 && (
        <section>
          <SectionTitle>Recent activity</SectionTitle>
          <ul className="divide-y divide-border border-y border-border">
            {activity.map((a) => {
              const row = (
                <>
                  <span className="max-w-full flex-1">
                    <span className="block break-words font-medium">{a.title}</span>
                    <span className="block text-sm text-muted-foreground">
                      {a.detail} · {ago(a.at)}
                    </span>
                  </span>
                  {r2(a.amount) !== 0 && (
                    <span
                      className={cn(
                        "num ml-auto shrink-0 text-sm",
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
                      className="-mx-2 flex flex-wrap items-center gap-x-3 rounded-[14px] px-2 py-3 active:bg-secondary"
                    >
                      {row}
                    </Link>
                  ) : a.id.startsWith("e-") ? (
                    <button
                      type="button"
                      onClick={() => {
                        const expense = expenses.find((e) => `e-${e.id}` === a.id);
                        if (expense)
                          setFixing((f) => ({ expense, open: true, n: (f?.n ?? 0) + 1 }));
                      }}
                      className="-mx-2 flex w-[calc(100%+1rem)] flex-wrap items-center gap-x-3 rounded-[14px] px-2 py-3 text-left active:bg-secondary"
                    >
                      {row}
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-x-3 py-3">{row}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {fixing && (
        <ExpenseSheet
          key={fixing.n}
          open={fixing.open}
          onClose={() => setFixing((f) => f && { ...f, open: false })}
          editing={fixing.expense}
        />
      )}
    </div>
  );
}
