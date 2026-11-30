import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { MemberShell } from "@/components/app-shell";
import { Avatar, Balance, EmptyState, PageHeader, SectionTitle, Sheet } from "@/components/kit";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { friendBalances, totals, type FriendBalance } from "@/lib/insights";
import { inr } from "@/lib/split";

export const Route = createFileRoute("/friends")({
  head: () => ({ meta: [{ title: "Friends — SplitClub" }] }),
  component: () => (
    <MemberShell>
      <Friends />
    </MemberShell>
  ),
});

function Friends() {
  const { user, profile } = useAuth();
  const { bills, ready } = useData();
  const [selected, setSelected] = useState<FriendBalance | null>(null);
  if (!user) return null;

  const friends = friendBalances(bills, user.uid);
  const { owedToMe, iOwe } = totals(friends);
  const outstanding = friends.filter((f) => Math.round(f.net) !== 0);
  const settled = friends.filter((f) => Math.round(f.net) === 0);

  return (
    <div>
      <PageHeader title="Friends" />
      {!ready ? (
        <div className="card h-40 animate-pulse" />
      ) : friends.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No one here yet"
          body="Everyone you split a bill with appears here, with what's still unpaid between you."
        />
      ) : (
        <div className="space-y-6">
          <section className="grid grid-cols-2 gap-3">
            <div className="card p-4">
              <p className="text-sm text-muted-foreground">Owed to you</p>
              <p className="num mt-1 text-xl font-semibold text-primary">{inr(owedToMe)}</p>
            </div>
            <div className="card p-4">
              <p className="text-sm text-muted-foreground">You owe</p>
              <p className="num mt-1 text-xl font-semibold">{inr(iOwe)}</p>
            </div>
          </section>
          {outstanding.length > 0 && (
            <section>
              <SectionTitle>Not settled</SectionTitle>
              <FriendList friends={outstanding} onSelect={setSelected} />
            </section>
          )}
          {settled.length > 0 && (
            <section>
              <SectionTitle>All square</SectionTitle>
              <FriendList friends={settled} onSelect={setSelected} />
            </section>
          )}
        </div>
      )}

      <Sheet
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ""}
      >
        {selected && <FriendDetail friend={selected} myName={profile?.displayName ?? ""} />}
      </Sheet>
    </div>
  );
}

function FriendList({
  friends,
  onSelect,
}: {
  friends: FriendBalance[];
  onSelect: (f: FriendBalance) => void;
}) {
  return (
    <div className="card divide-y divide-border overflow-hidden">
      {friends.map((f) => (
        <button
          key={f.key}
          type="button"
          onClick={() => onSelect(f)}
          className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-secondary/60"
        >
          <Avatar name={f.name} size={36} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{f.name}</p>
            <p className="text-sm text-muted-foreground">
              {f.bills.length} {f.bills.length === 1 ? "bill" : "bills"} together
            </p>
          </div>
          <div className="text-right">
            <Balance amount={f.net} />
            {Math.round(f.net) !== 0 && (
              <p className="text-xs text-muted-foreground">{f.net > 0 ? "owes you" : "you owe"}</p>
            )}
          </div>
        </button>
      ))}
    </div>
  );
}

function FriendDetail({ friend, myName }: { friend: FriendBalance; myName: string }) {
  const unpaid = friend.bills.filter((b) => Math.round(b.amount) !== 0);
  const reminder = [
    `Hi ${friend.name.split(" ")[0]}! Quick reminder from ${myName || "SplitClub"}:`,
    ...unpaid.filter((b) => b.amount > 0).map((b) => `• ${b.restaurant}: ${inr(b.amount)}`),
    `Total ${inr(friend.net)}. You can pay from the bill link — thanks!`,
  ].join("\n");

  return (
    <div className="space-y-4">
      <div className="text-center">
        <Balance amount={friend.net} className="text-2xl" />
        <p className="mt-1 text-sm text-muted-foreground">
          {Math.round(friend.net) === 0
            ? "You're all square"
            : friend.net > 0
              ? `${friend.name} owes you`
              : `You owe ${friend.name}`}
        </p>
      </div>
      <div className="card divide-y divide-border overflow-hidden">
        {friend.bills.map((b) => (
          <Link
            key={b.code}
            to="/bill/$code"
            params={{ code: b.code }}
            className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-secondary/60"
          >
            <div className="min-w-0">
              <p className="truncate font-medium">{b.restaurant}</p>
              <p className="text-sm text-muted-foreground">
                {new Date(b.createdAt).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                })}
              </p>
            </div>
            <Balance amount={b.amount} />
          </Link>
        ))}
      </div>
      {friend.net > 0 && (
        <a
          href={`https://wa.me/?text=${encodeURIComponent(reminder)}`}
          target="_blank"
          rel="noreferrer"
          className="flex h-11 w-full items-center justify-center rounded-[10px] bg-primary font-medium text-primary-foreground"
        >
          Send a reminder on WhatsApp
        </a>
      )}
    </div>
  );
}
