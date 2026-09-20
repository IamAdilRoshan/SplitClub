import { useState, useEffect, useRef } from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  Loader2,
  LogOut,
  QrCode,
  Sliders,
  ShieldCheck,
  User,
  UtensilsCrossed,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth, type UserProfile } from "@/context/AuthContext";
import { getProfile, saveProfile as saveLocalProfile } from "@/lib/splitclub";
import { AvatarCropModal } from "./avatar-crop-modal";

const PRESET_AVATARS = [
  { emoji: "⚡", label: "Lightning" },
  { emoji: "🚀", label: "Rocket" },
  { emoji: "💎", label: "Diamond" },
  { emoji: "🏆", label: "Settler" },
  { emoji: "☕", label: "Coffee" },
  { emoji: "🍕", label: "Pizza" },
  { emoji: "🥑", label: "Avocado" },
  { emoji: "🍩", label: "Donut" },
];

export function SettingsForm({ onSuccess }: { onSuccess?: () => void }) {
  const { user, profile: authProfile, updateProfile, uploadAvatarBlob, signOut } = useAuth();
  const local = getProfile();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(authProfile?.displayName || local.name || "");
  const [upiId, setUpiId] = useState(authProfile?.upiId || local.upi || "");
  const [avatarUrl, setAvatarUrl] = useState(authProfile?.avatarUrl || local.avatarUrl || "");
  const [defaultTipPercent, setDefaultTipPercent] = useState<number>(
    authProfile?.defaultTipPercent ?? local.defaultTipPercent ?? 0
  );
  const [roundingEnabled, setRoundingEnabled] = useState<boolean>(
    authProfile?.roundingEnabled ?? local.roundingEnabled ?? true
  );
  const [defaultSplitMode, setDefaultSplitMode] = useState<"itemized" | "equal">(
    authProfile?.defaultSplitMode ?? local.defaultSplitMode ?? "itemized"
  );
  const [monthlyCap, setMonthlyCap] = useState<string>(
    String(authProfile?.monthlyCap || local.monthlyCap || 6000)
  );

  const [uploading, setUploading] = useState(false);
  const [selectedCropImage, setSelectedCropImage] = useState<string | null>(null);

  useEffect(() => {
    if (authProfile) {
      setDisplayName(authProfile.displayName || "");
      setUpiId(authProfile.upiId || "");
      setAvatarUrl(authProfile.avatarUrl || "");
      setDefaultTipPercent(authProfile.defaultTipPercent ?? 0);
      setRoundingEnabled(authProfile.roundingEnabled ?? true);
      setDefaultSplitMode(authProfile.defaultSplitMode ?? "itemized");
      setMonthlyCap(String(authProfile.monthlyCap || 6000));
    }
  }, [authProfile]);

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!user) {
      toast.error("Please sign in to upload custom profile photos.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setSelectedCropImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCropSave = async (blob: Blob) => {
    setUploading(true);
    try {
      const publicUrl = await uploadAvatarBlob(blob);
      setAvatarUrl(publicUrl);
      setSelectedCropImage(null);
      toast.success("Profile photo updated & saved!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Avatar upload failed.");
    } finally {
      setUploading(false);
    }
  };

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
      roundingEnabled,
      defaultSplitMode,
      monthlyCap: capNum,
    };

    saveLocalProfile({
      name: displayName.trim(),
      monthlyCap: capNum,
      upi: patch.upiId,
      avatarUrl: patch.avatarUrl,
      defaultTipPercent: patch.defaultTipPercent,
      roundingEnabled: patch.roundingEnabled,
      defaultSplitMode: patch.defaultSplitMode,
    });

    await updateProfile(patch);
    toast.success("Profile & preferences saved!");
    if (onSuccess) onSuccess();
  };

  const email = user?.email || authProfile?.email || "Guest Session";
  const googleAvatar = user?.user_metadata?.["avatar_url"];

  // Dynamic live UPI QR payload
  const cleanUpi = upiId.trim();
  const upiQrUrl = cleanUpi
    ? `https://api.qrserver.com/v1/create-qr-code/?size=180x180&bgcolor=12161F&color=00F5D4&data=${encodeURIComponent(
        `upi://pay?pa=${cleanUpi}&pn=${encodeURIComponent(displayName || "Host")}&cu=INR`
      )}`
    : "";

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png, image/jpeg, image/webp"
        onChange={handleAvatarFileChange}
        className="hidden"
      />

      {/* User Avatar Badge Header */}
      <div className="flex flex-col items-center justify-center text-center space-y-3 p-4 rounded-2xl border border-neon/30 bg-background/60 backdrop-blur">
        <div className="relative group">
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-3xl border-2 border-neon/50 bg-neon/10 text-3xl font-bold text-neon shadow-neon transition transform hover:scale-105">
            {uploading ? (
              <Loader2 className="h-8 w-8 animate-spin text-neon" />
            ) : avatarUrl ? (
              avatarUrl.length <= 4 ? (
                <span>{avatarUrl}</span>
              ) : (
                <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" />
              )
            ) : (
              <span>{displayName.slice(0, 2).toUpperCase() || "SC"}</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-neon text-neon-foreground shadow transition hover:scale-110 disabled:opacity-50"
            title="Upload photo to Supabase storage"
            aria-label="Upload photo"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-1">
          <h3 className="text-xl font-bold text-foreground">{displayName || "Your Name"}</h3>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-0.5 text-xs text-emerald-400 font-medium">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            {email}
          </div>
        </div>
      </div>

      {/* Avatar Presets & Custom Upload Button */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
            Avatar &amp; Photo Options
          </label>
          {user && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-xs text-neon font-medium hover:underline flex items-center gap-1"
            >
              <Camera className="h-3 w-3" /> Upload Photo
            </button>
          )}
        </div>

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
              Google Photo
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

      {/* Core Profile Inputs */}
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
            Full Display Name
          </label>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Rahul Sharma"
            className="input-base"
          />
        </div>

        {/* Saved Payee UPI ID & Live Dynamic QR Code Preview */}
        <div className="space-y-3 rounded-2xl border border-border p-3.5 bg-background/50">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
              Saved Payee UPI VPA (Auto-fills on Bill Creation)
            </label>
            <input
              value={upiId}
              onChange={(e) => setUpiId(e.target.value.trim())}
              placeholder="rahul@oksbi"
              className="input-base font-mono text-neon"
            />
            <p className="text-[11px] text-muted-foreground">
              Your saved UPI ID automatically sets as the payee VPA whenever you host a room.
            </p>
          </div>

          {/* Dynamic Live UPI QR Code Verification Preview */}
          {cleanUpi ? (
            <div className="glass-card flex items-center gap-4 p-3 border-neon/30 bg-card/60">
              <img
                src={upiQrUrl}
                alt={`UPI QR for ${cleanUpi}`}
                className="h-24 w-24 rounded-xl border border-border bg-background p-1"
              />
              <div className="space-y-1 text-xs">
                <span className="flex items-center gap-1.5 font-bold text-neon uppercase tracking-wider text-[10px]">
                  <QrCode className="h-3.5 w-3.5 text-neon" /> Verified Live UPI QR
                </span>
                <p className="font-mono text-foreground text-xs font-semibold break-all">
                  {cleanUpi}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Scan this live test QR code using GPay, PhonePe, or Paytm to verify payments land in your account.
                </p>
              </div>
            </div>
          ) : null}
        </div>

        {/* Default Split Mode Selector */}
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
            Default Split Preference
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDefaultSplitMode("itemized")}
              className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-xs font-semibold transition ${
                defaultSplitMode === "itemized"
                  ? "border-neon bg-neon/20 text-neon shadow-neon"
                  : "border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              Itemized Claiming
            </button>
            <button
              type="button"
              onClick={() => setDefaultSplitMode("equal")}
              className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-xs font-semibold transition ${
                defaultSplitMode === "equal"
                  ? "border-neon bg-neon/20 text-neon shadow-neon"
                  : "border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              Equal Split
            </button>
          </div>
        </div>

        {/* Settlement Rounding & Default Tip */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
              Default Service Tip
            </label>
            <div className="flex gap-1.5">
              {[0, 5, 10].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setDefaultTipPercent(pct)}
                  className={`flex-1 rounded-xl border py-2 text-xs font-semibold transition ${
                    defaultTipPercent === pct
                      ? "border-neon bg-neon/20 text-neon shadow-neon"
                      : "border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
              Settlement Rounding
            </label>
            <button
              type="button"
              onClick={() => setRoundingEnabled((v) => !v)}
              className={`flex w-full items-center justify-center gap-2 rounded-xl border py-2 text-xs font-semibold transition ${
                roundingEnabled
                  ? "border-neon bg-neon/20 text-neon shadow-neon"
                  : "border-border text-muted-foreground"
              }`}
            >
              {roundingEnabled ? "Round to nearest ₹1" : "Exact Decimals"}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
            Monthly Spend Cap / Budget (₹)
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

      {selectedCropImage && (
        <AvatarCropModal
          imageSrc={selectedCropImage}
          onCropSave={handleCropSave}
          onClose={() => setSelectedCropImage(null)}
        />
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
            <Sliders className="h-5 w-5 text-neon" />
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
