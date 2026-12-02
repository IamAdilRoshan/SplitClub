import { useEffect, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import {
  BarChart3,
  Home,
  Mail,
  Plus,
  ReceiptText,
  ScanLine,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { authErrorMessage, signInTestUser, useAuth } from "@/context/AuthContext";
import { useEmulators } from "@/lib/firebase";
import { Capacitor } from "@capacitor/core";
import { useEdgeSwipeBack } from "@/hooks/use-edge-swipe";
import { AccountSetup } from "./account-setup";
import { ExpenseSheet } from "./expense-sheet";
import { hasSeenWelcome, Welcome } from "./welcome";
import { Button, Sheet, Spinner } from "./kit";

// Profile lives behind the avatar on Home; the middle slot is the "+" button.
const TABS = [
  { to: "/", label: "Home", icon: Home },
  { to: "/bills", label: "Bills", icon: ReceiptText },
  { to: "/friends", label: "Friends", icon: Users },
  { to: "/stats", label: "Stats", icon: BarChart3 },
] as const;

// The + menu, in this order. Add expense opens a sheet instead of a page.
const ACTIONS = [
  {
    to: "/create",
    icon: ReceiptText,
    title: "New bill",
    hint: "Scan the restaurant QR or type it out",
  },
  { to: "/quick", icon: Zap, title: "Quick split", hint: "One amount, split equally with friends" },
  { to: null, icon: Wallet, title: "Add expense", hint: "Something you paid for yourself" },
  { to: "/join", icon: ScanLine, title: "Join a table", hint: "Enter a friend's room code" },
] as const;

let lastSlot = 0;

// [blur px, fully on below %, gone above %] measured from the bottom of the strip.
const BLUR_LAYERS = [
  [2, 72, 100],
  [5, 72, 92],
  [10, 70, 84],
] as const;

// Same curve for the sliding notch and the rising icon, so they move as one.
const FLOW = "duration-[450ms] ease-[cubic-bezier(0.65,0,0.35,1)]";

function TabLink({ to, label, icon: Icon, active }: (typeof TABS)[number] & { active: boolean }) {
  return (
    <li>
      <Link
        to={to}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex h-16 flex-col items-center justify-center gap-1 text-[10px] transition-colors",
          FLOW,
          active ? "font-medium text-primary" : "text-muted-foreground",
        )}
      >
        {/* The active icon rises into the bubble that sits in the notch. */}
        <Icon
          className={cn("h-5 w-5 transition-transform", FLOW, active && "-translate-y-[27px]")}
          strokeWidth={1.75}
        />
        {label}
      </Link>
    </li>
  );
}

/**
 * Page frame for signed-in members. Pass `back` for a drill-in page: no tab bar,
 * and swiping in from the left edge goes back (to the previous page, or to `back`).
 */
