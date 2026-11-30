import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { BarChart3, Home, Mail, ReceiptText, User, Users } from "lucide-react";
import { toast } from "sonner";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { Button, Spinner } from "./kit";

const TABS = [
  { to: "/", label: "Home", icon: Home },
  { to: "/bills", label: "Bills", icon: ReceiptText },
  { to: "/friends", label: "Friends", icon: Users },
  { to: "/stats", label: "Stats", icon: BarChart3 },
  { to: "/profile", label: "Profile", icon: User },
] as const;

/** Page frame for signed-in members: content column + bottom tab bar. */
export function MemberShell({ children }: { children: ReactNode }) {
  const { configured, loading, isMember } = useAuth();

  if (!configured) return <SetupNotice />;
  if (loading) return <Spinner />;
  if (!isMember) return <SignIn />;

  return (
    <div className="min-h-screen">
      <main className="mx-auto w-full max-w-md px-4 pb-28 pt-[max(0.5rem,env(safe-area-inset-top))]">
        {children}
      </main>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm"
      >
        <ul className="mx-auto flex max-w-md">
          {TABS.map(({ to, label, icon: Icon }) => (
            <li key={to} className="flex-1">
              <Link
                to={to}
                activeOptions={{ exact: to === "/" }}
                className="flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] text-muted-foreground"
                activeProps={{ className: "!text-primary font-medium" }}
              >
                <Icon className="h-5 w-5" strokeWidth={1.75} />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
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
