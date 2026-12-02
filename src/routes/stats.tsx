import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BarChart3, ChevronRight, Download, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { MemberShell } from "@/components/app-shell";
import { monotonePath } from "@/components/curve";
import { EmptyState, PageHeader, SectionTitle, Segmented, Sheet } from "@/components/kit";
import { CATEGORIES, categorize, type Category, type CategoryId } from "@/lib/categories";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { monthlySeries, spendBetween, spendLines, type SpendLine } from "@/lib/insights";
import { deleteExpense } from "@/lib/profile";
import { inr } from "@/lib/split";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/stats")({
  head: () => ({ meta: [{ title: "Stats — SplitClub" }] }),
  component: () => (
    <MemberShell>
      <Stats />
    </MemberShell>
  ),
});

type Range = "6" | "12";

function Stats() {
  const { user } = useAuth();
  const { bills, expenses, ready } = useData();
  const [range, setRange] = useState<Range>("6");
  const series = useMemo(
    () => (user ? monthlySeries(bills, expenses, user.uid, Number(range)) : []),
    [bills, expenses, user, range],
  );
  const [picked, setPicked] = useState<number | null>(null);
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
        new Date(l.createdAt).toISOString().slice(0, 10),
        l.title,
        l.kind === "bill" ? "Bill share" : "Expense",
        CATEGORIES[categoryOf(l)].label,
        l.amount.toFixed(2),
      ]);
    }
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const name = `splitclub-${new Date(month.from).toISOString().slice(0, 7)}.csv`;
    // The Android app can't download files, so it saves the CSV and opens the share sheet.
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
        if (!/cancel/i.test(String(e))) toast.error("Couldn't export the CSV.");
      }
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div>
      <PageHeader title="Stats" />
      {!ready ? (
        <div className="card h-64 animate-pulse" />
      ) : !hasAny ? (
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title="Nothing to show yet"
          body="Your share of every bill and any expenses you add show up here month by month."
          action={
            <Link to="/" className="text-sm font-medium text-primary">
              Add an expense from Home
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          <section className="card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-muted-foreground">{monthName}</p>
                <p className="num mt-1 text-[32px] font-semibold leading-tight">
                  {inr(month.amount)}
                </p>
                {delta !== null && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {delta === 0
                      ? "Same as"
                      : `${Math.abs(delta)}% ${delta > 0 ? "more than" : "less than"}`}{" "}
                    {running && "this time in "}
                    {new Date(prev!.from).toLocaleDateString("en-IN", { month: "long" })}
                  </p>
                )}
              </div>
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
            </div>
            <MonthCurve key={range} series={series} selected={idx} onSelect={setPicked} />
          </section>

          <section>
            <SectionTitle
              action={
                lines.length > 0 && (
                  <button
                    type="button"
                    onClick={exportCsv}
                    aria-label="Download this month as CSV"
                    className="-mr-1 flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <Download className="h-4 w-4" />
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
 * Monthly spend as one smooth line with a fading fill. Touch or drag along it to pick a month:
 * a dot, a dashed drop line and a bubble show that month's amount.
 */
function MonthCurve({
  series,
  selected,
  onSelect,
}: {
  series: { label: string; amount: number; from: number }[];
  selected: number;
  onSelect: (i: number) => void;
}) {
  const W = 300;
  const H = 150;
  const PAD = 26; // headroom for the bubble above the highest point
  const max = Math.max(...series.map((s) => s.amount), 1);
  const n = series.length;
  // Points sit in the middle of equal columns, so they line up with the month labels.
  const x = (i: number) => ((i + 0.5) / n) * W;
  const y = (v: number) => H - 4 - (v / max) * (H - PAD - 4);
  const pts = series.map((s, i) => [x(i), y(s.amount)] as [number, number]);
  const line = monotonePath(pts);
  const area = `${line}L${x(n - 1)},${H}L${x(0)},${H}Z`;
  const sel = series[selected]!; // caller clamps `selected` to the series
  const left = `${((selected + 0.5) / n) * 100}%`;
  const top = `${(y(sel.amount) / H) * 100}%`;

  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - r.left) / r.width) * n);
    const next = Math.min(n - 1, Math.max(0, i));
    if (next !== selected) onSelect(next);
  };

  return (
    <figure className="mt-6">
      <div
        className="relative touch-pan-y select-none"
        style={{ height: H }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pick(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons || e.pointerType === "mouse") pick(e);
        }}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
          aria-hidden
        >
          <defs>
            <linearGradient id="curve-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: "var(--chart)", stopOpacity: 0.28 }} />
              <stop offset="1" style={{ stopColor: "var(--chart)", stopOpacity: 0 }} />
            </linearGradient>
          </defs>
          <path d={area} fill="url(#curve-fill)" className="animate-in fade-in duration-700" />
          <path
            d={line}
            fill="none"
            style={{ stroke: "var(--chart)" }}
            strokeWidth="2"
            strokeLinecap="round"
            pathLength={1}
            className="draw-line"
          />
        </svg>
        {/* Dot, drop line and bubble are HTML so they stay round when the SVG stretches. */}
        <div
          className="pointer-events-none absolute bottom-0 border-l border-dashed border-input transition-[left,top] duration-200 ease-out"
          style={{ left, top }}
        />
        <div
          className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-[var(--chart)] shadow-[0_0_0_4px_rgb(var(--glow)/0.18)] transition-[left,top] duration-200 ease-out"
          style={{ left, top }}
        />
        <div
          className={cn(
            "num pointer-events-none absolute -translate-y-[calc(100%+12px)] whitespace-nowrap rounded-full border border-border bg-secondary px-2.5 py-1 text-xs font-medium shadow-[0_8px_16px_-8px_var(--shadow)] transition-[left,top] duration-200 ease-out",
            // Keep the bubble inside the card at the two ends.
            selected === 0
              ? "-translate-x-3"
              : selected === n - 1
                ? "-translate-x-[calc(100%-12px)]"
                : "-translate-x-1/2",
          )}
          style={{ left, top }}
        >
          {inr(sel.amount)} <span className="font-normal text-muted-foreground">· {sel.label}</span>
        </div>
      </div>
      <div className="mt-2 flex">
        {series.map((s, i) => (
          <button
            key={s.from}
            type="button"
            aria-label={`${s.label}: ${inr(s.amount)}`}
            aria-pressed={i === selected}
            onClick={() => onSelect(i)}
            className={cn(
              "flex-1 py-1 text-center text-[11px] transition-colors",
              i === selected ? "font-medium text-foreground" : "text-muted-foreground",
            )}
          >
            {n > 6 ? s.label.slice(0, 1) : s.label}
          </button>
        ))}
      </div>
      <figcaption className="sr-only">
        Monthly spend. Drag along the line or tap a month to see its details.
      </figcaption>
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

/** Bill shares are meals out; expenses are sorted by their name. */
const categoryOf = (l: SpendLine): CategoryId => (l.kind === "bill" ? "food" : categorize(l.title));

/**
 * Where the month's money went, by category: one stacked bar for the shape, then one row
 * per category. Tapping a row opens its items, so the page never lists every chai.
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
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {groups.map((g) => (
          <span
            key={g.cat.id}
            className="meter-fill h-full first:rounded-l-full last:rounded-r-full"
            style={{ width: `${(g.total / total) * 100}%`, background: g.cat.color }}
          />
        ))}
      </div>
      <ul className="mt-3 divide-y divide-border">
        {groups.map((g) => (
          <li key={g.cat.id}>
            <button
              type="button"
              onClick={() => setOpen(g.cat.id)}
              className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-[14px] px-2 py-3 text-left active:bg-secondary"
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: g.cat.color }}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{g.cat.label}</span>
                <span className="block text-sm text-muted-foreground">
                  {g.lines.length} {g.lines.length === 1 ? "item" : "items"} ·{" "}
                  {Math.round((g.total / total) * 100)}%
                </span>
              </span>
              <span className="num">{inr(g.total)}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>
      <Sheet
        open={shown !== undefined}
        onClose={() => setOpen(null)}
        title={shown ? `${shown.cat.label} · ${monthName}` : ""}
      >
        {shown && <ItemList lines={shown.lines} uid={uid} />}
      </Sheet>
    </>
  );
}

/** The items inside one category, newest first. Your own expenses can be removed. */
function ItemList({ lines, uid }: { lines: SpendLine[]; uid: string }) {
  const remove = async (id: string) => {
    try {
      await deleteExpense(uid, id);
      toast.success("Expense removed");
    } catch {
      toast.error("Couldn't remove that expense.");
    }
  };
  const day = (t: number) =>
    new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return (
    <ul className="divide-y divide-border border-y border-border">
      {[...lines]
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((l) => (
          <li key={l.id} className="flex items-center gap-3 py-3">
            {l.kind === "bill" && l.code ? (
              <Link to="/bill/$code" params={{ code: l.code }} className="min-w-0 flex-1">
                <span className="block truncate font-medium">{l.title}</span>
                <span className="block text-sm text-muted-foreground">
                  {day(l.createdAt)} · Bill share
                </span>
              </Link>
            ) : (
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{l.title}</span>
                <span className="block text-sm text-muted-foreground">{day(l.createdAt)}</span>
              </span>
            )}
            <span className="num">{inr(l.amount)}</span>
            {l.kind === "expense" && (
              <button
                type="button"
                aria-label={`Remove ${l.title}`}
                onClick={() => void remove(l.id)}
                className="-mr-2 flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </li>
        ))}
    </ul>
  );
}
