import { useEffect, useState, type ReactNode } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { cn, textZoom } from "@/lib/utils";
import {
  ArrowLeftRight,
  Luggage,
  Home,
  Mail,
  Plus,
  ScanLine,
  ReceiptText,
  Users,
  Wallet,
} from "lucide-react";
import cameraArt from "@/assets/3d/camera.webp";
import doneArt from "@/assets/3d/done.webp";
import receiptArt from "@/assets/3d/receipt.webp";
import { canScan } from "@/lib/scan";
import { toast } from "sonner";
import {
  authErrorMessage,
  forgetPendingEmail,
  pendingEmail,
  signInTestUser,
  useAuth,
} from "@/context/AuthContext";
import { useDraft, useSavedDraft } from "@/hooks/use-draft";
import { useEmulators } from "@/lib/firebase";
import { Capacitor } from "@capacitor/core";
import { useEdgeSwipeBack } from "@/hooks/use-edge-swipe";
import { useData } from "@/context/DataContext";
import { tripNews } from "@/lib/insights";
import { AccountSetup } from "./account-setup";
import { BottomFade } from "./bottom-fade";
import { ExpenseSheet } from "./expense-sheet";
import { LoadProblem } from "./load-problem";
import { hasSeenWelcome, Welcome } from "./welcome";
import { InstallHint, Button, Sheet, Spinner } from "./kit";

// Profile lives behind the avatar and Money behind the spend card on Home; the middle slot is +.
const TABS = [
  { to: "/", label: "Home", icon: Home },
  { to: "/bills", label: "Bills", icon: ReceiptText },
  { to: "/trips", label: "Trips", icon: Luggage },
  { to: "/friends", label: "People", icon: Users },
] as const;

let lastSlot = 0;

// Same spring for the sliding bubble and the icons, so they move as one.
const FLOW = "duration-[520ms] ease-[var(--spring)]";

function TabLink({
  to,
  label,
  icon: Icon,
  active,
  dot,
}: (typeof TABS)[number] & { active: boolean; dot?: boolean }) {
  return (
    <li className="min-w-0">
      <Link
        to={to}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-[68px] flex-col items-center justify-center gap-0.5 text-xs text-[var(--nav-ink)]",
          active && "font-semibold",
        )}
      >
        {/* The current tab’s icon climbs into the bubble above the bar. */}
        <span
          className={cn("relative transition-transform", FLOW, active && "-translate-y-[19px]")}
        >
          {dot && (
            <span
              role="img"
              aria-label="something new"
              className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full bg-[var(--c-pink)]"
            />
          )}
          <Icon
            className={cn("h-5 w-5", active && "tab-wiggle")}
            strokeWidth={active ? 2.25 : 1.75}
          />
        </span>
        <span
          // Tab names grow a little with the phone’s text size, then stop: five have to fit.
          style={textZoom() > 1.15 ? { fontSize: (12 * 1.15) / textZoom() } : undefined}
          className={cn(
            "max-w-full truncate transition-transform",
            FLOW,
            active && "translate-y-[7px]",
          )}
        >
          {label}
        </span>
      </Link>
    </li>
  );
}

/** Screens that have made their entrance since the app opened. */
const entered = new Set<string>();

/**
 * Page frame for signed-in members. Pass `back` for a drill-in page: no tab bar,
 * and swiping in from the left edge goes back (to the previous page, or to `back`).
 */
