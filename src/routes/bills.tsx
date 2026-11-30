import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus, ReceiptText, Search } from "lucide-react";
import { MemberShell } from "@/components/app-shell";
import { BillList } from "@/components/bill-row";
import { buttonClass, EmptyState, PageHeader, SectionTitle, Segmented } from "@/components/kit";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";

export const Route = createFileRoute("/bills")({
  head: () => ({ meta: [{ title: "Bills — SplitClub" }] }),
  component: () => (
    <MemberShell>
      <Bills />
    </MemberShell>
  ),
});

type Filter = "all" | "hosted" | "joined";

function Bills() {
  const { user } = useAuth();
  const { bills, ready } = useData();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  if (!user) return null;

  const visible = bills.filter((b) => {
    if (filter === "hosted" && b.hostId !== user.uid) return false;
    if (filter === "joined" && b.hostId === user.uid) return false;
    const s = q.trim().toLowerCase();
    return (
      !s ||
      b.restaurant.toLowerCase().includes(s) ||
      b.code.toLowerCase().includes(s) ||
      b.hostName.toLowerCase().includes(s)
    );
  });
  const open = visible.filter((b) => b.status !== "closed");
  const closed = visible.filter((b) => b.status === "closed");

  return (
    <div>
      <PageHeader
        title="Bills"
        action={
          <Link to="/create" className={buttonClass("primary", "sm")}>
            <Plus className="h-4 w-4" /> New
          </Link>
        }
      />
      {bills.length > 0 && (
        <div className="mb-5 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              aria-label="Search bills"
              placeholder="Search by place, person or code"
              className="field pl-9"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <Segmented<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All" },
              { value: "hosted", label: "I paid" },
              { value: "joined", label: "I joined" },
            ]}
          />
        </div>
      )}

      {!ready ? (
        <div className="card h-40 animate-pulse" />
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
      ) : visible.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No bills match.</p>
      ) : (
        <div className="space-y-6">
          {open.length > 0 && (
            <section>
              <SectionTitle>Open</SectionTitle>
              <BillList bills={open} uid={user.uid} />
            </section>
          )}
          {closed.length > 0 && (
            <section>
              <SectionTitle>Closed</SectionTitle>
              <BillList bills={closed} uid={user.uid} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
