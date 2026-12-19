import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check, FileUp, Lock, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { MemberShell } from "@/components/app-shell";
import { Button, buttonClass, PageHeader } from "@/components/kit";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { CATEGORIES, categorize } from "@/lib/categories";
import { addImported, removeExpenses } from "@/lib/profile";
import { inr } from "@/lib/split";
import { withIds, type Txn } from "@/lib/statement";
import { NeedsPassword, readStatement } from "@/lib/statement-file";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/import")({
  head: () => ({ meta: [{ title: "Import a statement — SplitClub" }] }),
  component: () => (
    <MemberShell back="/stats">
      <Import />
    </MemberShell>
  ),
});

type Row = Txn & { id: string };

const day = (t: number) =>
  new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" });

/** Bring past spending in from a statement. The file is read on this device and not uploaded. */
function Import() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { bills, expenses, expensesIn } = useData();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [picked, setPicked] = useState(new Set<string>());
  const [skipped, setSkipped] = useState({ old: 0, had: 0 });
  const [locked, setLocked] = useState<{ file: File; wrong: boolean } | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const imported = expenses.filter((e) => e.id.startsWith("st_"));
  // From this day SplitClub already holds spending, so statement rows would count it twice.
  const own = [
    ...expenses.filter((e) => !e.id.startsWith("st_")).map((e) => e.createdAt),
    ...bills.map((b) => b.createdAt),
  ];
  const since = own.length ? new Date(Math.min(...own)).setHours(0, 0, 0, 0) : null;

  const read = async (file: File, pass?: string) => {
    // What is already here must be known first: writing a row again would undo a fix made to it.
    if (!expensesIn)
      return void toast.error("Your spending is still loading. Try again in a moment.");
    setBusy(true);
    try {
      const found = withIds(await readStatement(file, pass));
      setLocked(null);
      setPassword("");
      // The app keeps a year of spending in view.
      const now = new Date();
      const oldest = new Date(now.getFullYear(), now.getMonth() - 11, 1).getTime();
      const recent = found.filter((r) => r.date >= oldest && r.date <= now.getTime() + 86_400_000);
      const have = new Set(expenses.map((e) => e.id));
      const fresh = recent.filter((r) => !have.has(r.id)).sort((a, b) => b.date - a.date);
      if (fresh.length === 0) {
        toast.error(
          found.length === 0
            ? "No payments found in that file."
            : "Nothing new: those payments are already here, or older than a year.",
        );
        return;
      }
      setRows(fresh);
      setSkipped({ old: found.length - recent.length, had: recent.length - fresh.length });
      setPicked(
        new Set(fresh.filter((r) => r.sure && (since === null || r.date < since)).map((r) => r.id)),
      );
    } catch (e) {
      if (e instanceof NeedsPassword) setLocked({ file, wrong: e.wrong });
      // Our own messages only; nothing from inside the file is shown or logged.
      else toast.error(e instanceof Error ? e.message : "Couldn’t read that file.");
    } finally {
      setBusy(false);
    }
  };

  const chosen = rows?.filter((r) => picked.has(r.id)) ?? [];
  const total = chosen.reduce((s, r) => s + r.amount, 0);

  const save = async () => {
    setBusy(true);
    try {
      await addImported(user!.uid, chosen);
      toast.success(`Added ${chosen.length} payments`);
      void navigate({ to: "/stats" });
    } catch {
      toast.error("Couldn’t save them. Check your connection and try again.");
      setBusy(false);
    }
  };

  const toggle = (id: string) =>
    setPicked((p) => {
      const next = new Set(p);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <div className="space-y-4">
      <PageHeader title="Import" back="/stats" />

      {!rows && (
        <>
          <section className="pop pop-lav space-y-3 p-5 text-center">
            <h2 className="text-xl font-bold">Add your past spending</h2>
            <p className="text-sm">
              Pick a bank statement or a Google Pay, PhonePe or Paytm history: PDF, Excel or CSV.
            </p>
            <label className={cn(buttonClass("primary"), "relative cursor-pointer")}>
              <FileUp className="h-4 w-4" /> {busy ? "Reading…" : "Choose a file"}
              <input
                type="file"
                accept=".pdf,.csv,.tsv,.txt,.xls,.xlsx"
                className="absolute inset-0 cursor-pointer opacity-0"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void read(file);
                }}
              />
            </label>
            <p className="flex items-center justify-center gap-1.5 text-xs">
              <Lock className="h-3.5 w-3.5" /> Read on your phone. The file is never uploaded.
            </p>
          </section>

          {locked && (
            <form
              className="card space-y-3 p-4"
              onSubmit={(e) => {
                e.preventDefault();
                void read(locked.file, password);
              }}
            >
              <label className="label" htmlFor="pdf-pass">
                {locked.wrong ? "That password didn’t work. Try again." : "This PDF is locked"}
              </label>
              <input
                id="pdf-pass"
                type="password"
                autoFocus
                autoComplete="off"
                className="field"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Used once to open the file, and not saved.
              </p>
              <Button type="submit" block loading={busy} disabled={!password}>
                Open
              </Button>
            </form>
          )}

          {imported.length > 0 && (
            <Button
              variant="ghost"
              block
              loading={busy}
              onClick={() => {
                if (!window.confirm(`Remove all ${imported.length} imported payments?`)) return;
                setBusy(true);
                removeExpenses(
                  user!.uid,
                  imported.map((e) => e.id),
                )
                  .then(() => toast.success("Imported payments removed"))
                  .catch(() =>
                    toast.error("Couldn’t remove them. Check your connection and try again."),
                  )
                  .finally(() => setBusy(false));
              }}
            >
              <Trash2 className="h-4 w-4" /> Remove {imported.length} imported payments
            </Button>
          )}
        </>
      )}

      {rows && (
        <>
          <p className="card p-4 text-sm">
            Found {rows.length} payments going out. Untick anything that isn’t your own spending,
            such as money moved between your accounts.
            {since !== null &&
              ` Those from ${day(since)} start unticked, because SplitClub already counts spending from then.`}
            {skipped.had > 0 && ` ${skipped.had} already imported.`}
            {skipped.old > 0 && ` ${skipped.old} older than a year left out.`}
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              className="h-12"
              onClick={() => setPicked(new Set(rows.map((r) => r.id)))}
            >
              Tick all
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="h-12"
              onClick={() => setPicked(new Set())}
            >
              Untick all
            </Button>
          </div>
          <ul className="space-y-1.5 pb-24">
            {rows.map((r) => {
              const on = picked.has(r.id);
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => toggle(r.id)}
                    className="press flex min-h-14 w-full items-center gap-3 rounded-[18px] bg-card px-3 py-2 text-left"
                  >
                    <span
                      className={cn(
                        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2",
                        on ? "border-primary bg-primary text-primary-foreground" : "border-input",
                      )}
                    >
                      {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-3 break-words text-sm font-medium">{r.note}</span>
                      <span className="block text-xs text-muted-foreground">
                        {day(r.date)} · {CATEGORIES[categorize(r.note)].label}
                        {!r.sure && " · check: in or out?"}
                      </span>
                    </span>
                    <span className="num shrink-0 text-sm font-semibold">{inr(r.amount)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 px-4">
            <div className="pop pop-blue mx-auto flex max-w-md items-center gap-3 p-3 shadow-[0_16px_32px_-12px_var(--shadow)]">
              <p className="min-w-0 flex-1 text-sm">
                <b className="num block text-lg">{inr(total)}</b>
                {chosen.length} ticked
              </p>
              <Button variant="ghost" onClick={() => setRows(null)}>
                Cancel
              </Button>
              <Button onClick={() => void save()} loading={busy} disabled={chosen.length === 0}>
                Add
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
