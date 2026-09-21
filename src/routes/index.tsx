import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Filter,
  LogIn,
  LogOut,
  Mail,
  MessageCircle,
  Plus,
  QrCode,
  Receipt,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  User as UserIcon,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  buildLedger,
  getProfile,
  guestTotals,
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
import { TopNav } from "@/components/top-nav";
import { HeroBento } from "@/components/hero-bento";
import { SpendingAnalyticsCard } from "@/components/spending-analytics-card";
import { FloatingDock, type NavTab } from "@/components/floating-dock";
import { ReceiptScanner } from "@/components/receipt-scanner";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SplitClub — Neo-Tactile Finance Dashboard & Dining Ledger" },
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

  // Navigation tab state
  const [activeTab, setActiveTab] = useState<NavTab>("home");

  // UI state modals
  const [joinOpen, setJoinOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [deleteCode, setDeleteCode] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Dedicated Rooms View State
  const [roomSearch, setRoomSearch] = useState("");
  const [roomFilter, setRoomFilter] = useState<"all" | "owed" | "owe">("all");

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
    toast.success("Bill room deleted successfully.");
  };

  const handleOpenProfile = () => {
    setSettingsOpen(true);
    setActiveTab("vault");
  };

  const handleCloseProfile = () => {
    setSettingsOpen(false);
    setActiveTab("home");
  };

  const handleTabChange = (tab: NavTab) => {
    if (tab === "vault" || tab === "profile") {
      handleOpenProfile();
    } else {
      setSettingsOpen(false);
      setActiveTab(tab);
    }
  };

  const totalOwed = ledger.owedToMe.reduce((s, e) => s + e.amount, 0);
  const totalIOwe = ledger.iOwe.reduce((s, e) => s + e.amount, 0);

  if (!ready) return <div className="min-h-screen bg-[#0E0F12]" />;

  // 1. Auth Gateway Screen (if unauthenticated and guest mode not toggled)
  if (!user && !isGuestMode) {
    return (
      <main className="relative mx-auto flex min-h-screen w-full max-w-md flex-col justify-between px-6 py-12 bg-[#0E0F12] text-white">
        <div className="pointer-events-none absolute -top-32 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-[#CCFF00]/10 blur-[120px]" />

        {/* Brand Header */}
        <div className="space-y-3 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#CCFF00]/40 bg-[#CCFF00]/10 text-[#CCFF00] shadow-[0_0_20px_rgba(204,255,0,0.15)]">
            <Sparkles className="h-8 w-8" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight font-display">
            Split<span className="text-[#CCFF00]">Club</span>
          </h1>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Neo-tactile dining money &amp; group bill tracker, settled effortlessly.
          </p>
        </div>

        {/* Auth Gateway Form Container */}
        <div className="bento-card my-8 space-y-5 rounded-[28px] border border-white/10 bg-[#18191D] p-6 shadow-2xl">
          <div className="text-center space-y-1">
            <h2 className="text-lg font-bold text-white font-display">Sign In or Create Account</h2>
            <p className="text-[11px] text-zinc-400">
              Sync restaurant bills &amp; UPI settlements across all your devices
            </p>
          </div>

          {sentMagicLink ? (
            <div className="rounded-2xl border border-[#CCFF00]/40 bg-[#CCFF00]/10 p-4 text-center space-y-3">
              <CheckCircle2 className="mx-auto h-8 w-8 text-[#CCFF00]" />
              <h3 className="text-sm font-semibold text-white">Check your email</h3>
              <p className="text-xs text-zinc-300">
                We sent a magic sign-in link to{" "}
                <span className="font-semibold text-white">{email}</span>.
              </p>
              <button
                type="button"
                onClick={() => setSentMagicLink(false)}
                className="text-xs text-[#CCFF00] underline underline-offset-4 hover:brightness-110"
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
                className="flex w-full items-center justify-center gap-3 rounded-2xl border border-zinc-700 bg-zinc-800 py-3.5 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-zinc-700 disabled:opacity-60"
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

              <div className="relative py-1 text-center text-[10px] text-zinc-500">
                <span className="relative z-10 bg-[#18191D] px-2 font-mono tracking-wider">
                  OR EMAIL MAGIC LINK
                </span>
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-zinc-800" />
                </div>
              </div>

              {/* Email Form */}
              <form onSubmit={handleMagicLinkSignIn} className="space-y-2.5">
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3.5 h-3.5 w-3.5 text-zinc-500" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="input-base pl-9 text-xs font-medium"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#D4FF00] py-3.5 font-bold text-xs text-black shadow-[0_0_20px_rgba(212,255,0,0.2)] transition hover:bg-[#c2eb00] disabled:opacity-60"
                >
                  Send Magic Link <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          )}

          <div className="border-t border-zinc-800/80 pt-3 text-center">
            <button
              type="button"
              onClick={() => setIsGuestMode(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-[#CCFF00] transition"
            >
              <UserIcon className="h-3.5 w-3.5" /> Continue as Guest
            </button>
          </div>
        </div>

        <footer className="text-center space-y-1">
          <p className="flex items-center justify-center gap-1 text-[10px] text-zinc-500">
            <ShieldCheck className="h-3 w-3 text-[#CCFF00]" /> Protected by Supabase Row Level Security
          </p>
        </footer>
      </main>
    );
  }

  // Helper function to pick room category emoji
  const getRoomEmoji = (title: string, index: number) => {
    const t = (title || "").toLowerCase();
    if (t.includes("pizza") || t.includes("italian")) return "🍕";
    if (t.includes("beer") || t.includes("bar") || t.includes("pub") || t.includes("drink")) return "🍸";
    if (t.includes("uber") || t.includes("taxi") || t.includes("cab") || t.includes("trip")) return "🚕";
    if (t.includes("coffee") || t.includes("cafe") || t.includes("starbucks")) return "☕";
    if (t.includes("burger") || t.includes("mcdonald")) return "🍔";
    const fallbacks = ["🍝", "🍣", "🌮", "🥂", "🍿", "🍱"];
    return fallbacks[index % fallbacks.length];
  };

  // Filtered bills list for dedicated Rooms tab
  const filteredBills = bills.filter((b) => {
    const matchesSearch =
      b.restaurant.toLowerCase().includes(roomSearch.toLowerCase()) ||
      b.code.toLowerCase().includes(roomSearch.toLowerCase());

    if (!matchesSearch) return false;
    if (roomFilter === "all") return true;

    const isHost = b.hostName === profile.name;
    const userTotals = guestTotals(b, profile.name);

    if (roomFilter === "owed") {
      return isHost || userTotals.total === 0;
    } else if (roomFilter === "owe") {
      return !isHost && userTotals.total > 0 && !userTotals.isPaid;
    }
    return true;
  });

  // 2. Neo-Tactile Finance Dashboard UI View
  return (
    <main className="relative mx-auto min-h-screen w-full max-w-xl px-5 pb-32 md:pb-16 pt-4 bg-[#0E0F12] text-white">
      {/* Ambient Top Glow */}
      <div className="pointer-events-none absolute -top-32 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-[#7C3AED]/15 blur-[140px]" />

      {/* Top App Bar Component */}
      <TopNav onOpenSettings={handleOpenProfile} />

      {/* VIEW 1: HOME TAB */}
      {activeTab === "home" && (
        <div className="mt-5 space-y-6 animate-in fade-in duration-200">
          {/* Hero Bento Metric Card */}
          <HeroBento toCollect={totalOwed} toPay={totalIOwe} />

          {/* Primary Quick Actions (Bento Grid) */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-3">
              {/* Action 1 (Primary - Scan Receipt OCR) */}
              <button
                type="button"
                onClick={() => setScanModalOpen(true)}
                className="rounded-2xl bg-[#D4FF00] text-black font-semibold shadow-[0_0_20px_rgba(212,255,0,0.2)] hover:bg-[#c2eb00] transition active:scale-[0.98] p-4 flex items-center justify-center gap-3"
              >
                <Camera className="h-5 w-5" />
                <span className="text-sm tracking-tight font-display font-semibold">Scan Receipt OCR</span>
              </button>

              {/* Action 2 (Secondary - Quick Split Manual) */}
              <button
                type="button"
                onClick={() => navigate({ to: "/create" })}
                className="rounded-2xl bg-zinc-900/80 border border-zinc-800 text-zinc-100 hover:bg-zinc-800/80 transition active:scale-[0.98] p-4 flex items-center justify-center gap-3 font-semibold"
              >
                <Plus className="h-5 w-5 text-[#CCFF00]" />
                <span className="text-sm tracking-tight font-display font-semibold">Quick Split Manual</span>
              </button>
            </div>

            {/* Secondary Micro-link */}
            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => setJoinOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-[#CCFF00] transition group"
              >
                <QrCode className="h-3.5 w-3.5 text-[#CCFF00]" />
                <span>Join via 6-letter Room Code</span>
              </button>
            </div>
          </div>

          {/* Live Rooms Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-bold text-white font-display tracking-tight">
                  Live Rooms
                </h2>
                <span className="rounded-full bg-[#CCFF00]/10 border border-[#CCFF00]/30 px-2.5 py-0.5 text-xs font-bold text-[#CCFF00]">
                  {bills.length} ACTIVE
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("rooms")}
                className="text-xs text-[#CCFF00] font-bold hover:underline flex items-center gap-1"
              >
                See All <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {bills.length === 0 ? (
              <div className="bento-card p-6 text-center space-y-2 bg-[#18191D] border border-white/5 rounded-[28px]">
                <Receipt className="mx-auto h-8 w-8 text-zinc-600" />
                <p className="text-xs text-zinc-400 font-medium">
                  No active room sessions. Click "Scan Receipt OCR" or "Quick Split" to launch a table bill.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {bills.slice(0, 4).map((b, idx) => (
                  <RoomCard
                    key={b.code}
                    bill={b}
                    index={idx}
                    userName={profile.name}
                    onNavigate={(code, host) =>
                      navigate({
                        to: "/bill/$code",
                        params: { code },
                        search: { host },
                      })
                    }
                    onDelete={(code) => setDeleteCode(code)}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Spending Analytics Wave Card */}
          <SpendingAnalyticsCard monthSpend={ledger.monthSpend} monthlyCap={profile.monthlyCap} />
        </div>
      )}

      {/* VIEW 2: DEDICATED ROOMS TAB */}
      {activeTab === "rooms" && (
        <div className="mt-5 space-y-5 animate-in fade-in duration-200">
          <header className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold font-display text-white">All Table Rooms</h1>
              <p className="text-xs text-zinc-400">Search and manage active &amp; settled bill sessions</p>
            </div>
            <button
              type="button"
              onClick={() => navigate({ to: "/create" })}
              className="rounded-2xl bg-[#CCFF00] px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-[#b8e600] transition flex items-center gap-1.5 shadow-md"
            >
              <Plus className="h-4 w-4 stroke-[3]" /> Host Room
            </button>
          </header>

          {/* Search & Status Filter */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-zinc-500" />
              <input
                value={roomSearch}
                onChange={(e) => setRoomSearch(e.target.value)}
                placeholder="Search restaurant or room code…"
                className="input-base pl-9 text-xs font-medium"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRoomFilter("all")}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition border ${
                  roomFilter === "all"
                    ? "border-[#CCFF00] bg-[#CCFF00]/15 text-[#CCFF00]"
                    : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"
                }`}
              >
                All ({bills.length})
              </button>
              <button
                type="button"
                onClick={() => setRoomFilter("owed")}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition border ${
                  roomFilter === "owed"
                    ? "border-[#34D399] bg-[#34D399]/15 text-[#34D399]"
                    : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"
                }`}
              >
                You Get Back
              </button>
              <button
                type="button"
                onClick={() => setRoomFilter("owe")}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition border ${
                  roomFilter === "owe"
                    ? "border-[#F87171] bg-[#F87171]/15 text-[#F87171]"
                    : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"
                }`}
              >
                You Owe
              </button>
            </div>
          </div>

          {/* Filtered Rooms List */}
          {filteredBills.length === 0 ? (
            <div className="bento-card p-8 text-center space-y-2 bg-[#18191D] border border-white/5 rounded-[28px]">
              <Receipt className="mx-auto h-8 w-8 text-zinc-600" />
              <p className="text-xs text-zinc-400 font-medium">No matching rooms found.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredBills.map((b, idx) => (
                <RoomCard
                  key={b.code}
                  bill={b}
                  index={idx}
                  userName={profile.name}
                  onNavigate={(code, host) =>
                    navigate({
                      to: "/bill/$code",
                      params: { code },
                      search: { host },
                    })
                  }
                  onDelete={(code) => setDeleteCode(code)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: DEDICATED ANALYTICS TAB */}
      {activeTab === "analytics" && (
        <div className="mt-5 space-y-6 animate-in fade-in duration-200">
          <header>
            <h1 className="text-2xl font-bold font-display text-white">Spending Analytics</h1>
            <p className="text-xs text-zinc-400">Detailed breakdown of dining velocity &amp; settlements</p>
          </header>

          {/* Expanded Wave Analytics Card */}
          <SpendingAnalyticsCard monthSpend={ledger.monthSpend} monthlyCap={profile.monthlyCap} />

          {/* Outstanding Friend Claims Ledger Card */}
          <div className="bento-card p-5 space-y-4 bg-[#18191D] border border-white/5 rounded-[28px]">
            <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
              <h3 className="text-sm font-bold text-white font-display flex items-center gap-2">
                <ArrowDownLeft className="h-4 w-4 text-[#CCFF00]" /> Outstanding Claims Summary
              </h3>
              <span className="font-mono text-xs font-bold text-[#CCFF00]">
                {inr(totalOwed)}
              </span>
            </div>

            {ledger.owedToMe.length === 0 ? (
              <p className="text-xs text-zinc-400 text-center py-2">
                No outstanding friend claims right now.
              </p>
            ) : (
              <div className="space-y-2.5">
                {ledger.owedToMe.map((e) => (
                  <div
                    key={`${e.code}-${e.person}`}
                    className="flex items-center justify-between p-3 rounded-2xl bg-zinc-900/80 border border-white/5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-white">{e.person}</p>
                      <p className="text-[11px] text-zinc-400 font-mono">
                        {e.restaurant} · room <span className="text-[#CCFF00]">#{e.code}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono font-bold text-[#CCFF00]">
                        {inr(e.amount)}
                      </span>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(
                          `Hey ${e.person}! Your share of ${e.restaurant} comes to ${inr(
                            e.amount
                          )}. Settle up on SplitClub room ${e.code}?`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-xl border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-zinc-700 transition flex items-center gap-1"
                      >
                        <MessageCircle className="h-3 w-3 text-[#CCFF00]" /> Remind
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating Bottom Navigation Dock */}
      <FloatingDock
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onOpenScan={() => setScanModalOpen(true)}
        onOpenJoin={() => setJoinOpen(true)}
        onOpenSettings={handleOpenProfile}
      />

      {/* Single Unified Modals & Sheets */}
      {joinOpen && <JoinSheet onClose={() => setJoinOpen(false)} />}
      <SettingsModal isOpen={settingsOpen} onClose={handleCloseProfile} />

      {/* Scan Receipt Modal */}
      {scanModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bento-card relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[28px] border border-white/10 bg-[#18191D] p-6 text-white shadow-2xl">
            <header className="mb-4 flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Camera className="h-5 w-5 text-[#CCFF00]" />
                <h2 className="text-lg font-bold font-display text-white">Scan Receipt with Gemini AI</h2>
              </div>
              <button
                type="button"
                onClick={() => setScanModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <ReceiptScanner
              onAddItems={(dishes) => {
                setScanModalOpen(false);
                toast.success(`Extracted ${dishes.length} line items! Launching bill room…`);
                navigate({ to: "/create" });
              }}
              onDetectTax={() => {
                /* Handled inside create page */
              }}
            />
          </div>
        </div>
      )}

      {/* Bill Delete Confirmation Modal */}
      {deleteCode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div className="bento-card max-w-sm space-y-4 rounded-[28px] border border-[#F87171]/40 bg-[#18191D] p-6 text-center text-white shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F87171]/10 text-[#F87171] border border-[#F87171]/30">
              <Trash2 className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold font-display text-white">Delete this room?</h2>
              <p className="text-xs text-zinc-400">
                This will permanently remove room <span className="font-mono text-[#CCFF00]">{deleteCode}</span> and all claims. This action cannot be undone.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDeleteCode(null)}
                className="flex-1 rounded-2xl border border-zinc-700 bg-zinc-800 py-3 text-xs font-bold text-zinc-300 hover:bg-zinc-700 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteBill}
                disabled={deleting}
                className="flex-1 rounded-2xl bg-[#F87171] py-3 text-xs font-bold text-white shadow-sm hover:brightness-110 disabled:opacity-60 transition"
              >
                {deleting ? "Deleting…" : "Delete Room"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function RoomCard({
  bill,
  index,
  userName,
  onNavigate,
  onDelete,
}: {
  bill: Bill;
  index: number;
  userName: string;
  onNavigate: (code: string, host: 1 | undefined) => void;
  onDelete: (code: string) => void;
}) {
  const isHost = bill.hostName === userName;
  const grandTotal =
    bill.items.reduce((sum, item) => sum + item.price, 0) +
    (bill.taxAmount || 0) +
    (bill.serviceCharge || 0);

  const userTotals = guestTotals(bill, userName);
  const isUserPaid = userTotals.isPaid;

  let amountDisplay = inr(grandTotal);
  let badgeText = "ACTIVE";
  let badgeStyle = "bg-zinc-800 text-zinc-300 border-zinc-700";
  let amountStyle = "text-white font-mono";

  if (isHost) {
    const owedToHost = bill.items.reduce((sum, item) => {
      const claimants = item.claims.filter(Boolean);
      if (claimants.length > 0 && !claimants.includes(userName)) {
        return sum + item.price;
      }
      return sum;
    }, 0);

    if (owedToHost > 0) {
      amountDisplay = `+${inr(owedToHost)}`;
      badgeText = "YOU GET BACK";
      badgeStyle = "bg-[#34D399]/15 text-[#34D399] border-[#34D399]/30";
      amountStyle = "text-[#34D399] font-mono font-bold";
    } else {
      badgeText = "HOST";
      badgeStyle = "bg-violet-500/15 text-violet-300 border-violet-500/30";
    }
  } else if (userTotals.total > 0) {
    if (isUserPaid) {
      amountDisplay = inr(0);
      badgeText = "SETTLED";
      badgeStyle = "bg-zinc-800 text-zinc-400 border-zinc-700";
      amountStyle = "text-zinc-400 font-mono";
    } else {
      amountDisplay = `-${inr(userTotals.total)}`;
      badgeText = "YOU OWE";
      badgeStyle = "bg-[#F87171]/15 text-[#F87171] border-[#F87171]/30";
      amountStyle = "text-[#F87171] font-mono font-bold";
    }
  }

  const getEmoji = (title: string, i: number) => {
    const t = (title || "").toLowerCase();
    if (t.includes("pizza") || t.includes("italian")) return "🍕";
    if (t.includes("beer") || t.includes("bar") || t.includes("pub") || t.includes("drink")) return "🍸";
    if (t.includes("uber") || t.includes("taxi") || t.includes("cab") || t.includes("trip")) return "🚕";
    if (t.includes("coffee") || t.includes("cafe") || t.includes("starbucks")) return "☕";
    if (t.includes("burger") || t.includes("mcdonald")) return "🍔";
    const fallbacks = ["🍝", "🍣", "🌮", "🥂", "🍿", "🍱"];
    return fallbacks[i % fallbacks.length];
  };

  return (
    <div
      className="bento-card bg-[#18191D] border border-white/5 p-4 rounded-2xl flex items-center justify-between hover:border-zinc-700 transition cursor-pointer group"
      onClick={() => onNavigate(bill.code, isHost ? 1 : undefined)}
    >
      <div className="flex items-center gap-3.5">
        <div className="h-11 w-11 rounded-xl bg-zinc-800/90 border border-zinc-700/60 flex items-center justify-center text-xl shrink-0 shadow-inner">
          {getEmoji(bill.restaurant, index)}
        </div>

        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-white text-sm group-hover:text-[#CCFF00] transition">
              {bill.restaurant || "Restaurant Room"}
            </h3>
            <span className="font-mono text-[10px] text-[#CCFF00] bg-[#CCFF00]/10 border border-[#CCFF00]/25 px-1.5 py-0.5 rounded">
              #{bill.code}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <span>{bill.items.length} items</span>
            <span>·</span>
            <span>
              {new Date(bill.createdAt).toLocaleDateString("en-IN", {
                month: "short",
                day: "numeric",
              })}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 text-right">
        <div>
          <p className={`text-sm font-extrabold ${amountStyle} tabular-nums`}>
            {amountDisplay}
          </p>
          <span
            className={`inline-block border px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${badgeStyle}`}
          >
            {badgeText}
          </span>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(bill.code);
          }}
          className="p-1.5 rounded-lg text-zinc-500 hover:text-[#F87171] hover:bg-zinc-800 transition"
          title="Delete Room"
          aria-label="Delete Room"
        >
          <Trash2 className="h-4 w-4" />
        </button>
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
    onClose();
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center p-4">
      <button type="button" className="absolute inset-0" aria-label="Close" onClick={onClose} />
      <div className="bento-card relative w-full max-w-sm space-y-4 rounded-[28px] bg-[#18191D] border border-white/10 p-6 text-white shadow-2xl">
        <h2 className="text-xl font-bold font-display">Join a Table Room</h2>
        <input
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 6));
            setError("");
          }}
          autoCapitalize="characters"
          placeholder="e.g. EMP789"
          className="input-base text-center text-2xl font-mono tracking-[0.3em] uppercase text-[#CCFF00]"
        />
        {error && <p className="text-xs text-[#F87171]">{error}</p>}
        <button
          type="button"
          onClick={() => join(code)}
          className="w-full rounded-2xl bg-[#CCFF00] py-3.5 font-bold text-xs text-zinc-950 shadow-lg shadow-[#CCFF00]/15 transition hover:bg-[#b8e600]"
        >
          Join Room
        </button>
        <button
          type="button"
          onClick={scan}
          disabled={scanning}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-800 py-3 text-xs font-bold text-zinc-300 transition hover:bg-zinc-700 disabled:opacity-60"
        >
          {scanning ? (
            <>
              <Camera className="h-4 w-4 animate-pulse text-[#CCFF00]" /> Scanning table QR…
            </>
          ) : (
            <>
              <QrCode className="h-4 w-4 text-[#CCFF00]" /> Scan Table QR
            </>
          )}
        </button>
      </div>
    </div>
  );
}
