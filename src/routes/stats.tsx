import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Bus,
  Download,
  FileUp,
  Fuel,
  MessageCircleQuestion,
  PartyPopper,
  Receipt,
  Shapes,
  ShoppingBag,
  ShoppingBasket,
  Trash2,
  Utensils,
} from "lucide-react";
import { toast } from "sonner";
import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { MemberShell } from "@/components/app-shell";
import { ExpenseSheet } from "@/components/expense-sheet";
import coinArt from "@/assets/3d/coin.webp";
import {
  buttonClass,
  EmptyState,
  PageHeader,
  SectionTitle,
  Segmented,
  Sheet,
} from "@/components/kit";
import { CATEGORIES, categoryOf, type Category, type CategoryId } from "@/lib/categories";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { useKept } from "@/hooks/use-kept";
import { useToday } from "@/hooks/use-draft";
import {
  daysLeftInMonth,
  monthlySeries,
  spendBetween,
  spendLines,
  startOfMonth,
  type SpendLine,
} from "@/lib/insights";
import { DEFAULT_BUDGET, removeExpense, setExpenseCategory } from "@/lib/profile";
import { inr } from "@/lib/split";
import type { Bill, Expense } from "@/lib/types";
import { cn, shortInr } from "@/lib/utils";

export const Route = createFileRoute("/stats")({
  head: () => ({ meta: [{ title: "Money — SplitClub" }] }),
  component: () => (
    <MemberShell back="/">
      <Stats />
    </MemberShell>
  ),
});

type Range = "6" | "12";

const ICONS: Record<CategoryId, typeof Bus> = {
  food: Utensils,
  groceries: ShoppingBasket,
  transport: Bus,
  fuel: Fuel,
  fun: PartyPopper,
  shopping: ShoppingBag,
  bills: Receipt,
  other: Shapes,
};

