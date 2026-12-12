import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { MemberShell } from "@/components/app-shell";
import { Avatar, Balance, Button, EmptyState, PageHeader, SectionTitle } from "@/components/kit";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { friendBalances, type FriendBalance } from "@/lib/insights";
import { Remind } from "@/components/remind";
import { FaceFlip } from "@/components/face-flip";
import { avatarSrc } from "@/lib/avatar";
import { useSharedFace } from "@/lib/faces";
import { setFriend, setNickname } from "@/lib/profile";
import { breakdown, inr, r2 } from "@/lib/split";
import { cn, textZoom } from "@/lib/utils";

export const Route = createFileRoute("/friends_/$key")({
  head: () => ({ meta: [{ title: "Friend — SplitClub" }] }),
  component: () => (
    <MemberShell back="/friends">
      <FriendPage />
    </MemberShell>
  ),
});

/** One friend: who they are to me, what is open between us, and everything we’ve split. */
function FriendPage() {
  const { key } = Route.useParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { bills, ready, trips } = useData();
  if (!user) return null;
  const friend = friendBalances(bills, user.uid, profile?.nicknames, profile?.friends, trips).find(
    (f) => f.key === key,
  );
  if (!friend)
    return (
      <div>
        <PageHeader title="Friend" back="/friends" />
        {ready ? (
          <EmptyState icon={null} title="Not in your friends" body="They may have been removed." />
        ) : (
          <div className="card h-64 animate-pulse" />
        )}
      </div>
    );

  const net = r2(friend.net);
  const unpaid = friend.bills.filter((b) => r2(b.amount) !== 0);
  const toPay = unpaid.filter((b) => b.amount < 0);
  const done = friend.bills.filter((b) => r2(b.amount) === 0);
  const together = new Set(friend.bills.map((b) => b.code));
  const splitTotal = bills
    .filter((b) => together.has(b.code) || (b.trip && together.has(b.trip)))
    .reduce((s, b) => s + breakdown(b).grandTotal, 0);
  const main =
    "press flex h-12 w-full items-center justify-center rounded-full bg-button font-semibold text-primary-foreground";

  return (
    <div className="space-y-4">
      <PageHeader title="" back="/friends" />
      <section
        className={cn(
          "pop !mt-0 flex flex-col items-center p-5 text-center",
          net > 0 ? "pop-lime" : net < 0 ? "pop-orange" : "pop-lav",
        )}
      >
        <Picture name={friend.name} uid={friend.key} />
        <Nickname friend={friend} uid={user.uid} />
        <p className="mt-3 text-sm">{net === 0 ? "All clear" : net > 0 ? "owes you" : "you owe"}</p>
        {net !== 0 && <p className="num text-4xl font-bold">{inr(Math.abs(net))}</p>}
      </section>

      {net > 0 && <Remind friend={friend} />}
      {/* The only unpaid bill is mine to pay: go straight there. Otherwise each row has its own. */}
      {unpaid.length === 1 && toPay.length === 1 && !unpaid[0]!.trip && (
        <Link to="/bill/$code" params={{ code: toPay[0]!.code }} className={main}>
          Pay {inr(-toPay[0]!.amount)}
        </Link>
      )}

      <div className="flex flex-wrap gap-2.5 [&>*]:flex-1 [&>*]:basis-32">
        <div className="pop pop-blue p-4">
          <p className="num text-title font-bold leading-tight">{together.size}</p>
          <p className="text-xs">{together.size === 1 ? "bill" : "bills"} together</p>
        </div>
        <div className="pop pop-lav p-4 [container-type:inline-size]">
          {/* Sized to the block, so a crore stays on one line. */}
          <p
            className="num whitespace-nowrap text-title font-bold leading-tight"
            style={{
              fontSize: `min(1.625rem, ${(165 / inr(splitTotal).length / textZoom()).toFixed(2)}cqw)`,
            }}
          >
            {inr(splitTotal)}
          </p>
          <p className="text-xs">split between everyone</p>
        </div>
      </div>

      {unpaid.length > 0 && (
        <section>
          <SectionTitle>Open between you</SectionTitle>
          <FriendBills bills={unpaid} />
        </section>
      )}
      {done.length > 0 && (
        <section>
          <SectionTitle>History</SectionTitle>
          <FriendBills bills={done} />
        </section>
      )}

      {profile?.friends?.[friend.key] && (
        <Button
          variant="ghost"
          block
          onClick={() => {
            const was = profile.friends![friend.key]!;
            const failed = (e: unknown) => toast.error(authErrorMessage(e));
            void setFriend(user.uid, friend.key, null)
              .then(() => {
                toast.success(`Removed ${friend.name}`, {
                  duration: Infinity,
                  closeButton: true,
                  action: {
                    label: "Undo",
                    onClick: () => void setFriend(user.uid, friend.key, was).catch(failed),
                  },
                });
                void navigate({ to: "/friends" });
              })
              .catch(failed);
          }}
        >
          Remove from friends
        </Button>
      )}
    </div>
  );
}

