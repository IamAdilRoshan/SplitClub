import { useState, useEffect } from "react";
import {
  Check,
  CheckCircle2,
  LogOut,
  Pencil,
  Sparkles,
  User,
  Utensils,
  Wallet,
  X,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth, type UserProfile } from "@/context/AuthContext";
import { getProfile, saveProfile as saveLocalProfile } from "@/lib/splitclub";

const PRESET_AVATARS = [
  { emoji: "🍕", label: "Pizza Lover" },
  { emoji: "🍔", label: "Burger Boss" },
  { emoji: "🥗", label: "Veggie Champ" },
  { emoji: "🥑", label: "Avocado" },
  { emoji: "🌮", label: "Taco Lover" },
  { emoji: "🍣", label: "Sushi Master" },
  { emoji: "☕", label: "Coffee Addict" },
  { emoji: "🍩", label: "Donut Club" },
  { emoji: "🏆", label: "Bill Settler" },
];

export const DIETARY_OPTIONS = [
  { id: "Veg 🌿", label: "Veg", badge: "🌿" },
  { id: "Non-Veg 🍖", label: "Non-Veg", badge: "🍖" },
  { id: "Vegan 🌱", label: "Vegan", badge: "🌱" },
  { id: "Halal 🌙", label: "Halal", badge: "🌙" },
  { id: "Jain 🥑", label: "Jain", badge: "🥑" },
  { id: "Gluten-Free 🌾", label: "Gluten-Free", badge: "🌾" },
];

