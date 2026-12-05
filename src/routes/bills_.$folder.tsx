import { createFileRoute, notFound } from "@tanstack/react-router";
import { Search, X } from "lucide-react";
import { MemberShell } from "@/components/app-shell";
import { BillList } from "@/components/bill-row";
import { PageHeader, SectionTitle } from "@/components/kit";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { useKept } from "@/hooks/use-kept";
import { FOLDERS, folderTitle, inFolder, type Folder } from "@/lib/folders";
import { myBalanceOn, myShare, looseBills } from "@/lib/insights";
import { inr } from "@/lib/split";
import type { Bill } from "@/lib/types";

export const Route = createFileRoute("/bills_/$folder")({
  beforeLoad: ({ params }) => {
    if (!(FOLDERS as readonly string[]).includes(params.folder)) throw notFound();
  },
  head: ({ params }) => ({
    meta: [{ title: `${params.folder === "settled" ? "Settled" : "Open"} bills — SplitClub` }],
  }),
  component: () => (
    <MemberShell back="/bills">
      <FolderPage />
    </MemberShell>
  ),
});

function FolderPage() {
  const folder = Route.useParams().folder as Folder;
  const { user } = useAuth();
  const { bills: every, ready, trips } = useData();
  const [searching, setSearching] = useKept(`searching:${user?.uid}:${folder}`, false);
  const [q, setQ] = useKept(`search:${user?.uid}:${folder}`, "");
  if (!user) return null;

  const s = q.trim().toLowerCase();
  const bills = looseBills(every, trips);
  const all = bills.filter((b) => inFolder(b, folder));
  const list = all.filter(
    (b) =>
      !s ||
      b.restaurant.toLowerCase().includes(s) ||
      b.hostName.toLowerCase().includes(s) ||
      b.code.toLowerCase().includes(s),
  );

  return (
    <div>
      <PageHeader
        title={folderTitle(folder)}
        back="/bills"
        action={
          <button
            type="button"
            aria-label={searching ? "Close search" : "Search"}
            onClick={() => {
              setSearching((v) => !v);
              setQ("");
            }}
            className="-mr-2 flex h-12 w-12 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
          >
            {searching ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
          </button>
        }
      />
      <p className="-mt-3 mb-4 px-1 text-sm text-muted-foreground">
        {all.length} {all.length === 1 ? "bill" : "bills"}
      </p>
      {searching && (
        <input
          type="search"
          // Coming back to a search already typed shouldn't pop the keyboard.
          autoFocus={!q}
          aria-label="Search bills"
          placeholder="Place, person or code"
          className="field mb-5 animate-in fade-in slide-in-from-top-1 duration-200"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      )}

      {!ready ? (
        <div className="card h-40 animate-pulse" />
      ) : list.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {s
            ? "No bills match."
            : folder === "open"
              ? "Nothing open right now."
              : "No settled bills yet."}
        </p>
      ) : folder === "open" ? (
        <OpenGroups bills={list} uid={user.uid} />
      ) : (
        <MonthGroups bills={list} uid={user.uid} />
      )}
    </div>
  );
}

/** Open bills: the ones with money still moving first, then the rest. Newest first in each. */
function OpenGroups({ bills, uid }: { bills: Bill[]; uid: string }) {
  const waiting = bills
    .filter((b) => Math.round(myBalanceOn(b, uid)) !== 0)
    .sort((a, b) => b.createdAt - a.createdAt);
  const done = bills.filter((b) => Math.round(myBalanceOn(b, uid)) === 0);
  return (
    <div className="space-y-6">
      {waiting.length > 0 && (
        <section>
          <SectionTitle>Waiting on money</SectionTitle>
          <BillList bills={waiting} uid={uid} />
        </section>
      )}
      {done.length > 0 && (
        <section>
          <SectionTitle>All paid, still open</SectionTitle>
          <BillList bills={done} uid={uid} />
        </section>
      )}
    </div>
  );
}

/** Settled bills by month, newest first, each month with your share as its total. */
function MonthGroups({ bills, uid }: { bills: Bill[]; uid: string }) {
  const months = new Map<string, Bill[]>();
  for (const b of [...bills].sort((a, b) => b.createdAt - a.createdAt)) {
    const key = new Date(b.createdAt).toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric",
    });
    months.set(key, [...(months.get(key) ?? []), b]);
  }
  return (
    <div className="space-y-6">
      {[...months].map(([month, list]) => (
        <section key={month}>
          <SectionTitle
            action={
              <span className="num text-[13px] text-muted-foreground">
                {inr(list.reduce((t, b) => t + myShare(b, uid), 0))} your share
              </span>
            }
          >
            {month}
          </SectionTitle>
          <BillList bills={list} uid={uid} />
        </section>
      ))}
    </div>
  );
}
