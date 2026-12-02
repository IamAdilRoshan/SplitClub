import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Pencil, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { MemberShell } from "@/components/app-shell";
import {
  Avatar,
  Balance,
  Button,
  EmptyState,
  PageHeader,
  SectionTitle,
  Sheet,
} from "@/components/kit";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { findUsername, HANDLE_RE, setFriend, setNickname } from "@/lib/profile";
import { useData } from "@/context/DataContext";
import { friendBalances, totals, type FriendBalance } from "@/lib/insights";
import { inr } from "@/lib/split";
import { cn } from "@/lib/utils";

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
  // Keep the key, not the object, so the sheet shows a new nickname as soon as it's saved.
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  if (!user) return null;

  const friends = friendBalances(bills, user.uid, profile?.nicknames, profile?.friends);
  const selected = friends.find((f) => f.key === selectedKey) ?? null;
  const setSelected = (f: FriendBalance | null) => setSelectedKey(f?.key ?? null);
  const { owedToMe, iOwe } = totals(friends);
  const outstanding = friends.filter((f) => Math.round(f.net) !== 0);
  const settled = friends.filter((f) => Math.round(f.net) === 0);

  return (
    <div>
      <PageHeader
        title="Friends"
        action={
          <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
            <UserPlus className="h-4 w-4" /> Add friend
          </Button>
        }
      />
      {!ready ? (
        <div className="card h-40 animate-pulse" />
      ) : friends.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No one here yet"
          body="Add friends by their @username, or by name if they're not on SplitClub. Everyone you split with shows up here too."
          action={
            <Button onClick={() => setAdding(true)}>
              <UserPlus className="h-4 w-4" /> Add friend
            </Button>
          }
        />
      ) : (
        <div className="space-y-7">
          <p className="px-1 text-sm text-muted-foreground">
            <span className="num font-medium text-primary">{inr(owedToMe)}</span> to collect
            <span className="mx-2 text-border">·</span>
            <span className={cn("num font-medium", Math.round(iOwe) > 0 && "text-destructive")}>
              {inr(iOwe)}
            </span>{" "}
            to pay
          </p>
          {outstanding.length > 0 && (
            <section>
              <SectionTitle>Waiting on money</SectionTitle>
              <div className="grid grid-cols-3 gap-2.5">
                {outstanding.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setSelected(f)}
                    className="card press flex flex-col items-center px-2 pb-3 pt-4 text-center hover:border-input"
                  >
                    <Avatar name={f.name} size={44} />
                    <span className="mt-2 w-full truncate text-sm font-medium">{f.name}</span>
                    <Balance amount={f.net} className="text-sm" />
                  </button>
                ))}
              </div>
            </section>
          )}
          {settled.length > 0 && (
            <section>
              <SectionTitle>All square · {settled.length}</SectionTitle>
              {/* No amounts to show here, so just faces: no cards, no rows. */}
              <div className="grid grid-cols-4 gap-y-4">
                {settled.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setSelected(f)}
                    className="press flex flex-col items-center text-center"
                  >
                    <Avatar name={f.name} size={44} />
                    <span className="mt-1.5 w-full truncate px-1 text-xs text-muted-foreground">
                      {f.name === f.realName ? f.name.split(" ")[0] : f.name}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      <Sheet
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ""}
      >
        {selected && (
          <FriendDetail
            key={selected.key}
            friend={selected}
            uid={user.uid}
            myName={profile?.displayName ?? ""}
          />
        )}
        {selected && profile?.friends?.[selected.key] && (
          <button
            type="button"
            className="mt-4 w-full py-1 text-center text-sm text-muted-foreground hover:text-foreground"
            onClick={() => {
              void setFriend(user.uid, selected.key, null)
                .then(() => {
                  toast.success(`Removed ${selected.name}`);
                  setSelected(null);
                })
                .catch((e: unknown) => toast.error(authErrorMessage(e)));
            }}
          >
            Remove from friends
          </button>
        )}
      </Sheet>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a friend">
        <AddFriend
          uid={user.uid}
          existing={new Set(friends.map((f) => f.key))}
          onDone={() => setAdding(false)}
        />
      </Sheet>
    </div>
  );
}

/**
 * "@ravi" finds a SplitClub account by username; a plain name is saved for friends who
 * aren't on SplitClub.
 */