export function MemberShell({ children, back }: { children: ReactNode; back?: string }) {
  const nav = !back;
  const swipe = useEdgeSwipeBack(back);
  const { configured, loading, isMember, profile, user } = useAuth();
  const { incoming, trips, seen } = useData();
  const tripsNew =
    Boolean(user) &&
    tripNews(trips, user!.uid, profile?.hiddenTrips).some((n) => n.open || n.at > seen);
  const [plusOpen, setPlusOpen] = useState(false);
  const [expenseOpen, setExpenseOpen] = useState(false);
  // Frozen at mount: a following read lets the old page’s shell start the slide while the next
  // page is still loading, so the new shell mounts already there and the notch jumps.
  const router = useRouter();
  const [path] = useState(() => router.state.location.pathname);
  // A screen rises in the first time only: replayed on every tab switch it felt like loading.
  const [fresh] = useState(() => !entered.has(path));
  useEffect(() => void entered.add(path), [path]);
  // Slot 2 is the + button; -1 means no tab is current (e.g. Profile), so no notch.
  const tab = TABS.findIndex((t) => (t.to === "/" ? path === "/" : path.startsWith(t.to)));
  const target = tab < 0 ? -1 : tab < 2 ? tab : tab + 1;
  // Each route mounts its own shell, so start at the previous tab and slide to the new one.
  const [slot, setSlot] = useState(lastSlot);
  // Remember what was painted, not the target.
  useEffect(() => {
    lastSlot = slot;
  }, [slot]);
  useEffect(() => {
    // Two frames: the old position must be painted once, or there is nothing to animate from.
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => setSlot(target));
    });
    return () => cancelAnimationFrame(id);
  }, [target]);

  if (!configured) return <SetupNotice />;
  // The intro needn’t wait to hear who is signed in: nobody is, on a first opening.
  if (loading) return hasSeenWelcome() ? <Spinner /> : <FirstRun />;
  if (!isMember) return <FirstRun />;
  if (profile && !profile.username) return <AccountSetup />;

  // Art may hang off a card, never off the screen.
  return (
    <div className="min-h-dvh overflow-x-clip" {...swipe.handlers}>
      <main
        className={cn(
          "relative mx-auto w-full max-w-md px-4 pt-[max(0.5rem,env(safe-area-inset-top))]",
          fresh && "stagger",
          nav ? "pb-32" : "pb-12",
        )}
        style={swipe.style}
      >
        {/* Faint sage light in the top corner; decoration only. */}
        <div
          aria-hidden
          className="pointer-events-none absolute -left-24 -top-36 -z-10 h-96 w-96 rounded-full bg-[radial-gradient(closest-side,rgb(150_190_172/0.07),transparent)]"
        />
        <LoadProblem />
        {children}
      </main>
      {nav && (
        <>
          <nav
            aria-label="Main"
            className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
          >
            <BottomFade />
            <div className="relative w-full max-w-md rounded-full bg-[var(--nav)] shadow-[0_16px_32px_-12px_var(--shadow)]">
              {/* A bubble in a notch: the ring in the page colour is the bite out of the bar. Its
                  track is one tab wide and only ever moves by transform, which stays smooth while
                  the next screen is being built. */}
              <span aria-hidden className="pointer-events-none absolute inset-x-2 -top-[22px]">
                <span
                  className={cn("flex w-1/5 justify-center transition-transform", FLOW)}
                  style={{ transform: `translateX(${Math.max(0, slot) * 100}%)` }}
                >
                  <span
                    className={cn(
                      "h-[58px] w-[58px] rounded-full border-[6px] border-background bg-[var(--nav)] transition-opacity",
                      slot < 0 && "opacity-0",
                    )}
                  />
                </span>
              </span>
              <ul className="relative grid grid-cols-5 items-center px-2">
                {TABS.slice(0, 2).map((t, i) => (
                  <TabLink key={t.to} {...t} active={slot === i} />
                ))}
                <li className="flex justify-center">
                  <button
                    type="button"
                    aria-label="Scan or add"
                    data-haptic="tap"
                    onClick={() => setPlusOpen(true)}
                    className="press flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[var(--nav-ink)] text-[var(--nav)]"
                  >
                    {/* It opens a menu of several things, so a plus, not a scanner. */}
                    <Plus
                      className={cn(
                        "h-6 w-6 transition-transform",
                        FLOW,
                        plusOpen && "rotate-[135deg]",
                      )}
                      strokeWidth={2.5}
                    />
                  </button>
                </li>
                {TABS.slice(2).map((t, i) => (
                  <TabLink
                    key={t.to}
                    {...t}
                    active={slot === i + 3}
                    dot={
                      (t.to === "/friends" && incoming.length > 0) ||
                      (t.to === "/trips" && tripsNew)
                    }
                  />
                ))}
              </ul>
            </div>
          </nav>

          <Sheet open={plusOpen} onClose={() => setPlusOpen(false)} title="What next?">
            <AddMenu
              close={() => setPlusOpen(false)}
              addExpense={() => {
                setPlusOpen(false);
                setExpenseOpen(true);
              }}
            />
          </Sheet>
          <ExpenseSheet open={expenseOpen} onClose={() => setExpenseOpen(false)} />
        </>
      )}
    </div>
  );
}

