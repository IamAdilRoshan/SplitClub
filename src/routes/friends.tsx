import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Send, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { MemberShell } from "@/components/app-shell";
import {
  Avatar,
  Button,
  buttonClass,
  EmptyState,
  PageHeader,
  SectionTitle,
  Sheet,
} from "@/components/kit";
import { MoneyLine } from "@/components/money-line";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { friendBalances, totals, type FriendBalance } from "@/lib/insights";
import { inviteFriends } from "@/lib/invite";
import {
  acceptRequest,
  dropRequest,
  sendRequest,
  type FriendRequest,
  requestFrom,
} from "@/lib/friends";
import { findUsername, HANDLE_RE } from "@/lib/profile";
import { inr, r2 } from "@/lib/split";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/friends")({
  head: () => ({ meta: [{ title: "People — SplitClub" }] }),
  component: () => (
    <MemberShell>
      <Friends />
    </MemberShell>
  ),
});

function Friends() {
  const { user, profile } = useAuth();
  const { bills, ready, incoming, outgoing, trips } = useData();
  const [adding, setAdding] = useState(false);
  if (!user) return null;

  const friends = friendBalances(bills, user.uid, profile?.nicknames, profile?.friends, trips);
  const { owedToMe, iOwe } = totals(friends);
  const outstanding = friends.filter((f) => r2(f.net) !== 0);
  const [first, ...alsoOwe] = outstanding.filter((f) => f.net < 0).sort((x, y) => x.net - y.net);
  const owesMe = outstanding.filter((f) => f.net > 0).sort((x, y) => y.net - x.net);
  const settled = friends.filter((f) => r2(f.net) === 0);

  return (
    <div>
      <PageHeader
        title="People"
        action={
          <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
            <UserPlus className="h-4 w-4" /> Add friend
          </Button>
        }
      />
      <Requests
        incoming={incoming}
        outgoing={outgoing}
        myName={profile?.displayName ?? "A friend"}
      />
      {!ready ? (
        <div className="card h-40 animate-pulse" />
      ) : friends.length === 0 ? (
        <EmptyState
          icon="love"
          title="No one here yet"
          body="Add friends by their @username, or send them an invite. Everyone you split with shows up here too."
          action={
            <Button onClick={() => setAdding(true)}>
              <UserPlus className="h-4 w-4" /> Add friend
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          <MoneyLine owedToMe={owedToMe} iOwe={iOwe} />
          {first && (
            <section>
              <SectionTitle>Pay first</SectionTitle>
              <Link
                to="/friends/$key"
                params={{ key: first.key }}
                className="pop pop-orange press flex flex-wrap items-center gap-3 p-4"
              >
                <span className="rounded-full bg-white ring-[3px] ring-ink">
                  <Avatar name={first.name} uid={first.key} size={56} />
                </span>
                <span className="min-w-[7rem] flex-1">
                  <span className="block break-words text-sm">You owe {first.name}</span>
                  <span className="num block text-display font-bold leading-tight">
                    {inr(-first.net)}
                  </span>
                </span>
                <span className={cn(buttonClass("primary"), "ml-auto")}>Pay</span>
              </Link>
            </section>
          )}
          <Rows title="You also owe" friends={alsoOwe} />
          <Rows title="They owe you" friends={owesMe} />
          {settled.length > 0 && (
            <section>
              <SectionTitle>All clear · {settled.length}</SectionTitle>
              {/* No amounts to show here, so just faces: no cards, no rows. */}
              <div className="flex flex-wrap gap-y-4 [&>*]:min-w-[25%] [&>*]:flex-1 [&>*]:max-w-[50%]">
                {settled.map((f) => (
                  <Link
                    key={f.key}
                    to="/friends/$key"
                    params={{ key: f.key }}
                    className="press flex flex-col items-center text-center"
                  >
                    <Avatar name={f.name} uid={f.key} size={56} />
                    <span className="mt-1.5 line-clamp-2 w-full break-words px-1 text-xs text-muted-foreground">
                      {f.name === f.realName ? f.name.split(" ")[0] : f.name}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a friend">
        <AddFriend
          uid={user.uid}
          myName={profile?.displayName ?? "A friend"}
          myHandle={profile?.username}
          incoming={incoming}
          outgoing={outgoing}
          existing={new Set(Object.keys(profile?.friends ?? {}))}
          onDone={() => setAdding(false)}
        />
      </Sheet>
    </div>
  );
}

/** One quiet row each; only the amount has colour. */
function Rows({ title, friends }: { title: string; friends: FriendBalance[] }) {
  if (friends.length === 0) return null;
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <ul className="space-y-2">
        {friends.map((f) => (
          <li key={f.key}>
            <Link
              to="/friends/$key"
              params={{ key: f.key }}
              className="press flex flex-wrap items-center gap-3 rounded-[22px] bg-card p-3"
            >
              <Avatar name={f.name} uid={f.key} size={48} />
              <span className="min-w-[6rem] flex-1 break-words font-semibold">{f.name}</span>
              <span
                className={cn(
                  "num ml-auto shrink-0 rounded-full px-4 py-2 text-sm font-semibold text-ink",
                  f.net < 0 ? "bg-[var(--c-orange)]" : "bg-[var(--c-lime)]",
                )}
              >
                {f.net < 0 ? `Pay ${inr(-f.net)}` : `+${inr(f.net)}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const act = (p: Promise<unknown>, done: string) =>
  p.then(() => toast.success(done)).catch((e: unknown) => toast.error(authErrorMessage(e)));

/** People asking to be friends, and the ones I’m still waiting on. */
function Requests({
  incoming,
  outgoing,
  myName,
}: {
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
  myName: string;
}) {
  if (incoming.length + outgoing.length === 0) return null;
  return (
    <section className="mb-6 space-y-2">
      <SectionTitle>Friend requests</SectionTitle>
      {incoming.map((r) => (
        <div key={r.from} className="pop pop-lav flex flex-wrap items-center gap-3 p-3">
          <span className="rounded-full bg-white ring-2 ring-ink">
            <Avatar name={r.fromName} uid={r.from} size={44} />
          </span>
          <p className="min-w-0 flex-1">
            <span className="block break-words font-semibold">{r.fromName}</span>
            <span className="block text-xs">{requestFrom(r)} · wants to be friends</span>
          </p>
          <div className="grid w-full grid-cols-2 gap-2">
            <Button
              onClick={() =>
                void act(acceptRequest(r, myName), `You and ${r.fromName} are friends`)
              }
            >
              Accept
            </Button>
            <Button
              variant="secondary"
              onClick={() => void act(dropRequest(r), "Request declined")}
            >
              Decline
            </Button>
          </div>
        </div>
      ))}
      {outgoing.map((r) => (
        <div key={r.to} className="card flex items-center gap-3 p-3">
          <Avatar name={r.toName ?? "?"} uid={r.to} size={36} />
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">
            Waiting for {r.toName ?? "them"} to accept
          </p>
          <Button
            size="sm"
            variant="ghost"
            className="h-12"
            onClick={() => void act(dropRequest(r), "Request taken back")}
          >
            Cancel
          </Button>
        </div>
      ))}
    </section>
  );
}

/** Friends are found by username, so it is always the right person. They have to accept. */
function AddFriend({
  uid,
  myName,
  myHandle,
  incoming,
  outgoing,
  existing,
  onDone,
}: {
  uid: string;
  myName: string;
  myHandle: string | undefined;
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
  existing: Set<string>;
  onDone: () => void;
}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const handle = value.trim().replace(/^@/, "").toLowerCase();

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!HANDLE_RE.test(handle))
      return void toast.error("Usernames are 3 to 20 letters, numbers or _.");
    setBusy(true);
    try {
      const found = await findUsername(handle);
      if (!found) return void toast.error(`No one has the username @${handle}.`);
      if (found.uid === uid) return void toast.error("That’s you.");
      if (outgoing.some((r) => r.to === found.uid))
        return void toast.error(`You’ve already asked ${found.name}.`);
      const theirs = incoming.find((r) => r.from === found.uid);
      if (theirs) await acceptRequest(theirs, myName);
      else await sendRequest(uid, myName, found.uid, found.name, myHandle);
      // Friends added the old way are one-sided: the request is how they add you back.
      toast.success(
        theirs
          ? `You and ${found.name} are friends`
          : existing.has(found.uid)
            ? `Asked ${found.name} to add you back`
            : `Request sent to ${found.name}`,
      );
      setValue("");
      onDone();
    } catch (err) {
      toast.error(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={add} className="pop pop-lav space-y-3 p-4">
        <label className="block text-center text-sm" htmlFor="friend">
          Their username
        </label>
        <input
          id="friend"
          autoFocus
          autoCapitalize="none"
          autoCorrect="off"
          className="big-amount !text-2xl"
          maxLength={21}
          placeholder="@ravi"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <Button type="submit" block loading={busy} disabled={!handle}>
          Send request
        </Button>
      </form>
      <button
        type="button"
        onClick={() => void inviteFriends()}
        className="pop pop-lav press flex w-full items-center gap-3 p-4 text-left"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-white">
          <Send className="h-5 w-5" />
        </span>
        <span>
          <span className="block font-bold">Not on SplitClub yet?</span>
          <span className="block text-sm">Send them an invite link</span>
        </span>
      </button>
    </div>
  );
}