export function MemberShell({ children, back }: { children: ReactNode; back?: string }) {
  const nav = !back;
  const swipe = useEdgeSwipeBack(back);
  const { configured, loading, isMember, profile } = useAuth();
  const [plusOpen, setPlusOpen] = useState(false);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });
  // Slot 2 is the + button; -1 means no tab is current (e.g. Profile), so no notch.
  const tab = TABS.findIndex((t) => (t.to === "/" ? path === "/" : path.startsWith(t.to)));
  const target = tab < 0 ? -1 : tab < 2 ? tab : tab + 1;
  // Each route mounts its own shell, so start at the previous tab and slide to the new one.
  const [slot, setSlot] = useState(lastSlot);
  // Remember what was painted, not the target: the old page's shell sees the new path first.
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
  if (loading) return <Spinner />;
  if (!isMember) return <FirstRun />;
  if (profile && !profile.username) return <AccountSetup />;

  return (
    <div className="min-h-screen" {...swipe.handlers}>
      <main
        className={cn(
          "stagger relative mx-auto w-full max-w-md px-4 pt-[max(0.5rem,env(safe-area-inset-top))]",
          nav ? "pb-32" : "pb-12",
        )}
        style={swipe.style}
      >
        {/* Faint sage light in the top corner; decoration only. */}
        <div
          aria-hidden
          className="pointer-events-none absolute -left-24 -top-36 -z-10 h-96 w-96 rounded-full bg-[radial-gradient(closest-side,rgb(150_190_172/0.07),transparent)]"
        />
        {children}
      </main>
      {nav && (
        <>
          <nav
            aria-label="Main"
            className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
          >
            {/*
             * Progressive blur: stacked layers, each blurring harder and reaching less high,
             * so content goes soft gradually toward the bottom edge, then fades into the page.
             */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[calc(100%+4rem)]"
            >
              {BLUR_LAYERS.map(([px, solid, clear]) => (
                <div
                  key={px}
                  className="absolute inset-0"
                  style={{
                    backdropFilter: `blur(${px}px)`,
                    WebkitBackdropFilter: `blur(${px}px)`,
                    maskImage: `linear-gradient(to top, #000 ${solid}%, transparent ${clear}%)`,
                  }}
                />
              ))}
              {/*
               * Solid up to the top of the raised tab circle (~71% of the strip), so nothing
               * half-readable sits beside the glass; above that, a short blur-and-fade.
               */}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(to top, var(--background) 72%, color-mix(in srgb, var(--background) 60%, transparent) 86%, transparent)",
                }}
              />
            </div>
            <div
              className="notch-pos relative w-full max-w-md [container-type:inline-size]"
              style={
                {
                  "--notch-i": slot < 0 ? 0 : slot,
                  transition: "--notch-i 450ms cubic-bezier(0.65,0,0.35,1)",
                } as React.CSSProperties
              }
            >
              {/* Frosted glass: see-through, blurred and slightly saturated, like iOS bars. */}
              <div
                className={cn("glass absolute inset-0 rounded-[28px]", slot >= 0 && "tabbar-notch")}
              />
              <span
                aria-hidden
                className={cn(
                  "glass absolute -top-[22px] left-[calc(var(--notch-x)-22px)] h-11 w-11 rounded-full transition-opacity",
                  slot < 0 && "opacity-0",
                )}
              />
              <ul className="relative grid grid-cols-5 items-center px-4">
                {TABS.slice(0, 2).map((t, i) => (
                  <TabLink key={t.to} {...t} active={slot === i} />
                ))}
                <li className="flex justify-center">
                  <button
                    type="button"
                    aria-label="Add"
                    onClick={() => setPlusOpen(true)}
                    className="press flex h-11 w-11 items-center justify-center rounded-full bg-button text-primary-foreground hover:bg-button/90"
                  >
                    <Plus className="h-5 w-5" strokeWidth={2.25} />
                  </button>
                </li>
                {TABS.slice(2).map((t, i) => (
                  <TabLink key={t.to} {...t} active={slot === i + 3} />
                ))}
              </ul>
            </div>
          </nav>

          <Sheet open={plusOpen} onClose={() => setPlusOpen(false)} title="Add">
            <div className="divide-y divide-border">
              {ACTIONS.map((a) =>
                a.to ? (
                  <Link
                    key={a.title}
                    to={a.to}
                    onClick={() => setPlusOpen(false)}
                    className="flex items-center gap-3 py-3"
                  >
                    <ActionIcon icon={a.icon} />
                    <ActionText title={a.title} hint={a.hint} />
                  </Link>
                ) : (
                  <button
                    key={a.title}
                    type="button"
                    onClick={() => {
                      setPlusOpen(false);
                      setExpenseOpen(true);
                    }}
                    className="flex w-full items-center gap-3 py-3 text-left"
                  >
                    <ActionIcon icon={a.icon} />
                    <ActionText title={a.title} hint={a.hint} />
                  </button>
                ),
              )}
            </div>
          </Sheet>
          <ExpenseSheet open={expenseOpen} onClose={() => setExpenseOpen(false)} />
        </>
      )}
    </div>
  );
}

/** Signed out: the seal walkthrough the first time on this device, then sign-in. */
function FirstRun() {
  const [welcomed, setWelcomed] = useState(hasSeenWelcome);
  return welcomed ? <SignIn /> : <Welcome onDone={() => setWelcomed(true)} />;
}

function ActionIcon({ icon: Icon }: { icon: typeof Wallet }) {
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
      <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
    </span>
  );
}

function ActionText({ title, hint }: { title: string; hint: string }) {
  return (
    <span className="min-w-0">
      <span className="block font-medium">{title}</span>
      <span className="block text-sm text-muted-foreground">{hint}</span>
    </span>
  );
}

export function Brand() {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-primary text-[15px] font-semibold text-primary-foreground">
        S
      </span>
      <span className="text-[17px] font-semibold">SplitClub</span>
    </div>
  );
}

export function SignIn({ title = "Split the bill, not the friendship." }: { title?: string }) {
  const { signInWithGoogle, sendEmailLink } = useAuth();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"google" | "email" | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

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
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-5 py-10">
      <Brand />
      <h1 className="mt-8 text-[28px] font-semibold leading-tight">{title}</h1>
      <p className="mt-2 text-muted-foreground">
        Add the bill, share a code, everyone ticks what they ate and pays you on UPI.
      </p>

      <div className="mt-8 space-y-3">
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
            <Button variant="ghost" size="sm" className="mt-3" onClick={() => setSentTo(null)}>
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
        Joining a friend's table?{" "}
        <Link to="/join" className="font-medium text-primary">
          Enter a room code
        </Link>
      </p>
    </main>
  );
}

function SetupNotice() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-5">
      <Brand />
      <h1 className="mt-8 text-xl font-semibold">Almost there</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        SplitClub isn't connected to Firebase yet. Add the <code>VITE_FIREBASE_*</code> settings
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
