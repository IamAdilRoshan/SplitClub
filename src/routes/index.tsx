import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Camera,
  LogIn,
  LogOut,
  MessageCircle,
  Plus,
  QrCode,
  Receipt,
  Settings2,
  User as UserIcon,
  Utensils,
  X,
} from "lucide-react";
import {
  buildLedger,
  getProfile,
  inr,
  listBills,
  saveProfile,
  type LedgerEntry,
  type Profile,
} from "@/lib/splitclub";
import { useAuth } from "@/context/AuthContext";
import { AuthModal } from "@/components/auth-modal";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SplitClub — Your dining money, settled" },
      {
        name: "description",
        content:
          "Track monthly dining spend, see who owes you, nudge friends on WhatsApp, and host or join a table in one tap.",
      },
      { property: "og:title", content: "SplitClub — Your dining money, settled" },
      {
        property: "og:description",
        content:
          "A personal finance hub for shared meals: spend caps, settlement ledger, and instant table joins.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  const navigate = useNavigate();
  const { user, profile: authProfile, signOut } = useAuth();
  const [profile, setProfile] = useState<Profile>({ name: "", monthlyCap: 6000 });
  const [ready, setReady] = useState(false);
  const [ledger, setLedger] = useState<{
    owedToMe: LedgerEntry[];
    iOwe: LedgerEntry[];
    monthSpend: number;
  }>({ owedToMe: [], iOwe: [], monthSpend: 0 });
  const [tableCount, setTableCount] = useState(0);
  const [dockOpen, setDockOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  useEffect(() => {
    const p = getProfile();
    const effectiveName = authProfile?.displayName || p.name;
    const effectiveCap = authProfile?.monthlyCap || p.monthlyCap || 6000;
    const effectiveUpi = authProfile?.upiId || p.upi;

    setProfile({ name: effectiveName, monthlyCap: effectiveCap, upi: effectiveUpi });
    setLedger(buildLedger(effectiveName));
    setTableCount(listBills().length);
    setReady(true);
  }, [authProfile]);

  const persist = (next: Profile) => {
    saveProfile(next);
    setProfile(next);
    setLedger(buildLedger(next.name));
  };

  const capPct = Math.min(
    100,
    profile.monthlyCap ? (ledger.monthSpend / profile.monthlyCap) * 100 : 0,
  );
  const overCap = ledger.monthSpend > profile.monthlyCap;
  const totalOwed = ledger.owedToMe.reduce((s, e) => s + e.amount, 0);
  const totalDue = ledger.iOwe.reduce((s, e) => s + e.amount, 0);
  const initials = (profile.name || "You")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  if (!ready) return <div className="min-h-screen" />;

  return (
    <main className="relative mx-auto min-h-screen w-full max-w-xl px-5 pb-40 pt-8">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-neon/15 blur-[120px]" />

      <header className="relative flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            {greeting()}, {profile.name || "friend"}
          </p>
          <h1 className="text-3xl font-bold">
            Split<span className="text-neon">Club</span>
          </h1>
        </div>

        {user ? (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSettingsOpen(true)}
              className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-neon/40 bg-neon/10 text-sm font-semibold text-neon shadow-neon"
              aria-label="Profile settings"
            >
              {authProfile?.avatarUrl ? (
                <img
                  src={authProfile.avatarUrl}
                  alt={profile.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                initials
              )}
            </button>
          </div>
        ) : (
          <button
            onClick={() => setAuthModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-neon/15 border border-neon/40 px-4 py-2 text-xs font-semibold text-neon shadow-neon hover:bg-neon/25 transition"
          >
            <LogIn className="h-4 w-4" /> Sign In
          </button>
        )}
      </header>

      <section className="glass-card mt-6 space-y-3 p-5">
        <div className="flex items-baseline justify-between">
          <p className="text-sm text-muted-foreground">This month's dining</p>
          <button
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-neon"
          >
            <Settings2 className="h-3.5 w-3.5" /> Edit cap
          </button>
        </div>
        <p className="text-2xl font-bold">
          <span className={overCap ? "text-danger" : "text-neon"}>{inr(ledger.monthSpend)}</span>
          <span className="text-base font-medium text-muted-foreground">
            {" "}
            of {inr(profile.monthlyCap)} cap
          </span>
        </p>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={`h-full rounded-full transition-all ${overCap ? "bg-danger" : "bg-neon"}`}
            style={{ width: `${Math.max(capPct, 2)}%` }}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          {overCap
            ? `${inr(ledger.monthSpend - profile.monthlyCap)} over your cap`
            : `${inr(profile.monthlyCap - ledger.monthSpend)} left · ${tableCount} table${tableCount === 1 ? "" : "s"} tracked`}
        </p>
      </section>

      <section className="glass-card mt-5 divide-y divide-border">
        <div className="space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold">
              <ArrowDownLeft className="h-4 w-4 text-neon" /> People who owe you
            </h2>
            <span className="text-sm font-semibold text-neon">{inr(totalOwed)}</span>
          </div>
          {ledger.owedToMe.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No one owes you right now. Host a table to start.
            </p>
          )}
          {ledger.owedToMe.map((e) => (
            <div key={`${e.code}-${e.person}`} className="flex items-center justify-between gap-3">
              <div>
                <p className="font-medium">{e.person}</p>
                <p className="text-xs text-muted-foreground">
                  {e.restaurant} · room {e.code}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm text-neon">{inr(e.amount)}</span>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Hey ${e.person}! Your share of ${e.restaurant} comes to ${inr(e.amount)}. Settle up on SplitClub room ${e.code}?`,
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs transition hover:border-neon/50"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-neon" /> Remind
                </a>
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold">
              <ArrowUpRight className="h-4 w-4 text-danger" /> You owe
            </h2>
            <span className="text-sm font-semibold text-danger">{inr(totalDue)}</span>
          </div>
          {ledger.iOwe.length === 0 && (
            <p className="text-sm text-muted-foreground">You're all settled up.</p>
          )}
          {ledger.iOwe.map((e) => (
            <button
              key={e.code}
              onClick={() =>
                navigate({
                  to: "/bill/$code",
                  params: { code: e.code },
                  search: { host: undefined },
                })
              }
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <div>
                <p className="font-medium">{e.person}</p>
                <p className="text-xs text-muted-foreground">
                  {e.restaurant} · room {e.code}
                </p>
              </div>
              <span className="text-sm text-danger">{inr(e.amount)}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Recent & Active Tables */}
      <section className="glass-card mt-5 space-y-3 p-5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-semibold">
            <Receipt className="h-4 w-4 text-neon" /> Recent &amp; Active Tables
          </h2>
          <span className="text-xs text-muted-foreground">{listBills().length} tables</span>
        </div>

        {listBills().length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No active or past tables yet. Host a table or scan a QR code to begin.
          </p>
        ) : (
          <div className="space-y-2.5">
            {listBills()
              .slice(0, 5)
              .map((b) => {
                const isHost = b.hostName === profile.name;
                return (
                  <button
                    key={b.code}
                    onClick={() =>
                      navigate({
                        to: "/bill/$code",
                        params: { code: b.code },
                        search: { host: isHost ? 1 : undefined },
                      })
                    }
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-border p-3 text-left transition hover:border-neon/50 hover:bg-neon/5"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground">{b.restaurant}</span>
                        <span className="font-mono text-xs text-neon tracking-wider">
                          #{b.code}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {b.items.length} item{b.items.length === 1 ? "" : "s"} ·{" "}
                        {new Date(b.createdAt).toLocaleDateString("en-IN", {
                          month: "short",
                          day: "numeric",
                        })}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {b.locked ? (
                        <span className="rounded-full bg-danger/10 border border-danger/30 px-2.5 py-0.5 text-[10px] font-semibold text-danger">
                          Locked
                        </span>
                      ) : (
                        <span className="rounded-full bg-neon/10 border border-neon/30 px-2.5 py-0.5 text-[10px] font-semibold text-neon">
                          Active
                        </span>
                      )}
                      {isHost && (
                        <span className="rounded-full bg-card border border-border px-2 py-0.5 text-[10px] text-muted-foreground">
                          Host
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
          </div>
        )}
      </section>

      {/* Floating action dock */}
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
              label="Scan Table QR"
              onClick={() => {
                setDockOpen(false);
                setJoinOpen(true);
              }}
            />
          </div>
        )}
        <button
          onClick={() => setDockOpen((v) => !v)}
          className="flex h-16 w-16 items-center justify-center rounded-full bg-neon text-neon-foreground shadow-neon transition hover:brightness-110"
          aria-label={dockOpen ? "Close actions" : "Open actions"}
        >
          {dockOpen ? <X className="h-7 w-7" /> : <Plus className="h-7 w-7" />}
        </button>
      </div>

      {joinOpen && <JoinSheet onClose={() => setJoinOpen(false)} />}
      {settingsOpen && (
        <ProfileSheet
          profile={profile}
          onSave={(p) => {
            persist(p);
            setSettingsOpen(false);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      <AuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} />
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
      onClick={onClick}
      className="flex items-center gap-2 rounded-full border border-border bg-card px-4 py-3 text-sm font-medium shadow-lg transition hover:border-neon/50"
    >
      <span className="text-neon">{icon}</span>
      {label}
    </button>
  );
}

function Sheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 backdrop-blur-sm sm:items-center">
      <button className="absolute inset-0" aria-label="Close" onClick={onClose} />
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
        onClick={() => join(code)}
        className="w-full rounded-xl bg-neon py-3 font-semibold text-neon-foreground shadow-neon transition hover:brightness-110"
      >
        Join Bill
      </button>
      <button
        onClick={scan}
        disabled={scanning}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-border py-3 text-sm transition hover:border-neon/50 disabled:opacity-60"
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
      <p className="text-sm text-muted-foreground">
        Your name links you to tables you host or join, so the ledger stays accurate.
      </p>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Your name"
        className="input-base"
      />
      <input
        value={upi}
        onChange={(e) => setUpi(e.target.value)}
        placeholder="Your default UPI ID (e.g. name@upi)"
        className="input-base"
      />
      <input
        value={cap}
        onChange={(e) => setCap(e.target.value.replace(/[^\d]/g, ""))}
        inputMode="numeric"
        placeholder="Monthly dining cap"
        className="input-base"
      />
      <button
        onClick={handleSave}
        className="w-full rounded-xl bg-neon py-3 font-semibold text-neon-foreground shadow-neon transition hover:brightness-110"
      >
        Save profile
      </button>

      {user && (
        <button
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
