import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BarChart3, Download, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { MemberShell } from "@/components/app-shell";
import { Button, EmptyState, PageHeader, SectionTitle, Segmented } from "@/components/kit";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { monthlySeries, spendLines, type SpendLine } from "@/lib/insights";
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
  const delta =
    prev && prev.amount > 0 ? Math.round(((month.amount - prev.amount) / prev.amount) * 100) : null;

  const exportCsv = () => {
    const rows = [["Date", "Item", "Type", "Amount (INR)"]];
    for (const l of lines) {
      rows.push([
        new Date(l.createdAt).toISOString().slice(0, 10),
        l.title,
        l.kind === "bill" ? "Bill share" : "Expense",
        l.amount.toFixed(2),
      ]);
    }
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `splitclub-${new Date(month.from).toISOString().slice(0, 7)}.csv`;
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
            <MonthBars series={series} selected={idx} onSelect={setPicked} />
          </section>

          <section>
            <SectionTitle
              action={
                lines.length > 0 && (
                  <Button variant="ghost" size="sm" onClick={exportCsv} className="-mr-2">
                    <Download className="h-4 w-4" /> CSV
                  </Button>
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
              <SpendList lines={lines} total={month.amount} uid={user.uid} />
            )}
          </section>
        </div>
      )}
    </div>
  );
}

/** Single-series monthly bars: one hue, rounded tops, recessive grid, hover/tap for values. */
function MonthBars({
  series,
  selected,
  onSelect,
}: {
  series: { label: string; amount: number; from: number }[];
  selected: number;
  onSelect: (i: number) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...series.map((s) => s.amount), 1);
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const H = 140;
  const shown = hover ?? selected;

  return (
    <figure className="mt-6">
      <div className="relative" style={{ height: H }}>
        {[0.5, 1].map((f) => (
          <div
            key={f}
            className="absolute inset-x-0 border-t border-dashed border-border"
            style={{ bottom: H * f }}
          >
            <span className="num absolute -top-2.5 right-0 bg-card pl-1 text-[11px] text-muted-foreground">
              {inr(top * f)}
            </span>
          </div>
        ))}
        <div className="absolute inset-x-0 bottom-0 border-t border-input" />
        <div className="absolute inset-0 right-12 flex items-end gap-[2px]">
          {series.map((s, i) => {
            const h = s.amount > 0 ? Math.max(3, (s.amount / top) * H) : 0;
            return (
              <button
                key={s.from}
                type="button"
                aria-label={`${s.label}: ${inr(s.amount)}`}
                aria-pressed={i === selected}
                onClick={() => onSelect(i)}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className="group relative flex h-full flex-1 items-end justify-center"
              >
                {i === shown && s.amount > 0 && (
                  <span
                    className="num pointer-events-none absolute z-10 -translate-y-2 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-xs text-background"
                    style={{ bottom: h }}
                  >
                    {inr(s.amount)}
                  </span>
                )}
                <span
                  className={cn(
                    "w-full max-w-7 rounded-t-[4px] transition-opacity",
                    i === selected ? "opacity-100" : "opacity-55 group-hover:opacity-80",
                  )}
                  style={{ height: h, background: "var(--chart)" }}
                />
              </button>
            );
          })}
        </div>
      </div>
      <div className="mr-12 mt-2 flex gap-[2px]">
        {series.map((s, i) => (
          <span
            key={s.from}
            className={cn(
              "flex-1 text-center text-[11px]",
              i === selected ? "font-medium text-foreground" : "text-muted-foreground",
            )}
          >
            {series.length > 6 ? s.label.slice(0, 1) : s.label}
          </span>
        ))}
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

function niceStep(max: number) {
  const raw = max / 2;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
}

function SpendList({ lines, total, uid }: { lines: SpendLine[]; total: number; uid: string }) {
  const remove = async (id: string) => {
    try {
      await deleteExpense(uid, id);
      toast.success("Expense removed");
    } catch {
      toast.error("Couldn't remove that expense.");
    }
  };
  return (
    <div className="card divide-y divide-border overflow-hidden">
      {lines.map((l) => {
        const pct = total > 0 ? (l.amount / total) * 100 : 0;
        const content = (
          <>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <p className="truncate font-medium">{l.title}</p>
                <span className="num shrink-0">{inr(l.amount)}</span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, background: "var(--chart)" }}
                  />
                </div>
                <span className="num w-20 text-right text-xs text-muted-foreground">
                  {l.kind === "bill" ? "Bill" : "Expense"} · {Math.round(pct)}%
                </span>
              </div>
            </div>
          </>
        );
        return l.kind === "bill" && l.code ? (
          <Link
            key={l.id}
            to="/bill/$code"
            params={{ code: l.code }}
            className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/60"
          >
            {content}
          </Link>
        ) : (
          <div key={l.id} className="flex items-center gap-3 px-4 py-3">
            {content}
            <button
              type="button"
              aria-label={`Remove ${l.title}`}
              onClick={() => remove(l.id)}
              className="-mr-2 flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