/** Their picture. With both a photo and an avatar, the circle turns over between them. */
function Picture({ name, uid }: { name: string; uid: string }) {
  const face = useSharedFace(uid);
  const [turns, setTurns] = useState(0);
  if (!face?.photo || !face.look)
    return (
      <span className="rounded-full bg-white ring-4 ring-ink">
        <Avatar name={name} uid={uid} size={112} />
      </span>
    );
  return (
    <>
      <FaceFlip
        size={112}
        label={`Turn ${name}’s picture`}
        turns={turns}
        onTurn={setTurns}
        front={<img src={face.photo} alt="Photo" className="h-full w-full object-cover" />}
        back={
          <img src={avatarSrc(face.look)} alt="Avatar" className="h-full w-full object-cover" />
        }
      />
      <p className="mt-2 text-xs">Swipe the picture</p>
    </>
  );
}

/** Their name with a pen beside it. A nickname takes the top line; their own name sits under it. */
function Nickname({ friend, uid }: { friend: FriendBalance; uid: string }) {
  const has = friend.name !== friend.realName;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setNickname(uid, friend.key, value);
      setEditing(false);
      toast.success(value.trim() ? "Nickname saved" : "Nickname removed");
    } catch (err) {
      toast.error(authErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (editing)
    return (
      <form onSubmit={save} className="mt-3 w-full space-y-1.5">
        <div className="flex gap-2">
          <input
            autoFocus
            aria-label={`Nickname for ${friend.realName}`}
            className="field min-w-0 flex-1"
            maxLength={30}
            placeholder="Nickname"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <Button type="submit" loading={saving}>
            Save
          </Button>
        </div>
        <p className="text-xs">Only you see it. {friend.realName} is their own name.</p>
      </form>
    );

  return (
    <>
      <div className="mt-3 flex max-w-full items-center justify-center gap-1 pl-11">
        <h1 className="min-w-0 break-words text-center text-2xl font-bold">{friend.name}</h1>
        <button
          type="button"
          aria-label="Change nickname"
          onClick={() => {
            setValue(has ? friend.name : "");
            setEditing(true);
          }}
          className="press flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
        >
          <Pencil className="h-4 w-4" />
        </button>
      </div>
      {has && <p className="-mt-1.5 text-sm">{friend.realName}</p>}
    </>
  );
}

function FriendBills({ bills }: { bills: FriendBalance["bills"] }) {
  return (
    <div className="space-y-2">
      {[...bills]
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((b) => (
          <Link
            key={b.code}
            to={b.trip ? "/trips/$code" : "/bill/$code"}
            params={{ code: b.code }}
            className="press flex flex-wrap items-center gap-3 rounded-[22px] bg-card px-4 py-3"
          >
            <span className="max-w-full flex-1">
              <span className="block break-words font-medium">{b.restaurant}</span>
              <span className="block text-xs text-muted-foreground">
                {new Date(b.createdAt).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                })}
              </span>
            </span>
            {b.amount < 0 ? (
              <span className="num rounded-full bg-[var(--c-orange)] px-4 py-2 text-sm font-semibold text-ink">
                Pay {inr(-b.amount)}
              </span>
            ) : (
              <Balance amount={b.amount} />
            )}
          </Link>
        ))}
    </div>
  );
}
