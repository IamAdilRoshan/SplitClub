import { useState } from "react";
import { ArrowRight, CheckCircle2, Mail, ShieldCheck, Sparkles, User, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";

type AuthModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onGuestContinue?: () => void;
};

export function AuthModal({ isOpen, onClose, onGuestContinue }: AuthModalProps) {
  const { signInWithGoogle, signInWithApple, sendMagicLink } = useAuth();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sentMagicLink, setSentMagicLink] = useState(false);

  if (!isOpen) return null;

  const handleGoogle = async () => {
    try {
      setLoading(true);
      await signInWithGoogle();
    } catch {
      toast.error("Could not initiate Google sign-in.");
    } finally {
      setLoading(false);
    }
  };

  const handleApple = async () => {
    try {
      setLoading(true);
      await signInWithApple();
    } catch {
      toast.error("Could not initiate Apple sign-in.");
    } finally {
      setLoading(false);
    }
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) {
      toast.error("Please enter a valid email address.");
      return;
    }
    setLoading(true);
    const { error } = await sendMagicLink(email.trim());
    setLoading(false);
    if (error) {
      toast.error(error.message || "Failed to send magic link.");
    } else {
      setSentMagicLink(true);
      toast.success("Magic link sent! Check your email inbox.");
    }
  };

  const handleGuest = () => {
    onClose();
    if (onGuestContinue) onGuestContinue();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-md">
      <div className="glass-card relative w-full max-w-md space-y-6 rounded-2xl border border-neon/30 p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition"
          aria-label="Close auth modal"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-neon/40 bg-neon/10 text-neon">
            <Sparkles className="h-6 w-6" />
          </div>
          <h2 className="text-2xl font-bold">Welcome to SplitClub</h2>
          <p className="text-xs text-muted-foreground">
            Sign in to sync your restaurant bills, saved UPI ID, and monthly spend ledger across all
            devices.
          </p>
        </div>

        {sentMagicLink ? (
          <div className="glass-card space-y-4 p-5 text-center border-neon/40 bg-neon/5">
            <CheckCircle2 className="mx-auto h-10 w-10 text-neon" />
            <h3 className="text-lg font-semibold">Check your email</h3>
            <p className="text-xs text-muted-foreground">
              We sent a magic sign-in link to{" "}
              <span className="font-semibold text-foreground">{email}</span>. Click the link in your
              email to instantly log in.
            </p>
            <button
              onClick={() => setSentMagicLink(false)}
              className="text-xs text-neon underline underline-offset-4 hover:brightness-110"
            >
              Use a different sign in method
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Google OAuth Button */}
            <button
              onClick={handleGoogle}
              disabled={loading}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-border bg-card py-3 px-4 text-sm font-semibold shadow-sm transition hover:border-neon/50 hover:bg-muted/50 disabled:opacity-60"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              Continue with Google
            </button>

            {/* Apple OAuth Button */}
            <button
              onClick={handleApple}
              disabled={loading}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-border bg-card py-3 px-4 text-sm font-semibold shadow-sm transition hover:border-neon/50 hover:bg-muted/50 disabled:opacity-60"
            >
              <svg className="h-4 w-4 fill-current" viewBox="0 0 170 170">
                <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.9.13-9.76-1.92-14.58-6.14-3.14-2.72-7.05-7.42-11.73-14.1-5.64-8.06-10.16-17.5-13.57-28.32-3.41-10.82-5.11-21.2-5.11-31.14 0-14.62 3.73-26.68 11.19-36.17 7.46-9.49 16.83-14.32 28.11-14.49 4.86 0 10.15 1.25 15.87 3.74 5.73 2.5 9.77 3.75 12.13 3.75 2.12 0 6.24-1.3 12.37-3.9 6.13-2.6 11.38-3.8 15.75-3.6 12.44.75 22.09 5.38 28.95 13.9-11.05 6.69-16.48 16.27-16.28 28.74.2 9.87 4.12 18.23 11.76 25.07 7.64 6.84 16.59 10.66 26.85 11.45-2.22 6.54-5.1 13.35-8.64 20.43zM119.22 31.09c0-6.72 2.42-13.25 7.26-19.58 4.84-6.33 11.02-10.51 18.54-12.51.52 1.48.78 2.87.78 4.18 0 6.66-2.48 13.24-7.44 19.74-4.96 6.5-11.02 10.74-18.18 12.73-.3-1.48-.46-2.99-.46-4.56z" />
              </svg>
              Continue with Apple
            </button>

            <div className="relative py-2 text-center text-xs text-muted-foreground">
              <span className="relative z-10 bg-background px-3 font-mono tracking-wider">
                OR EMAIL MAGIC LINK
              </span>
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-border" />
              </div>
            </div>

            {/* Email Magic Link Form */}
            <form onSubmit={handleMagicLink} className="space-y-3">
              <div className="relative">
                <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="input-base pl-10"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-neon py-3 font-semibold text-neon-foreground shadow-neon transition hover:brightness-110 disabled:opacity-60"
              >
                Send Magic Link <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        )}

        <div className="border-t border-border pt-4 text-center">
          <button
            onClick={handleGuest}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-neon transition"
          >
            <User className="h-3.5 w-3.5" /> Continue as Guest
          </button>
        </div>

        <p className="flex items-center justify-center gap-1 text-[10px] text-muted-foreground">
          <ShieldCheck className="h-3 w-3 text-neon" /> Secured by Supabase Row Level Security
        </p>
      </div>
    </div>
  );
}