export function SettingsForm({
  onSuccess,
}: {
  onSuccess?: () => void;
}) {
  const { user, profile: authProfile, updateProfile, signOut } = useAuth();
  const local = getProfile();

  const [displayName, setDisplayName] = useState(authProfile?.displayName || local.name || "");
  const [upiId, setUpiId] = useState(authProfile?.upiId || local.upi || "");
  const [avatarUrl, setAvatarUrl] = useState(authProfile?.avatarUrl || local.avatarUrl || "");
  const [defaultTipPercent, setDefaultTipPercent] = useState<number>(
    authProfile?.defaultTipPercent ?? local.defaultTipPercent ?? 0
  );
  const [dietaryTag, setDietaryTag] = useState<string>(
    authProfile?.dietaryTag || local.dietaryTag || ""
  );
  const [monthlyCap, setMonthlyCap] = useState<string>(
    String(authProfile?.monthlyCap || local.monthlyCap || 6000)
  );

  useEffect(() => {
    if (authProfile) {
      setDisplayName(authProfile.displayName || "");
      setUpiId(authProfile.upiId || "");
      setAvatarUrl(authProfile.avatarUrl || "");
      setDefaultTipPercent(authProfile.defaultTipPercent ?? 0);
      setDietaryTag(authProfile.dietaryTag || "");
      setMonthlyCap(String(authProfile.monthlyCap || 6000));
    }
  }, [authProfile]);

  const handleSave = async () => {
    if (!displayName.trim()) {
      toast.error("Please enter a display name.");
      return;
    }
    const capNum = Number(monthlyCap) || 6000;
    const patch: Partial<UserProfile> = {
      displayName: displayName.trim(),
      upiId: upiId.trim() || undefined,
      avatarUrl: avatarUrl.trim() || undefined,
      defaultTipPercent,
      dietaryTag: dietaryTag || undefined,
      monthlyCap: capNum,
    };

    saveLocalProfile({
      name: displayName.trim(),
      monthlyCap: capNum,
      upi: patch.upiId,
      avatarUrl: patch.avatarUrl,
      defaultTipPercent: patch.defaultTipPercent,
      dietaryTag: patch.dietaryTag,
    });

    await updateProfile(patch);
    toast.success("Profile & preferences updated successfully!");
    if (onSuccess) onSuccess();
  };

  const email = user?.email || authProfile?.email || "Guest Session";
  const googleAvatar = user?.user_metadata?.["avatar_url"];

  return (
    <div className="space-y-6">
      {/* User Header Badge */}
      <div className="flex flex-col items-center justify-center text-center space-y-3 p-4 rounded-2xl border border-neon/30 bg-background/60 backdrop-blur">
        <div className="relative group">
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-3xl border-2 border-neon/50 bg-neon/10 text-3xl font-bold text-neon shadow-neon transition transform hover:scale-105">
            {avatarUrl ? (
              avatarUrl.length <= 4 ? (
                <span>{avatarUrl}</span>
              ) : (
                <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" />
              )
            ) : (
              <span>{displayName.slice(0, 2).toUpperCase() || "SC"}</span>
            )}
          </div>
          {dietaryTag && (
            <span className="absolute -bottom-1 -right-1 rounded-full bg-background border border-neon/50 px-2 py-0.5 text-xs font-bold shadow">
              {dietaryTag.split(" ")[1] || dietaryTag}
            </span>
          )}
        </div>

        <div className="space-y-1">
          <h3 className="text-xl font-bold text-foreground">{displayName || "Your Name"}</h3>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-0.5 text-xs text-emerald-400 font-medium">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            {email}
          </div>
        </div>
      </div>

      {/* Avatar Selector Presets */}
      <div className="space-y-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
          Choose Profile Avatar / Emoji
        </label>
        <div className="flex flex-wrap gap-2">
          {googleAvatar && (
            <button
              type="button"
              onClick={() => setAvatarUrl(googleAvatar)}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                avatarUrl === googleAvatar
                  ? "border-neon bg-neon/20 text-neon shadow-neon"
                  : "border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              <img src={googleAvatar} alt="Google" className="h-4 w-4 rounded-full object-cover" />
              Google Picture
            </button>
          )}

          {PRESET_AVATARS.map((item) => (
            <button
              key={item.emoji}
              type="button"
              onClick={() => setAvatarUrl(item.emoji)}
              className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                avatarUrl === item.emoji
                  ? "border-neon bg-neon/20 text-neon shadow-neon"
                  : "border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>{item.emoji}</span>
              <span className="text-[11px]">{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Profile Info Form */}
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
            Display Name
          </label>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Rahul Sharma"
            className="input-base"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
            Persistent UPI VPA (Auto-fills on Bill Creation)
          </label>
          <input
            value={upiId}
            onChange={(e) => setUpiId(e.target.value.trim())}
            placeholder="rahul@oksbi"
            className="input-base font-mono text-neon"
          />
          <p className="text-[11px] text-muted-foreground">
            Saved UPI ID auto-populates as default host payee VPA when creating table rooms.
          </p>
        </div>

        {/* Dietary Preference Badges */}
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
            Dietary Tag (Shown in Party Rooms)
          </label>
          <div className="grid grid-cols-3 gap-2">
            {DIETARY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDietaryTag(dietaryTag === opt.id ? "" : opt.id)}
                className={`flex items-center justify-center gap-1.5 rounded-xl border p-2.5 text-xs font-semibold transition ${
                  dietaryTag === opt.id
                    ? "border-neon bg-neon/20 text-neon shadow-neon"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>{opt.badge}</span>
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Default Tip Selector */}
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
            Default Restaurant Tip / Service Charge
          </label>
          <div className="grid grid-cols-3 gap-2">
            {[0, 5, 10].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => setDefaultTipPercent(pct)}
                className={`rounded-xl border py-2 text-xs font-semibold transition ${
                  defaultTipPercent === pct
                    ? "border-neon bg-neon/20 text-neon shadow-neon"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {pct === 0 ? "No Tip (0%)" : `${pct}% Tip`}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
            Monthly Dining Spend Cap (₹)
          </label>
          <input
            value={monthlyCap}
            onChange={(e) => setMonthlyCap(e.target.value.replace(/[^\d]/g, ""))}
            inputMode="numeric"
            placeholder="6000"
            className="input-base"
          />
        </div>
      </div>

      <button
        type="button"
        onClick={handleSave}
        className="w-full flex items-center justify-center gap-2 rounded-xl bg-neon py-3.5 font-semibold text-neon-foreground shadow-neon transition hover:brightness-110"
      >
        <Check className="h-4 w-4" /> Save Profile &amp; Preferences
      </button>

      {user && (
        <button
          type="button"
          onClick={() => {
            signOut();
            if (onSuccess) onSuccess();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-danger/40 bg-danger/10 py-3 text-xs font-semibold text-danger transition hover:bg-danger/20"
        >
          <LogOut className="h-4 w-4" /> Sign Out of Account
        </button>
      )}
    </div>
  );
}

export function SettingsModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md animate-in fade-in duration-200">
      <div className="glass-card relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-neon/40 p-6 shadow-2xl animate-in zoom-in-95 duration-200">
        <header className="mb-5 flex items-center justify-between border-b border-border/60 pb-4">
          <div className="flex items-center gap-2">
            <Utensils className="h-5 w-5 text-neon" />
            <h2 className="text-lg font-bold">User Settings &amp; Profile</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-card hover:text-foreground"
            aria-label="Close settings"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <SettingsForm onSuccess={onClose} />
      </div>
    </div>
  );
}