function AddFriend({
  uid,
  existing,
  onDone,
}: {
  uid: string;
  existing: Set<string>;
  onDone: () => void;
}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = value.trim();
    if (!raw) return;
    const handle = raw.replace(/^@/, "").toLowerCase();
    setBusy(true);
    try {
      // Only "@…" searches accounts, so typing "Ravi" never adds a stranger called @ravi.
      const found =
        raw.startsWith("@") && HANDLE_RE.test(handle) ? await findUsername(handle) : null;
      if (found) {
        if (found.uid === uid) return void toast.error("That's you.");
        if (existing.has(found.uid)) return void toast.error(`${found.name} is already a friend.`);
        await setFriend(uid, found.uid, { name: found.name, uid: found.uid });
        toast.success(`Added ${found.name}`);
      } else if (raw.startsWith("@")) {
        return void toast.error(`No one has the username ${raw}.`);
      } else {
        const name = raw.slice(0, 40);
        // Same key bills use for people without the app, so they stay one person.
        const key = `n_${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
        if (existing.has(key)) return void toast.error(`${name} is already a friend.`);
        await setFriend(uid, key, { name });
        toast.success(`Added ${name} (not on SplitClub)`);
      }
      setValue("");
      onDone();
    } catch (err) {
      toast.error(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={add} className="space-y-3">
      <label className="label" htmlFor="friend">
        Username or name
      </label>
      <input
        id="friend"
        autoFocus
        autoCapitalize="none"
        autoCorrect="off"
        className="field"
        maxLength={40}
        placeholder="@ravi, or Ravi"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <p className="text-sm text-muted-foreground">
        Friends on SplitClub see bills you split with them in their own app.
      </p>
      <Button type="submit" block loading={busy} disabled={!value.trim()}>
        Add friend
      </Button>
    </form>
  );
}

/** A private label for this friend. Shown everywhere in my app; they never see it. */
function Nickname({ friend, uid }: { friend: FriendBalance; uid: string }) {
  const has = friend.name !== friend.realName;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(has ? friend.name : "");
  const [saving, setSaving] = useState(false);

  const save = async (next: string) => {
    setSaving(true);
    try {
      await setNickname(uid, friend.key, next);
      setEditing(false);
      toast.success(next.trim() ? "Nickname saved" : "Nickname removed");
    } catch (e) {
      toast.error(authErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="flex w-full items-center gap-3 rounded-[14px] bg-secondary/60 px-3 py-2.5 text-left text-sm hover:bg-secondary"
      >
        <Pencil className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">
          {has ? (
            <>
              Real name <span className="font-medium">{friend.realName}</span>
            </>
          ) : (
            <span className="text-muted-foreground">
              Give {friend.realName.split(" ")[0]} a nickname
            </span>
          )}
        </span>
        <span className="text-xs text-muted-foreground">Only you see it</span>
      </button>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save(value);
      }}
      className="flex items-center gap-2 animate-in fade-in duration-200"
    >
      <input
        autoFocus
        aria-label={`Nickname for ${friend.realName}`}
        className="field flex-1"
        maxLength={30}
        placeholder={`e.g. ${friend.realName.split(" ")[0]} Bhai`}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <Button type="submit" size="sm" loading={saving}>
        Save
      </Button>
      {has && (
        <Button type="button" variant="ghost" size="sm" onClick={() => void save("")}>
          Remove
        </Button>
      )}
    </form>
  );
}

function FriendBills({ bills }: { bills: FriendBalance["bills"] }) {
  return (
    <div className="divide-y divide-border border-y border-border">
      {[...bills]
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((b) => (
          <Link
            key={b.code}
            to="/bill/$code"
            params={{ code: b.code }}
            className="flex items-center justify-between gap-3 px-1 py-3"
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
  );
}

function FriendDetail({
  friend,
  uid,
  myName,
}: {
  friend: FriendBalance;
  uid: string;
  myName: string;
}) {
  const unpaid = friend.bills.filter((b) => Math.round(b.amount) !== 0);
  const done = friend.bills.filter((b) => Math.round(b.amount) === 0);
  const [showDone, setShowDone] = useState(unpaid.length === 0 && done.length <= 3);
  // The reminder goes to them, so it uses their own name, not my nickname for them.
  const reminder = [
    `Hi ${friend.realName.split(" ")[0]}! Quick reminder from ${myName || "SplitClub"}:`,
    ...unpaid.filter((b) => b.amount > 0).map((b) => `• ${b.restaurant}: ${inr(b.amount)}`),
    `Total ${inr(friend.net)}. You can pay from the bill link — thanks!`,
  ].join("\n");

  return (
    <div className="space-y-4">
      <Nickname friend={friend} uid={uid} />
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
      {/* Unpaid bills up front; the settled history stays folded away until asked for. */}
      {unpaid.length > 0 && <FriendBills bills={unpaid} />}
      {done.length > 0 &&
        (showDone ? (
          <FriendBills bills={done} />
        ) : (
          <button
            type="button"
            onClick={() => setShowDone(true)}
            className="w-full py-1 text-center text-sm text-muted-foreground hover:text-foreground"
          >
            {done.length} settled {done.length === 1 ? "bill" : "bills"} together · Show
          </button>
        ))}
      {friend.net > 0 && (
        <a
          href={`https://wa.me/?text=${encodeURIComponent(reminder)}`}
          target="_blank"
          rel="noreferrer"
          className="press flex h-11 w-full items-center justify-center rounded-full bg-button font-semibold text-primary-foreground hover:bg-button/90"
        >
          Send a reminder on WhatsApp
        </a>
      )}
    </div>
  );
}