/** The middle button: the big jobs as colour blocks near the thumb, the small ones under them. */
function AddMenu({ close, addExpense }: { close: () => void; addExpense: () => void }) {
  const shape = "press relative flex min-h-[92px] flex-col justify-center px-5 py-4";
  const tile = `pop ${shape}`;
  const small =
    "press flex flex-col items-center gap-1.5 rounded-[20px] bg-secondary py-3 text-compact";
  const big = (title: string, hint: string, art: string) => (
    <>
      <span className="text-lg font-semibold">{title}</span>
      <span className="pr-20 text-xs text-muted-foreground">{hint}</span>
      <img
        src={art}
        alt=""
        aria-hidden
        className="pointer-events-none absolute -top-3 right-1 h-24 w-24"
      />
    </>
  );
  return (
    <div className="space-y-2.5">
      {canScan() && (
        <>
          <Link
            to="/create"
            search={{ scan: "1" }}
            onClick={close}
            className={cn(tile, "pop-blue")}
          >
            {big("Scan the bill", "Take a photo", cameraArt)}
          </Link>
        </>
      )}
      <Link
        to="/create"
        search={{ mode: "type" }}
        onClick={close}
        className={cn(tile, canScan() ? "pop-lav" : "pop-blue")}
      >
        {big(canScan() ? "Type a bill" : "New bill", "Add the items", receiptArt)}
      </Link>
      {/* Paying a shop has its own button beside the profile picture, so Join gets the room. */}
      <Link
        to="/join"
        onClick={close}
        // With a scanner both colours are taken, so this one is a plain card.
        // Not a `pop` block then: that would re-point the card colours.
        className={canScan() ? cn(shape, "rounded-[24px] bg-secondary") : cn(tile, "pop-lav")}
      >
        {big("Join a bill", canScan() ? "Scan a code or type it" : "Type the code", doneArt)}
      </Link>
      <div className={cn("grid gap-2.5", canScan() ? "grid-cols-3" : "grid-cols-2")}>
        <Link to="/quick" onClick={close} className={small}>
          <ArrowLeftRight className="h-5 w-5" /> Quick split
        </Link>
        <button type="button" onClick={addExpense} className={small}>
          <Wallet className="h-5 w-5" /> Expense
        </button>
        {canScan() && (
          <Link to="/pay" onClick={close} className={small}>
            <ScanLine className="h-5 w-5" /> Pay shop QR
          </Link>
        )}
      </div>
    </div>
  );
}

/** Signed out: the seal’s intro the first time on this device, then sign-in. */
function FirstRun() {
  const [welcomed, setWelcomed] = useState(hasSeenWelcome);
  const [covered, setCovered] = useState(false);
  return (
    <>
      {(welcomed || covered) && <SignIn />}
      {!welcomed && <Welcome onCovered={() => setCovered(true)} onDone={() => setWelcomed(true)} />}
    </>
  );
}

export function Brand() {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[var(--c-lav)]">
        <img src="/seal/hi.webp" alt="" className="h-8 w-8 object-contain" />
      </span>
      <span className="text-base font-semibold">SplitClub</span>
    </div>
  );
}