function Stats() {
  const { user, profile } = useAuth();
  const { bills, expenses, ready } = useData();
  const [range, setRange] = useKept<Range>(`range:${user?.uid}`, "6");
  const today = useToday();
  const series = useMemo(
    () => (user ? monthlySeries(bills, expenses, user.uid, Number(range)) : []),
    // monthlySeries reads the clock, so a new day must recompute it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bills, expenses, user, range, today],
  );
  const [picked, setPicked] = useKept<number | null>(`month:${user?.uid}`, null);
  if (!user) return null;

  const idx = picked !== null && picked < series.length ? picked : series.length - 1;
  const month = series[idx];
  const prev = series[idx - 1];
  if (!month) return null;
  const to = new Date(
    new Date(month.from).getFullYear(),
    new Date(month.from).getMonth() + 1,
    1,
  ).getTime();
  const lines = spendLines(bills, expenses, user.uid, month.from, to);
  const hasAny = series.some((s) => s.amount > 0);
  const monthName = new Date(month.from).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
  // The current month is still running, so compare it with the same number of days last month.
  const running = to > Date.now();
  const prevAmount =
    prev && running
      ? spendBetween(bills, expenses, user.uid, prev.from, prev.from + (Date.now() - month.from))
      : prev?.amount;
  const delta =
    prevAmount && prevAmount > 0
      ? Math.round(((month.amount - prevAmount) / prevAmount) * 100)
      : null;

  const exportCsv = async () => {
    const rows = [["Date", "Item", "Type", "Category", "Amount (INR)"]];
    for (const l of lines) {
      rows.push([
        // "en-CA" writes YYYY-MM-DD, in the phone’s own time zone (UTC was a day early).
        new Date(l.createdAt).toLocaleDateString("en-CA"),
        l.title,
        l.kind === "bill" ? "Bill share" : "Expense",
        CATEGORIES[categoryOf(l)].label,
        l.amount.toFixed(2),
      ]);
    }
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const name = `splitclub-${new Date(month.from).toLocaleDateString("en-CA").slice(0, 7)}.csv`;
    // The Android app can’t download files, so it saves the CSV and opens the share sheet.
    if (Capacitor.isNativePlatform()) {
      try {
        const { uri } = await Filesystem.writeFile({
          path: name,
          data: csv,
          directory: Directory.Cache,
          encoding: Encoding.UTF8,
        });
        await Share.share({ title: name, url: uri });
      } catch (e) {
        // Closing the share sheet also lands here; only report real failures.
        if (!/cancel/i.test(String(e))) toast.error("Couldn’t export the CSV. Try again.");
      }
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const budget = profile?.monthlyBudget || DEFAULT_BUDGET;

  return (
    <div>
      <PageHeader
        title="Money"
        back="/"
        action={
          <Segmented<Range>
            value={range}
            onChange={(v) => {
              setRange(v);
              setPicked(null);
            }}
            options={[
              { value: "6", label: "6M" },
              { value: "12", label: "1Y" },
            ]}
          />
        }
      />
      {ready && <LastWeek bills={bills} expenses={expenses} uid={user.uid} budget={budget} />}
      {!ready ? (
        <div className="card h-64 animate-pulse" />
      ) : !hasAny ? (
        <EmptyState
          icon="hmm"
          title="Nothing to show yet"
          body="Your share of every bill and any expenses you add show up here month by month."
          action={
            <div className="space-y-2">
              <Link to="/" className={buttonClass("primary")}>
                Add an expense from Home
              </Link>
              <Link to="/import" className="block py-2 text-sm font-semibold text-primary">
                Or import a bank statement
              </Link>
            </div>
          }
        />
      ) : (
        <div className="space-y-6">
          <section className="pop pop-lav relative z-10 mt-3 p-4">
            <img
              src={coinArt}
              alt=""
              aria-hidden
              className="pointer-events-none absolute -right-1 -top-5 h-20 w-20 [transform:perspective(300px)_rotateY(-26deg)_rotate(-10deg)]"
            />
            <p className="text-sm">{running ? `${monthName}, so far` : monthName}</p>
            <p className="num text-amount font-bold leading-tight tracking-tight">
              {inr(month.amount)}
            </p>
            {delta !== null && (
              <p className="mt-1 inline-block rounded-full bg-button px-3 py-1 text-xs font-medium text-primary-foreground">
                {delta === 0
                  ? "Same as"
                  : delta > 999
                    ? "Far more than"
                    : `${Math.abs(delta)}% ${delta > 0 ? "more than" : "less than"}`}{" "}
                {running && "this time in "}
                {new Date(prev!.from).toLocaleDateString("en-IN", { month: "long" })}
              </p>
            )}
            <MonthBars
              key={range}
              series={series}
              selected={idx}
              budget={budget}
              onSelect={setPicked}
            />
          </section>

          <div className="space-y-2">
            <Link to="/ask" className="press flex items-center gap-3 rounded-[22px] bg-card p-3.5">
              <MessageCircleQuestion className="h-5 w-5 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Ask about your money</span>
                <span className="block text-xs text-muted-foreground">
                  Where it goes, who owes you, what’s left
                </span>
              </span>
            </Link>
            <Link
              to="/import"
              className="press flex items-center gap-3 rounded-[22px] bg-card p-3.5"
            >
              <FileUp className="h-5 w-5 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Import a bank statement</span>
                <span className="block text-xs text-muted-foreground">
                  Bring in past months to see your pattern
                </span>
              </span>
            </Link>
          </div>

          <section>
            <SectionTitle
              action={
                lines.length > 0 && (
                  <button
                    type="button"
                    onClick={exportCsv}
                    aria-label="Download this month as CSV"
                    className="press -my-1 flex h-12 items-center gap-1.5 rounded-full bg-secondary px-4 text-xs font-medium"
                  >
                    <Download className="h-4 w-4" /> Export
                  </button>
                )
              }
            >
              Where it went
            </SectionTitle>
            {lines.length === 0 ? (
              <p className="card px-4 py-6 text-center text-sm text-muted-foreground">
                No spending in {monthName}.
              </p>
            ) : (
              <CategoryBreakdown lines={lines} monthName={monthName} uid={user.uid} />
            )}
          </section>
        </div>
      )}
    </div>
  );
}

/**
 * One bar a month on the colour block. The picked month is solid ink; the month still running
 * is striped, so a half-finished month never reads as a fall. The dashed line is the budget.
 */
function MonthBars({
  series,
  selected,
  budget,
  onSelect,
}: {
  series: { label: string; amount: number; from: number }[];
  selected: number;
  budget: number;
  onSelect: (i: number) => void;
}) {
  const H = 108;
  const max = Math.max(...series.map((s) => s.amount), budget, 1);
  const n = series.length;
  const last = n - 1; // the series always ends at the current month
  return (
    <figure className="mt-3">
      <p className="num flex items-center justify-end gap-1.5 text-xs font-medium">
        <span className="w-5 border-t-2 border-dashed border-ink/60" aria-hidden />
        Budget {inr(budget)}
      </p>
      <div className="relative">
        <div
          className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-dashed border-ink/45"
          style={{ bottom: 22 + (budget / max) * H }}
          aria-hidden
        />
        <div className={cn("flex items-end pt-1.5", "gap-1")}>
          {series.map((s, i) => (
            <button
              key={s.from}
              type="button"
              aria-label={`${s.label}${i === last ? " so far" : ""}: ${inr(s.amount)}`}
              aria-pressed={i === selected}
              onClick={() => onSelect(i)}
              className="flex min-w-0 flex-1 flex-col items-center"
            >
              <span className="flex w-full items-end" style={{ height: H }}>
                <span
                  className={cn(
                    "bar-rise w-full rounded-[10px]",
                    i === selected ? "bg-ink" : "bg-white/65",
                    i === last && i !== selected && "border-2 border-dashed border-ink",
                  )}
                  style={{
                    height: Math.max(8, (s.amount / max) * H),
                    animationDelay: `${i * 30}ms`,
                    backgroundImage:
                      i === last
                        ? "repeating-linear-gradient(135deg, transparent 0 5px, rgb(255 189 89 / 0.75) 5px 8px)"
                        : undefined,
                  }}
                />
              </span>
              <span
                className={cn(
                  "mt-1 h-[18px] text-xs",
                  i === selected ? "font-bold" : "font-medium",
                )}
              >
                {n > 6 ? s.label.slice(0, 1) : s.label}
              </span>
            </button>
          ))}
        </div>
      </div>
      <figcaption className="sr-only">Monthly spend. Tap a month to see its details.</figcaption>
      <table className="sr-only">
        <caption>Monthly spend</caption>
        <tbody>
          {series.map((s) => (
            <tr key={s.from}>
              <th scope="row">{s.label}</th>
              <td>{inr(s.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

type Group = { cat: Category; total: number; lines: SpendLine[] };

/** Bill shares are food; expenses are sorted by their name. */

/**
 * Where the month’s money went: a colour block per category, biggest first. Tapping one opens
 * its items, so the page never lists every chai.
 */
function CategoryBreakdown({
  lines,
  monthName,
  uid,
}: {
  lines: SpendLine[];
  monthName: string;
  uid: string;
}) {
  const [open, setOpen] = useState<CategoryId | null>(null);
  const { expenses } = useData();
  // Kept while the sheet slides away, so its title doesn’t change under it.
  // `n` counts openings, so a sheet closed without saving opens fresh next time.
  const [fixing, setFixing] = useState<{ expense: Expense; open: boolean; n: number } | null>(null);
  // One sheet at a time: the category list closes, then the expense opens.
  const edit = (id: string) => {
    const expense = expenses.find((e) => e.id === id);
    if (!expense) return;
    setOpen(null);
    setFixing((f) => ({ expense, open: true, n: (f?.n ?? 0) + 1 }));
  };
  const map = new Map<CategoryId, Group>();
  for (const l of lines) {
    const id = categoryOf(l);
    const g = map.get(id) ?? { cat: CATEGORIES[id], total: 0, lines: [] };
    g.total += l.amount;
    g.lines.push(l);
    map.set(id, g);
  }
  const groups = [...map.values()].sort((a, b) => b.total - a.total);
  const total = groups.reduce((s, g) => s + g.total, 0);
  const shown = groups.find((g) => g.cat.id === open);

  return (
    <>
      <ul className="grid grid-cols-2 gap-2.5">
        {groups.map((g, i) => {
          const Icon = ICONS[g.cat.id];
          const pct = Math.round((g.total / total) * 100);
          // The biggest category gets the full row.
          const wide = i === 0;
          return (
            <li key={g.cat.id} className={cn(wide && "col-span-2")}>
              <button
                type="button"
                onClick={() => setOpen(g.cat.id)}
                className="pop press flex h-full w-full flex-col gap-2 p-4 text-left"
                style={{ "--block": g.cat.color } as React.CSSProperties}
              >
                <span className="flex w-full items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ink text-white">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="num text-sm font-semibold">{pct}%</span>
                </span>
                <span>
                  <span
                    className={cn(
                      "num block font-bold leading-tight",
                      wide ? "text-display" : "text-xl",
                    )}
                  >
                    {inr(g.total)}
                  </span>
                  <span className="block text-sm font-medium">
                    {g.cat.label} · {g.lines.length} {g.lines.length === 1 ? "item" : "items"}
                  </span>
                </span>
                <span className="block h-1.5 w-full rounded-full bg-white/60" aria-hidden>
                  <span
                    className="meter-fill block h-full rounded-full bg-ink"
                    style={{ width: `${pct}%` }}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <Sheet
        open={shown !== undefined}
        onClose={() => setOpen(null)}
        title={shown ? `${shown.cat.label} · ${monthName}` : ""}
      >
        {shown && (
          <>
            <CategoryHero group={shown} total={total} />
            <ItemList lines={shown.lines} uid={uid} color={shown.cat.color} onEdit={edit} />
          </>
        )}
      </Sheet>
      {fixing && (
        <ExpenseSheet
          key={fixing.n}
          open={fixing.open}
          onClose={() => setFixing((f) => f && { ...f, open: false })}
          editing={fixing.expense}
        />
      )}
    </>
  );
}

/** The category at a glance: its share of the month, the usual spend and the biggest one. */
function CategoryHero({ group, total }: { group: Group; total: number }) {
  const Icon = ICONS[group.cat.id];
  const biggest = group.lines.reduce((a, b) => (b.amount > a.amount ? b : a));
  const stats = [
    { label: "of this month", value: `${Math.round((group.total / total) * 100)}%` },
    { label: "each time", value: inr(Math.round(group.total / group.lines.length)) },
    { label: "biggest", value: inr(biggest.amount) },
  ];
  return (
    <div className="pop mb-3 p-4" style={{ "--block": group.cat.color } as React.CSSProperties}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ink text-white">
          <Icon className="h-6 w-6" />
        </span>
        <p className="num text-display font-bold leading-none [overflow-wrap:anywhere]">
          {inr(group.total)}
        </p>
      </div>
      <dl className="mt-4 flex flex-wrap gap-2">
        {stats.map((x) => (
          <div key={x.label} className="flex-1 rounded-[16px] bg-white/55 px-2 py-2 text-center">
            <dd className="num text-base font-bold">{x.value}</dd>
            <dt className="text-xs">{x.label}</dt>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** The items inside one category, newest first. Your own expenses can be removed. */
function ItemList({
  lines,
  uid,
  color,
  onEdit,
}: {
  lines: SpendLine[];
  uid: string;
  color: string;
  onEdit: (id: string) => void;
}) {
  const remove = async (id: string) => {
    try {
      const undo = await removeExpense(uid, id);
      toast.success("Expense removed", {
        duration: Infinity,
        closeButton: true,
        action: {
          label: "Undo",
          onClick: () =>
            void undo().catch(() => toast.error("Couldn’t bring it back. Add it again.")),
        },
      });
    } catch {
      toast.error("Couldn’t remove that expense. Check your connection and try again.");
    }
  };
  // Not awaited: with no signal it moves on the phone at once and is sent later.
  const move = (l: SpendLine, to: CategoryId) => {
    const from = categoryOf(l);
    if (to === from) return;
    const failed = () => toast.error("Couldn’t move that expense. Try again.");
    setExpenseCategory(uid, l.id, to).catch(failed);
    toast.success(`${l.title} moved to ${CATEGORIES[to].label}`, {
      duration: 8000,
      action: {
        label: "Undo",
        onClick: () => void setExpenseCategory(uid, l.id, from).catch(failed),
      },
    });
  };
  const day = (t: number) =>
    new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return (
    <ul className="space-y-2">
      {[...lines]
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((l) => (
          <li
            key={l.id}
            className="flex flex-wrap items-center gap-3 rounded-[20px] bg-secondary p-2.5"
          >
            {/* The date as a small calendar leaf in the category colour. */}
            <span
              className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[14px] text-ink"
              style={{ background: color }}
              aria-hidden
            >
              <b className="num text-base leading-none">{new Date(l.createdAt).getDate()}</b>
              <span className="text-xs">
                {new Date(l.createdAt).toLocaleDateString("en-IN", { month: "short" })}
              </span>
            </span>
            {l.kind === "bill" && l.code ? (
              <Link to="/bill/$code" params={{ code: l.code }} className="max-w-full flex-1">
                <span className="line-clamp-3 break-words font-medium">{l.title}</span>
                <span className="block text-sm text-muted-foreground">
                  {day(l.createdAt)} · Bill share
                </span>
              </Link>
            ) : (
              <span className="max-w-full flex-1">
                <button
                  type="button"
                  aria-label={`Edit ${l.title}`}
                  onClick={() => onEdit(l.id)}
                  className="line-clamp-3 min-h-8 break-words text-left font-medium underline decoration-dotted underline-offset-4"
                >
                  {l.title}
                </button>
                <span className="block text-sm text-muted-foreground">{day(l.createdAt)}</span>
                {/* Guessed from the note; picked here when the guess is wrong. */}
                <select
                  aria-label={`Category of ${l.title}`}
                  value={categoryOf(l)}
                  onChange={(e) => move(l, e.target.value as CategoryId)}
                  className="mt-1.5 min-h-12 max-w-full rounded-full border border-input bg-card px-3 text-sm font-medium"
                >
                  {Object.values(CATEGORIES).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </span>
            )}
            <span className="num ml-auto">{inr(l.amount)}</span>
            {l.kind === "expense" && (
              <button
                type="button"
                aria-label={`Remove ${l.title}`}
                onClick={() => void remove(l.id)}
                className="tap relative -mr-2 flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </li>
        ))}
    </ul>
  );
}

/** What is left per day, then the last seven days, oldest first. */
function LastWeek({
  bills,
  expenses,
  uid,
  budget,
}: {
  bills: Bill[];
  expenses: Expense[];
  uid: string;
  budget: number;
}) {
  const left = budget - spendBetween(bills, expenses, uid, startOfMonth(), Infinity);
  const days = daysLeftInMonth();
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (6 - i));
    const next = new Date(d);
    next.setDate(d.getDate() + 1);
    return {
      from: d.getTime(),
      label: i === 6 ? "Today" : d.toLocaleDateString("en-IN", { weekday: "short" }),
      amount: spendBetween(bills, expenses, uid, d.getTime(), next.getTime()),
    };
  });
  return (
    <section aria-label="The last seven days" className="mb-4 space-y-2">
      <p className="num text-sm text-muted-foreground">
        {/* Today still has to be paid for, so the daily figure counts it too. */}
        {left > 0 && days > 0 && `${inr(Math.floor(left / (days + 1)))} a day · `}
        {days === 0 ? "last day of the month" : `${days} ${days === 1 ? "day" : "days"} left`}
      </p>
      <div className="flex gap-1.5">
        {week.map((d, i) => (
          <span
            key={d.from}
            className={cn(
              "flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center rounded-full border text-xs",
              i === 6 ? "border-foreground bg-foreground text-background" : "border-input",
            )}
          >
            {d.label}
            <b className="num text-xs">{d.amount === 0 ? "–" : shortInr(d.amount)}</b>
          </span>
        ))}
      </div>
    </section>
  );
}
