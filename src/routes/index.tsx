import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  CreditCard,
  LogIn,
  LogOut,
  Mail,
  MessageCircle,
  Plus,
  QrCode,
  Receipt,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  User as UserIcon,
  Utensils,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  buildLedger,
  getProfile,
  inr,
  listBills,
  saveProfile,
  type Bill,
  type LedgerEntry,
  type Profile,
} from "@/lib/splitclub";
import { useAuth } from "@/context/AuthContext";
import { deleteBillFromSupabase } from "@/lib/db";
import { SettingsModal } from "@/components/settings-modal";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SplitClub — Finance Dashboard & Dining Ledger" },
      {
        name: "description",
        content:
          "Track monthly dining spend, see who owes you via UPI, scan receipts with Gemini AI, and settle bills in one tap.",
      },
      { property: "og:title", content: "SplitClub — Finance Dashboard & Dining Ledger" },
      {
        property: "og:description",
        content:
          "A personal finance hub for shared meals: spend caps, settlement ledger, AI receipt parsing, and instant table joins.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  const navigate = useNavigate();
  const { user, profile: authProfile, signInWithGoogle, sendMagicLink, signOut } = useAuth();
  const [profile, setProfile] = useState<Profile>({ name: "", monthlyCap: 6000 });
  const [ready, setReady] = useState(false);
  const [isGuestMode, setIsGuestMode] = useState(false);
  const [bills, setBills] = useState<Bill[]>([]);
  const [ledger, setLedger] = useState<{
    owedToMe: LedgerEntry[];
    iOwe: LedgerEntry[];
    monthSpend: number;
  }>({ owedToMe: [], iOwe: [], monthSpend: 0 });

  // UI state
  const [dockOpen, setDockOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deleteCode, setDeleteCode] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Auth Gateway inline state
  const [email, setEmail] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [sentMagicLink, setSentMagicLink] = useState(false);

  const refreshData = () => {
    const p = getProfile();
    const effectiveName = authProfile?.displayName || p.name;
    const effectiveCap = authProfile?.monthlyCap || p.monthlyCap || 6000;
    const effectiveUpi = authProfile?.upiId || p.upi;

    setProfile({ name: effectiveName, monthlyCap: effectiveCap, upi: effectiveUpi });
    setLedger(buildLedger(effectiveName));
    setBills(listBills());
  };

  useEffect(() => {
    refreshData();
    setReady(true);
  }, [authProfile]);

  const persist = (next: Profile) => {
    saveProfile(next);
    setProfile(next);
    setLedger(buildLedger(next.name));
  };

  const handleGoogleSignIn = async () => {
    try {
      setAuthLoading(true);
      await signInWithGoogle();
    } catch {
      toast.error("Could not initiate Google sign-in.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleMagicLinkSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) {
      toast.error("Please enter a valid email address.");
      return;
    }
    setAuthLoading(true);
    const { error } = await sendMagicLink(email.trim());
    setAuthLoading(false);
    if (error) {
      toast.error(error.message || "Failed to send magic link.");
    } else {
      setSentMagicLink(true);
      toast.success("Magic link sent! Check your inbox.");
    }
  };

  const handleDeleteBill = async () => {
    if (!deleteCode) return;
    setDeleting(true);
    await deleteBillFromSupabase(deleteCode);
    setDeleting(false);
    setDeleteCode(null);
    refreshData();
    toast.success("Bill deleted successfully.");
  };

  const capPct = Math.min(
    100,
    profile.monthlyCap ? (ledger.monthSpend / profile.monthlyCap) * 100 : 0,
  );
  const overCap = ledger.monthSpend > profile.monthlyCap;
  const totalOwed = ledger.owedToMe.reduce((s, e) => s + e.amount, 0);
  const initials = (profile.name || user?.email?.split("@")[0] || "You")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  if (!ready) return <div className="min-h-screen bg-background" />;

  // 1. Auth Gateway Screen (if unauthenticated and guest mode not toggled)
  if (!user && !isGuestMode) {
    return (
      <main className="relative mx-auto flex min-h-screen w-full max-w-md flex-col justify-between px-6 py-12">
        <div className="pointer-events-none absolute -top-32 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-neon/20 blur-[120px]" />

        {/* Brand Header */}
        <div className="space-y-3 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-neon/40 bg-neon/10 text-neon shadow-neon">
            <Sparkles className="h-8 w-8" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">
            Split<span className="text-neon">Club</span>
          </h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Your dining money &amp; group bill tracker, settled effortlessly.
          </p>
        </div>

        {/* Auth Gateway Form */}
        <div className="glass-card my-8 space-y-5 rounded-2xl border border-neon/30 p-6 shadow-2xl">
          <div className="text-center space-y-1">
            <h2 className="text-lg font-bold">Sign In or Create Account</h2>
            <p className="text-[11px] text-muted-foreground">
              Sync restaurant bills &amp; UPI settlements across all your devices
            </p>
          </div>

          {sentMagicLink ? (
            <div className="glass-card space-y-3 p-4 text-center border-neon/40 bg-neon/10">
              <CheckCircle2 className="mx-auto h-8 w-8 text-neon" />
              <h3 className="text-sm font-semibold">Check your email</h3>
              <p className="text-xs text-muted-foreground">
                We sent a magic sign-in link to{" "}
                <span className="font-semibold text-foreground">{email}</span>.
              </p>
              <button
                type="button"
                onClick={() => setSentMagicLink(false)}
                className="text-xs text-neon underline underline-offset-4 hover:brightness-110"
              >
                Use another sign in method
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Google OAuth Button */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={authLoading}
                className="flex w-full items-center justify-center gap-3 rounded-xl border border-border bg-card py-3 px-4 text-xs font-semibold shadow-sm transition hover:border-neon/50 hover:bg-muted/50 disabled:opacity-60"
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

              <div className="relative py-1 text-center text-[10px] text-muted-foreground">
                <span className="relative z-10 bg-card px-2 font-mono tracking-wider">
                  OR EMAIL MAGIC LINK
                </span>
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-border" />
                </div>
              </div>

              {/* Email Form */}
              <form onSubmit={handleMagicLinkSignIn} className="space-y-2.5">
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3.5 h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="input-base pl-9 text-xs"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-neon py-3 font-semibold text-xs text-neon-foreground shadow-neon transition hover:brightness-110 disabled:opacity-60"
                >
                  Send Magic Link <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          )}

          <div className="border-t border-border pt-3 text-center">
            <button
              type="button"
              onClick={() => setIsGuestMode(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-neon transition"
            >
              <UserIcon className="h-3.5 w-3.5" /> Continue as Guest
            </button>
          </div>
        </div>

        <footer className="text-center space-y-1">
          <p className="flex items-center justify-center gap-1 text-[10px] text-muted-foreground">
            <ShieldCheck className="h-3 w-3 text-neon" /> Protected by Supabase Row Level Security
          </p>
        </footer>
      </main>
    );
  }

  // 2. Finance Dashboard UI View
  return (
    <main className="relative mx-auto min-h-screen w-full max-w-xl px-5 pb-40 pt-6">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-neon/15 blur-[120px]" />

      {/* Modern Dashboard Header */}
      <header className="relative flex items-center justify-between gap-4 border-b border-border/60 pb-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl border border-neon/40 bg-neon/10 text-sm font-bold text-neon shadow-neon transition hover:scale-105"
            aria-label="Profile settings"
          >
            {authProfile?.avatarUrl ? (
              authProfile.avatarUrl.length <= 4 ? (
                <span className="text-xl">{authProfile.avatarUrl}</span>
              ) : (
                <img
                  src={authProfile.avatarUrl}
                  alt={profile.name}
                  className="h-full w-full object-cover"
                />
              )
            ) : (
              initials
            )}
            {authProfile?.dietaryTag && (
              <span className="absolute -bottom-1 -right-1 rounded-full bg-background border border-neon/50 px-1 text-[10px] font-bold">
                {authProfile.dietaryTag.split(" ")[1] || authProfile.dietaryTag}
              </span>
            )}
          </button>

          <div>
            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
              {greeting()}, <span className="font-semibold text-foreground">{profile.name || "friend"}</span>
              {authProfile?.dietaryTag && (
                <span className="rounded-full bg-neon/15 px-2 py-0.5 text-[10px] font-bold text-neon">
                  {authProfile.dietaryTag}
                </span>
              )}
            </p>
            <h1 className="text-xl font-bold tracking-tight">
              Finance <span className="text-neon">Ledger</span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {user ? (
            <button
              type="button"
              onClick={() => signOut()}
              className="flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:border-danger/40 hover:text-danger transition"
              title="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsGuestMode(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-neon/40 bg-neon/15 px-3 py-1.5 text-xs font-semibold text-neon shadow-neon hover:bg-neon/25 transition"
            >
              <LogIn className="h-3.5 w-3.5" /> Sign In
            </button>
          )}
        </div>
      </header>

      {/* Finance Summary Cards (3 Columns) */}
      <section className="mt-5 grid grid-cols-3 gap-3">
        {/* Card 1: Monthly Spend */}
        <div className="glass-card space-y-1.5 p-3.5 border-neon/30">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              SPENT THIS MONTH
            </span>
            <TrendingUp className="h-3.5 w-3.5 text-neon" />
          </div>
          <p className="text-base font-extrabold text-foreground">
            <span className={overCap ? "text-danger" : "text-neon"}>{inr(ledger.monthSpend)}</span>
          </p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full rounded-full transition-all ${overCap ? "bg-danger" : "bg-neon"}`}
              style={{ width: `${Math.max(capPct, 4)}%` }}
            />
          </div>
          <span className="text-[9px] text-muted-foreground block truncate">
            {overCap ? "Cap exceeded" : `Cap: ${inr(profile.monthlyCap)}`}
          </span>
        </div>

        {/* Card 2: Active Bills */}
        <div className="glass-card space-y-1.5 p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              ACTIVE BILLS
            </span>
            <Receipt className="h-3.5 w-3.5 text-neon" />
          </div>
          <p className="text-base font-extrabold text-foreground">{bills.length}</p>
          <span className="text-[9px] text-muted-foreground block truncate">
            {bills.filter((b) => !b.locked).length} open rooms
          </span>
        </div>

        {/* Card 3: To Collect via UPI */}
        <div className="glass-card space-y-1.5 p-3.5 border-neon/30 bg-neon/5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              TO COLLECT
            </span>
            <Wallet className="h-3.5 w-3.5 text-neon" />
          </div>
          <p className="text-base font-extrabold text-neon">{inr(totalOwed)}</p>
          <span className="text-[9px] text-muted-foreground block truncate">From friends</span>
        </div>
      </section>

      {/* Primary Action CTA: Scan Receipt / Create Bill */}
      <section className="mt-5">
        <button
          type="button"
          onClick={() => navigate({ to: "/create" })}
          className="group relative flex w-full items-center justify-between overflow-hidden rounded-2xl bg-neon p-5 font-bold text-neon-foreground shadow-neon transition hover:brightness-110"
        >
          <div className="space-y-0.5 text-left">
            <span className="flex items-center gap-2 text-lg">
              <Camera className="h-5 w-5" /> Scan Receipt &amp; Launch Room
            </span>
            <p className="text-xs font-normal opacity-85">
              Gemini AI auto-detects line items, GST &amp; restaurant name
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/10 transition group-hover:translate-x-1">
            <ArrowRight className="h-5 w-5" />
          </div>
        </button>
      </section>

      {/* People Who Owe You Ledger Section */}
      {ledger.owedToMe.length > 0 && (
        <section className="glass-card mt-5 space-y-3 p-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <ArrowDownLeft className="h-4 w-4 text-neon" /> Outstanding Friend Claims
            </h2>
            <span className="text-xs font-semibold text-neon">{inr(totalOwed)}</span>
          </div>

          <div className="space-y-2">
            {ledger.owedToMe.map((e) => (
              <div key={`${e.code}-${e.person}`} className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/50 p-2.5 text-xs">
                <div>
                  <p className="font-semibold text-foreground">{e.person}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {e.restaurant} · room <span className="font-mono text-neon">{e.code}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-neon">{inr(e.amount)}</span>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Hey ${e.person}! Your share of ${e.restaurant} comes to ${inr(e.amount)}. Settle up on SplitClub room ${e.code}?`,
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-medium transition hover:border-neon/50"
                  >
                    <MessageCircle className="h-3 w-3 text-neon" /> Remind
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Bills / Room History Section */}
      <section className="glass-card mt-5 space-y-3 p-5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-semibold text-sm">
            <CreditCard className="h-4 w-4 text-neon" /> Recent &amp; Active Table Bills
          </h2>
          <span className="text-xs text-muted-foreground font-mono">{bills.length} saved</span>
        </div>

        {bills.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted-foreground">
            No active or past bills yet. Click "Scan Receipt" or scan a QR code to begin.
          </p>
        ) : (
          <div className="space-y-2.5">
            {bills.map((b) => {
              const isHost = b.hostName === profile.name;
              const grandTotal = b.items.reduce((sum, item) => sum + item.price, 0) + (b.taxAmount || 0) + (b.serviceCharge || 0);

              return (
                <div
                  key={b.code}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card/60 p-3 text-left transition hover:border-neon/50"
                >
                  <button
                    type="button"
                    onClick={() =>
                      navigate({
                        to: "/bill/$code",
                        params: { code: b.code },
                        search: { host: isHost ? 1 : undefined },
                      })
                    }
                    className="flex-1 space-y-1"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-foreground text-sm">{b.restaurant || "Restaurant Bill"}</span>
                      <span className="rounded bg-neon/10 border border-neon/30 px-1.5 py-0.5 font-mono text-[10px] text-neon">
                        #{b.code}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span>
                        {new Date(b.createdAt).toLocaleDateString("en-IN", {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                      <span>·</span>
                      <span className="font-semibold text-foreground">{inr(grandTotal)}</span>
                      <span>·</span>
                      <span>{b.items.length} item{b.items.length === 1 ? "" : "s"}</span>
                    </div>
                  </button>

                  <div className="flex items-center gap-2">
                    {b.status === "closed" ? (
                      <span className="rounded-full bg-muted border border-border px-2 py-0.5 text-[9px] font-semibold text-muted-foreground">
                        Closed
                      </span>
                    ) : (
                      <span className="rounded-full bg-neon/10 border border-neon/30 px-2 py-0.5 text-[9px] font-semibold text-neon">
                        Active
                      </span>
                    )}

                    {isHost && (
                      <span className="rounded-full bg-neon/10 border border-neon/30 px-2 py-0.5 text-[9px] font-semibold text-neon">
                        Host
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => setDeleteCode(b.code)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground hover:border-danger/40 hover:bg-danger/10 hover:text-danger transition"
                      title="Delete from History"
                      aria-label="Delete from History"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Floating Action Dock */}
      <div className="fixed bottom-6 right-1/2 z-40 flex translate-x-1/2 flex-col items-end gap-3 sm:right-[calc(50%-14rem)]">
        {dockOpen && (
          <div className="flex flex-col items-end gap-2">
            <DockAction
              icon={<Receipt className="h-4 w-4" />}
              label="Host New Bill"
              onClick={() => navigate({ to: "/create" })}
            />
            <DockAction
              icon={<QrCode className="h-4 w-4" />}
              label="Scan / Join Table Code"
              onClick={() => {
                setDockOpen(false);
                setJoinOpen(true);
              }}
            />
          </div>
        )}
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-neon text-neon-foreground shadow-neon transition hover:brightness-110"
          aria-label={dockOpen ? "Close actions" : "Open actions"}
        >
          {dockOpen ? <X className="h-6 w-6" /> : <Plus className="h-6 w-6" />}
        </button>
      </div>

      {joinOpen && <JoinSheet onClose={() => setJoinOpen(false)} />}
      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />

      {/* Bill Delete Confirmation Modal */}
      {deleteCode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
          <div className="glass-card max-w-sm space-y-4 rounded-2xl border border-danger/40 p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger/10 text-danger border border-danger/30">
              <Trash2 className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold">Delete this bill?</h2>
              <p className="text-xs text-muted-foreground">
                This will permanently remove bill room <span className="font-mono text-neon">{deleteCode}</span> and all associated item claims. This cannot be undone.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDeleteCode(null)}
                className="flex-1 rounded-xl border border-border py-2.5 text-xs font-semibold hover:bg-muted transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteBill}
                disabled={deleting}
                className="flex-1 rounded-xl bg-danger py-2.5 text-xs font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-60 transition"
              >
                {deleting ? "Deleting…" : "Delete Bill"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function DockAction({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-2 rounded-full border border-border bg-card px-4 py-3 text-xs font-medium shadow-lg transition hover:border-neon/50"
    >
      <span className="text-neon">{icon}</span>
      {label}
    </button>
  );
}

function Sheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 backdrop-blur-sm sm:items-center">
      <button type="button" className="absolute inset-0" aria-label="Close" onClick={onClose} />
      <div className="glass-card relative w-full max-w-sm space-y-4 rounded-b-none p-6 sm:rounded-b-2xl">
        {children}
      </div>
    </div>
  );
}

function JoinSheet({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);

  const join = (raw: string) => {
    const value = raw.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(value)) {
      setError("Room codes are 6 characters (e.g. EMP789).");
      return;
    }
    navigate({ to: "/bill/$code", params: { code: value }, search: { host: undefined } });
  };

  const scan = () => {
    setScanning(true);
    setError("");
    setTimeout(() => {
      const found = listBills()[0]?.code;
      setScanning(false);
      if (found) join(found);
      else setError("No table QR detected. Type the room code instead.");
    }, 1400);
  };

  return (
    <Sheet onClose={onClose}>
      <h2 className="text-xl font-semibold">Join a table</h2>
      <input
        value={code}
        onChange={(e) => {
          setCode(e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 6));
          setError("");
        }}
        autoCapitalize="characters"
        placeholder="e.g. EMP789"
        className="input-base text-center text-2xl font-mono tracking-[0.3em] uppercase"
      />
      {error && <p className="text-sm text-danger">{error}</p>}
      <button
        type="button"
        onClick={() => join(code)}
        className="w-full rounded-xl bg-neon py-3 font-semibold text-neon-foreground shadow-neon transition hover:brightness-110"
      >
        Join Bill
      </button>
      <button
        type="button"
        onClick={scan}
        disabled={scanning}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-border py-3 text-xs transition hover:border-neon/50 disabled:opacity-60"
      >
        {scanning ? (
          <>
            <Camera className="h-4 w-4 animate-pulse text-neon" /> Scanning table QR…
          </>
        ) : (
          <>
            <QrCode className="h-4 w-4 text-neon" /> Scan Table QR
          </>
        )}
      </button>
    </Sheet>
  );
}

function ProfileSheet({
  profile,
  onSave,
  onClose,
}: {
  profile: Profile;
  onSave: (p: Profile) => void;
  onClose: () => void;
}) {
  const { user, updateProfile, signOut } = useAuth();
  const [name, setName] = useState(profile.name);
  const [cap, setCap] = useState(String(profile.monthlyCap));
  const [upi, setUpi] = useState(profile.upi ?? "");

  const handleSave = () => {
    if (!name.trim()) return;
    const nextCap = Number(cap) || 6000;
    onSave({ name: name.trim(), monthlyCap: nextCap, upi: upi.trim() });
    if (user) {
      updateProfile({
        displayName: name.trim(),
        upiId: upi.trim(),
        monthlyCap: nextCap,
      });
    }
  };

  return (
    <Sheet onClose={onClose}>
      <h2 className="flex items-center gap-2 text-xl font-semibold">
        <Utensils className="h-5 w-5 text-neon" /> Your profile
      </h2>
      <p className="text-xs text-muted-foreground">
        Your name links you to tables you host or join, so the ledger stays accurate.
      </p>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Your name"
        className="input-base text-xs"
      />
      <input
        value={upi}
        onChange={(e) => setUpi(e.target.value)}
        placeholder="Your default UPI ID (e.g. name@upi)"
        className="input-base text-xs"
      />
      <input
        value={cap}
        onChange={(e) => setCap(e.target.value.replace(/[^\d]/g, ""))}
        inputMode="numeric"
        placeholder="Monthly dining cap"
        className="input-base text-xs"
      />
      <button
        type="button"
        onClick={handleSave}
        className="w-full rounded-xl bg-neon py-3 font-semibold text-neon-foreground shadow-neon transition hover:brightness-110 text-xs"
      >
        Save profile
      </button>

      {user && (
        <button
          type="button"
          onClick={() => {
            signOut();
            onClose();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-danger/40 bg-danger/10 py-2.5 text-xs font-semibold text-danger transition hover:bg-danger/20"
        >
          <LogOut className="h-4 w-4" /> Sign out of account
        </button>
      )}
    </Sheet>
  );
}