export function SignIn({ title = "Split the bill, not the friendship." }: { title?: string }) {
  const { signInWithGoogle, sendEmailLink } = useAuth();
  const [email, setEmail] = useState(useSavedDraft<string>("signin") ?? "");
  useDraft("signin", email || null);
  const [busy, setBusy] = useState<"google" | "email" | null>(null);
  // Still "check your inbox" after they’ve been to their mail app and back.
  const [sentTo, setSentTo] = useState(pendingEmail);

  const google = async () => {
    setBusy("google");
    try {
      await signInWithGoogle();
    } catch (e) {
      toast.error(authErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const emailLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = email.trim();
    if (!value.includes("@")) {
      toast.error("Enter a valid email address.");
      return;
    }
    setBusy("email");
    try {
      await sendEmailLink(value);
      setSentTo(value);
    } catch (err) {
      toast.error(authErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col px-4 pb-8 pt-[max(1rem,env(safe-area-inset-top))]">
      <Brand />
      <section className="pop pop-lav relative mt-24 px-5 pb-6 pt-24 text-center">
        <img
          src="/seal/rich.webp"
          alt=""
          className="float pointer-events-none absolute inset-x-0 -top-24 mx-auto h-48 w-auto select-none object-contain"
        />
        <h1 className="text-display font-bold leading-tight [text-wrap:balance]">{title}</h1>
        <p className="mt-2 text-sm">Add a bill, share the code, get paid on UPI.</p>
        <div className="mt-4 flex justify-center gap-1.5 text-xs font-semibold">
          <span className="rounded-full bg-[var(--c-lime)] px-3 py-1">Split</span>
          <span className="rounded-full bg-[var(--c-orange)] px-3 py-1">Pay</span>
          <span className="rounded-full bg-[var(--c-blue)] px-3 py-1">Settle</span>
        </div>
      </section>

      <div className="mt-6 space-y-3">
        <InstallHint />
        {useEmulators && (
          <Button
            block
            onClick={() => signInTestUser().catch((e) => toast.error(authErrorMessage(e)))}
          >
            Enter as test user
          </Button>
        )}
        {sentTo ? (
          <div className="card p-5 text-center">
            <Mail className="mx-auto h-6 w-6 text-primary" />
            <p className="mt-2 font-medium">Check your inbox</p>
            <p className="mt-1 text-sm text-muted-foreground">
              We sent a sign-in link to <span className="text-foreground">{sentTo}</span>. Open it
              on this device.
            </p>
            <Button
              variant="ghost"
              size="sm"
              className="mt-3"
              onClick={() => {
                forgetPendingEmail();
                setSentTo(null);
              }}
            >
              Use a different email
            </Button>
          </div>
        ) : (
          <>
            <Button variant="secondary" block onClick={google} loading={busy === "google"}>
              <GoogleMark /> Continue with Google
            </Button>
            {/* Email links open the browser, not the app, so the Android app is Google-only. */}
            {!Capacitor.isNativePlatform() && (
              <>
                <div className="flex items-center gap-3 py-1 text-xs text-muted-foreground">
                  <span className="h-px flex-1 bg-border" /> or{" "}
                  <span className="h-px flex-1 bg-border" />
                </div>
                <form onSubmit={emailLink} className="space-y-3">
                  <label className="label" htmlFor="email">
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    className="field"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <Button type="submit" block loading={busy === "email"}>
                    Email me a sign-in link
                  </Button>
                </form>
              </>
            )}
          </>
        )}
      </div>

      <p className="mt-8 text-center text-sm text-muted-foreground">
        Have a bill code?{" "}
        <Link to="/join" className="font-medium text-primary">
          Enter a bill code
        </Link>
      </p>
    </main>
  );
}

function SetupNotice() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-5">
      <Brand />
      <h1 className="mt-8 text-xl font-semibold">Almost there</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        SplitClub isn’t connected to Firebase yet. Add the <code>VITE_FIREBASE_*</code> settings
        from your Firebase project and reload.
      </p>
    </main>
  );
}

function GoogleMark() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09A6.6 6.6 0 0 1 5.49 12c0-.73.13-1.43.35-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.96 10.96 0 0 0 12 1 11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
      />
    </svg>
  );
}
