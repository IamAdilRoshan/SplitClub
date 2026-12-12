import { fail } from "@/lib/fail";
import { useRef, useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AtSign,
  Camera,
  ChevronRight,
  Download,
  FileUp,
  Fingerprint,
  Hash,
  IndianRupee,
  Info,
  LogOut,
  Mail,
  Palette,
  Send,
  Shield,
  Smile,
  Trash2,
  User,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { MemberShell } from "@/components/app-shell";
import { HowItWorks } from "@/components/how-it-works";
import { Button, InstallHint, PageHeader, SectionTitle, Segmented, Sheet } from "@/components/kit";
import { AvatarCropper } from "@/components/avatar-cropper";
import { AvatarMaker } from "@/components/avatar-maker";
import { FaceFlip } from "@/components/face-flip";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { deleteAccount } from "@/lib/account";
import { avatarSrc, codeOf } from "@/lib/avatar";
import { publishFace, useSharedFace } from "@/lib/faces";
import { inviteFriends } from "@/lib/invite";
import { lockOn, saveLock, ScreenLock } from "@/lib/lock";
import {
  claimUsername,
  DEFAULT_BUDGET,
  handleChangesLeft,
  pickPhotoNative,
  syncHandleName,
} from "@/lib/profile";
import { inr, isUpi } from "@/lib/split";
import { setThemePref, useTheme } from "@/lib/theme";
import { cn, textZoom } from "@/lib/utils";

export const Route = createFileRoute("/profile")({
  head: () => ({ meta: [{ title: "Profile — SplitClub" }] }),
  component: () => (
    <MemberShell back="/">
      <ProfilePage />
    </MemberShell>
  ),
});

function ProfilePage() {
  const { user, profile, signOut } = useAuth();
  const { pref } = useTheme();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [about, setAbout] = useState<"how" | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [version, setVersion] = useState<string | null>(null);
  if (!user) return null;
  if (Capacitor.isNativePlatform() && version === null)
    void App.getInfo().then((i) => setVersion(i.version));
  const budget = profile?.monthlyBudget || DEFAULT_BUDGET;

  return (
    <div className="space-y-6">
      <PageHeader title="Profile" back="/" />
      <Faces />

      {/* The two things that change what the app does with money, as colour blocks. */}
      <div className="flex flex-wrap gap-2.5">
        <Block
          tone="pop-lime"
          icon={Wallet}
          label="Your UPI ID"
          value={profile?.upi || "Add it"}
          onClick={() => setEditing(true)}
        />
        <Block
          tone="pop-orange"
          icon={IndianRupee}
          label="Monthly budget"
          value={inr(budget)}
          onClick={() => setEditing(true)}
          big
        />
      </div>

      <Group title="Account">
        <Row
          icon={User}
          tone="var(--c-lav)"
          label="Name"
          value={profile?.displayName}
          onClick={() => setEditing(true)}
        />
        {profile?.username && (
          <Row
            icon={AtSign}
            tone="var(--c-blue)"
            label="Username"
            value={`@${profile.username}`}
            onClick={() => setRenaming(true)}
          />
        )}
        {user.email && <Row icon={Mail} tone="var(--c-lime)" label="Email" value={user.email} />}
      </Group>

      <Group title="Settings">
        <div className="flex min-h-14 flex-wrap items-center justify-end gap-3 px-3 py-2">
          <Tile icon={Palette} tone="#5fe0cf" />
          <span className="flex-1 font-medium">Theme</span>
          <Segmented
            value={pref}
            onChange={setThemePref}
            options={[
              { value: "system", label: "Auto" },
              { value: "dark", label: "Dark" },
              { value: "light", label: "Light" },
            ]}
          />
        </div>
        {Capacitor.isNativePlatform() && <LockSetting />}
      </Group>

      <InstallHint />

      <div className="flex flex-wrap gap-2.5">
        <Block
          tone="pop-lav"
          icon={Send}
          label="Invite friends"
          onClick={() => void inviteFriends()}
        />
        <Block tone="pop-blue" icon={Hash} label="Join a bill" to="/join" />
        <Block tone="pop-blue" icon={Download} label="Export spending" to="/stats" />
        <Block tone="pop-lav" icon={FileUp} label="Import a statement" to="/import" />
      </div>

      <Group title="Help">
        <Row
          icon={Info}
          tone="#5fe0cf"
          label="How splitting works"
          onClick={() => setAbout("how")}
        />
        <Row icon={Shield} tone="var(--c-lav)" label="Privacy policy" to="/privacy" />
      </Group>

      <Button
        variant="secondary"
        block
        onClick={() => {
          void signOut().catch((e: unknown) => toast.error(authErrorMessage(e)));
        }}
      >
        <LogOut className="h-4 w-4" /> Sign out
      </Button>
      <button
        type="button"
        onClick={() => setRemoving(true)}
        className="mx-auto flex min-h-12 items-center gap-1.5 text-sm font-semibold text-destructive"
      >
        <Trash2 className="h-4 w-4" /> Delete account
      </button>
      <p className="text-center text-xs text-muted-foreground">
        SplitClub{version ? ` ${version}` : " on the web"}
      </p>

      <Sheet open={removing} onClose={() => setRemoving(false)} title="Delete account?">
        <DeleteAccount word={profile?.username || "delete"} />
      </Sheet>
      <Sheet open={renaming} onClose={() => setRenaming(false)} title="Change username">
        <Username onDone={() => setRenaming(false)} />
      </Sheet>
      <Sheet open={editing} onClose={() => setEditing(false)} title="Your details">
        <Details onDone={() => setEditing(false)} />
      </Sheet>
      <Sheet open={about === "how"} onClose={() => setAbout(null)} title="How splitting works">
        <HowItWorks />
      </Sheet>
    </div>
  );
}

/** Android app only. Changing it either way asks for the phone’s lock first. */
function LockSetting() {
  const [on, setOn] = useState(lockOn);
  const busy = useRef(false);

  const change = async (value: "off" | "on") => {
    const want = value === "on";
    if (want === on || busy.current) return;
    busy.current = true;
    try {
      if ((await ScreenLock.secure()).secure) await ScreenLock.unlock();
      else if (want) return void toast.error("Set a screen lock in your phone’s settings first.");
      saveLock(want);
      setOn(want);
    } catch {
      toast.error("App lock not changed. Try again.");
    } finally {
      busy.current = false;
    }
  };

  return (
    <div className="flex min-h-14 flex-wrap items-center justify-end gap-3 px-3 py-2">
      <Tile icon={Fingerprint} tone="var(--c-blue)" />
      <span className="flex-1 font-medium">
        App lock
        <span className="block text-xs font-normal text-muted-foreground">
          Fingerprint or phone passcode
        </span>
      </span>
      <Segmented
        value={on ? "on" : "off"}
        onChange={(v) => void change(v)}
        options={[
          { value: "off", label: "Off" },
          { value: "on", label: "On" },
        ]}
      />
    </div>
  );
}

/** My photo and my cartoon avatar, the two sides of one circle. Friends see both. */
function Faces() {
  const { user, profile, updateProfile } = useAuth();
  const face = useSharedFace(user?.uid);
  const shared = face?.look;
  // Older saves kept the avatar where the photo goes.
  const legacy = codeOf(profile?.avatar);
  const look = shared ?? legacy;
  const photo = legacy ? undefined : profile?.avatar || undefined;
  const [turns, setTurns] = useState(0);
  const at = Math.abs(turns) % 2;
  const [making, setMaking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const run = async (job: () => Promise<void>) => {
    setSaving(true);
    try {
      await job();
    } catch (e) {
      toast.error(authErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };
  const closeCropper = () => {
    if (cropSrc?.startsWith("blob:")) URL.revokeObjectURL(cropSrc);
    setCropSrc(null);
  };
  const choosePhoto = () => {
    if (!Capacitor.isNativePlatform()) return file.current?.click();
    void pickPhotoNative()
      .then((src) => src && setCropSrc(src))
      .catch((e: unknown) => toast.error(authErrorMessage(e)));
  };
  const saveLook = (code: string | null) =>
    run(async () => {
      if (!user) return;
      await publishFace(user.uid, { look: code });
      if (legacy) await updateProfile({ avatar: "" });
      setMaking(false);
    });

  const slides = [
    {
      key: "Photo",
      src: photo,
      empty: "No photo yet",
      icon: Camera,
      action: photo ? "Change photo" : "Add photo",
      onAction: choosePhoto,
    },
    {
      key: "Avatar",
      src: look ? avatarSrc(look) : undefined,
      empty: "No avatar yet",
      icon: Smile,
      action: look ? "Edit avatar" : "Make avatar",
      onAction: () => setMaking(true),
    },
  ];
  const initial = (profile?.displayName || "?").trim()[0]?.toUpperCase() ?? "?";

  return (
    <section className="pop pop-lav overflow-hidden pb-4 text-center">
      <div className="flex flex-col items-center gap-3 px-4 pt-5">
        <FaceFlip
          label="Turn to the other picture"
          turns={turns}
          onTurn={setTurns}
          front={<Side slide={slides[0]!} initial={initial} />}
          back={<Side slide={slides[1]!} initial={initial} />}
        />
        <Button size="sm" className="h-12" loading={saving} onClick={slides[at]!.onAction}>
          {at === 0 ? <Camera className="h-4 w-4" /> : <Smile className="h-4 w-4" />}{" "}
          {slides[at]!.action}
        </Button>
      </div>
      <div
        className="mt-3 inline-flex max-w-full flex-wrap justify-center rounded-[24px] bg-white/50 p-1"
        role="group"
      >
        {slides.map((s, i) => (
          <button
            key={s.key}
            type="button"
            aria-pressed={at === i}
            onClick={() => at !== i && setTurns(turns + 1)}
            className={cn(
              "tap relative min-h-9 rounded-full px-4 text-xs font-semibold",
              at === i && "bg-ink text-white",
            )}
          >
            {s.key}
          </button>
        ))}
      </div>
      <p className="mt-3 truncate px-4 text-xl font-bold">{profile?.displayName || "Your name"}</p>
      {/* A photo added while photos were private is only shared if its owner says so. */}
      {photo && face && face.photo !== photo ? (
        <div className="mt-1 px-4">
          <p className="text-xs">Only you can see this photo so far.</p>
          <Button
            size="sm"
            className="mt-1.5 h-12"
            loading={saving}
            onClick={() => void run(() => publishFace(user!.uid, { photo }))}
          >
            Let friends see it
          </Button>
        </div>
      ) : (
        <p className="px-4 text-xs">Friends see your photo and avatar. Swipe the circle.</p>
      )}
      {photo && at === 0 && (
        <button
          type="button"
          onClick={() =>
            void run(async () => {
              await publishFace(user!.uid, { photo: null });
              await updateProfile({ avatar: "" });
            })
          }
          className="mt-1 inline-flex min-h-12 items-center gap-1 text-xs font-semibold underline"
        >
          <Trash2 className="h-3.5 w-3.5" /> Remove photo
        </button>
      )}
      <input
        ref={file}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) setCropSrc(URL.createObjectURL(f));
        }}
      />
      <Sheet open={cropSrc !== null} onClose={closeCropper} title="Profile photo">
        {cropSrc && (
          <AvatarCropper
            src={cropSrc}
            saving={saving}
            onCancel={closeCropper}
            onSave={(avatar) =>
              void run(async () => {
                // Keep a legacy avatar safe before the photo takes its place.
                if (user && legacy && !shared) await publishFace(user.uid, { look: legacy });
                await updateProfile({ avatar });
                if (user) await publishFace(user.uid, { photo: avatar });
                closeCropper();
              })
            }
          />
        )}
      </Sheet>
      <Sheet open={making} onClose={() => setMaking(false)} title="Your avatar">
        <AvatarMaker code={look} saving={saving} onSave={(code) => void saveLook(code)} />
      </Sheet>
    </section>
  );
}

function Side({
  slide,
  initial,
}: {
  slide: { key: string; src: string | undefined };
  initial: string;
}) {
  return slide.src ? (
    <img src={slide.src} alt={slide.key} className="h-full w-full object-cover" draggable={false} />
  ) : (
    <span className="flex h-full w-full items-center justify-center text-5xl font-bold">
      {initial}
    </span>
  );
}

/** Says exactly what goes and what stays, and asks them to type their username. */
function DeleteAccount({ word }: { word: string }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = typed.trim().replace(/^@/, "").toLowerCase() === word;

  const remove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    try {
      await deleteAccount();
    } catch (err) {
      toast.error(authErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={remove} className="space-y-3">
      <div className="pop pop-pink p-4 text-sm">
        <p className="font-bold">Removed for good</p>
        <p>
          Your profile, username, UPI ID, expenses, photo, avatar, friends, and bills only you are
          on.
        </p>
      </div>
      <div className="pop pop-blue p-4 text-sm">
        <p className="font-bold">Stays</p>
        <p>
          Bills shared with other people, with your name and what you chose. They may still need
          them to settle up. Bills you made with others can’t be changed or marked paid after this,
          so delete them first if you want them gone.
        </p>
      </div>
      <label className="label" htmlFor="confirm-delete">
        Type <b>{word}</b> to confirm
      </label>
      <input
        id="confirm-delete"
        className="field"
        autoCapitalize="none"
        autoCorrect="off"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
      />
      <Button type="submit" variant="danger" block loading={busy} disabled={!ready}>
        Delete my account
      </Button>
    </form>
  );
}

function Username({ onDone }: { onDone: () => void }) {
  const { user, profile } = useAuth();
  const [value, setValue] = useState(profile?.username ?? "");
  const [saving, setSaving] = useState(false);
  const left = handleChangesLeft(profile);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await claimUsername(user!.uid, value, {});
      toast.success(`You’re @${value} now`);
      onDone();
    } catch (err) {
      toast.error(authErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-3">
      <label className="label" htmlFor="p-handle">
        Username
      </label>
      <input
        id="p-handle"
        className="field"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        maxLength={20}
        value={value}
        disabled={left === 0}
        onChange={(e) => setValue(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
      />
      <p className="text-sm text-muted-foreground">
        {left === 0
          ? "No changes left this month."
          : `${left} ${left === 1 ? "change" : "changes"} left this month. Your old one becomes free.`}
      </p>
      <Button
        type="submit"
        block
        loading={saving}
        disabled={left === 0 || value.length < 3 || value === profile?.username}
      >
        Change username
      </Button>
    </form>
  );
}

/** Name, UPI ID and budget, edited together. */
function Details({ onDone }: { onDone: () => void }) {
  const { profile, updateProfile } = useAuth();
  const [name, setName] = useState(profile?.displayName ?? "");
  const [upi, setUpi] = useState(profile?.upi ?? "");
  const [budget, setBudget] = useState(String(profile?.monthlyBudget || DEFAULT_BUDGET));
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return void fail("p-name", "Add your name.");
    if (upi.trim() && !isUpi(upi))
      return void fail("p-upi", "Enter a valid UPI ID, like name@okhdfcbank.");
    if (!(Number(budget) > 0)) return void fail("p-budget", "Set a monthly budget above zero.");
    setSaving(true);
    try {
      await updateProfile({
        displayName: name.trim().slice(0, 40),
        upi: upi.trim(),
        monthlyBudget: Math.round(Number(budget)),
      });
      if (profile?.username) void syncHandleName(profile.username, name).catch(() => {});
      toast.success("Saved");
      onDone();
    } catch (err) {
      toast.error(authErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <div>
        <label className="label" htmlFor="p-name">
          Name
        </label>
        <input
          id="p-name"
          className="field"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div>
        <label className="label" htmlFor="p-upi">
          UPI ID
        </label>
        <input
          id="p-upi"
          className="field"
          placeholder="name@okhdfcbank"
          autoCapitalize="none"
          autoCorrect="off"
          value={upi}
          onChange={(e) => setUpi(e.target.value)}
        />
        <p className="mt-1.5 text-sm text-muted-foreground">Friends pay you here.</p>
      </div>
      <div>
        <label className="label" htmlFor="p-budget">
          Monthly budget (₹)
        </label>
        <input
          id="p-budget"
          className="field num"
          inputMode="numeric"
          value={budget}
          onChange={(e) => setBudget(e.target.value.replace(/[^0-9]/g, ""))}
        />
      </div>
      <Button type="submit" block loading={saving}>
        Save changes
      </Button>
    </form>
  );
}

/** A setting or shortcut as a colour block; two sit side by side, one when text is large. */
function Block({
  tone,
  icon: Icon,
  label,
  value,
  to,
  onClick,
  big,
}: {
  tone: string;
  icon: typeof User;
  label: string;
  value?: string;
  to?: "/join" | "/stats" | "/import";
  onClick?: () => void;
  big?: boolean;
}) {
  const body = (
    <>
      <span
        className="flex h-10 w-10 items-center justify-center rounded-full bg-ink text-white"
        aria-hidden
      >
        <Icon className="h-[18px] w-[18px]" />
      </span>
      {value === undefined ? (
        <span className="font-semibold leading-tight">{label}</span>
      ) : (
        <span>
          <span className="block text-xs font-medium">{label}</span>
          <span
            className={cn(
              "num block font-bold leading-tight [overflow-wrap:anywhere]",
              big ? "text-title" : "text-sm",
            )}
          >
            {value}
          </span>
        </span>
      )}
    </>
  );
  const look = cn(
    "pop press flex flex-1 flex-col justify-between gap-3 !rounded-[22px] p-4 text-left",
    tone,
  );
  // Half the row each, until the phone's text size needs the whole row.
  const style = { minWidth: `min(100%, ${9 * textZoom()}em)` };
  return to ? (
    <Link to={to} className={look} style={style}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={look} style={style}>
      {body}
    </button>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <div className="overflow-hidden rounded-[24px] bg-card py-1">{children}</div>
    </section>
  );
}

function Tile({ icon: Icon, tone }: { icon: typeof User; tone: string }) {
  return (
    <span
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] text-ink"
      style={{ background: tone }}
      aria-hidden
    >
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}

/** One setting: a link, a button, or just a fact. */
function Row({
  icon,
  tone,
  label,
  value,
  to,
  onClick,
}: {
  icon: typeof User;
  tone: string;
  label: string;
  value?: string | undefined;
  to?: "/join" | "/stats" | "/privacy" | "/import";
  onClick?: () => void;
}) {
  const body = (
    <>
      <Tile icon={icon} tone={tone} />
      {/* The value drops under the label when both don’t fit; money is never cut. */}
      <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3">
        <span className="font-medium">{label}</span>
        <span className="ml-auto min-w-0 text-right text-sm text-muted-foreground [overflow-wrap:anywhere]">
          {value}
        </span>
      </span>
      {(to || onClick) && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
    </>
  );
  const row = "flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left";
  if (to)
    return (
      <Link to={to} className={cn(row, "press")}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cn(row, "press")}>
        {body}
      </button>
    );
  return <div className={row}>{body}</div>;
}
