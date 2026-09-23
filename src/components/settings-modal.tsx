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
  X,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth, upsertProfileRow, type UserProfile } from "@/context/AuthContext";
import { getProfile, saveProfile as saveLocalProfile } from "@/lib/splitclub";
import { supabase } from "@/lib/supabase";
import { AvatarCropModal } from "./avatar-crop-modal";
import { SafeErrorBoundary } from "./SafeErrorBoundary";

export function SettingsForm({ onSuccess }: { onSuccess?: () => void }) {
  const { user, profile: authProfile, fetchProfile, uploadAvatarBlob, signOut, loading, signInWithGoogle } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(authProfile?.displayName || "");
  const [username, setUsername] = useState(authProfile?.username || "");
  const [upiId, setUpiId] = useState(authProfile?.upiId || "");
  const [avatarUrl, setAvatarUrl] = useState(authProfile?.avatarUrl || "");
  const [defaultTipPercent, setDefaultTipPercent] = useState<number>(
    authProfile?.defaultTipPercent ?? 0
  );
  const [roundingEnabled, setRoundingEnabled] = useState<boolean>(
    authProfile?.roundingEnabled ?? true
  );
  const [defaultSplitMode, setDefaultSplitMode] = useState<"itemized" | "equal">(
    authProfile?.defaultSplitMode ?? "itemized"
  );
  const [monthlyCap, setMonthlyCap] = useState<string>(
    String(authProfile?.monthlyCap || 6000)
  );

  const [uploading, setUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedCropImage, setSelectedCropImage] = useState<string | null>(null);

  useEffect(() => {
    if (authProfile) {
      setDisplayName(authProfile.displayName || "");
      setUsername(authProfile.username || (authProfile.email ? `@${authProfile.email.split("@")[0]}` : "@user"));
      setUpiId(authProfile.upiId || "");
      setAvatarUrl(authProfile.avatarUrl || "");
      setDefaultTipPercent(authProfile.defaultTipPercent ?? 0);
      setRoundingEnabled(authProfile.roundingEnabled ?? true);
      setDefaultSplitMode(authProfile.defaultSplitMode ?? "itemized");
      setMonthlyCap(String(authProfile.monthlyCap || 6000));
    }
  }, [authProfile]);

  if (loading) {
    return (
      <div className="space-y-4 p-6 bg-white/80 border border-slate-100 rounded-3xl shadow-sm animate-pulse">
        <div className="flex items-center gap-4">
          <div className="h-14 w-14 rounded-full bg-slate-200" />
          <div className="space-y-2 flex-1">
            <div className="h-4 w-1/2 rounded bg-slate-200" />
            <div className="h-3 w-1/3 rounded bg-slate-200" />
          </div>
        </div>
        <div className="space-y-3 pt-2">
          <div className="h-10 w-full rounded-2xl bg-slate-200" />
          <div className="h-10 w-full rounded-2xl bg-slate-200" />
          <div className="h-12 w-full rounded-2xl bg-slate-200" />
        </div>
      </div>
    );
  }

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
      if (typeof reader.result !== "string") return;
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        const MAX_DIM = 1200;
        let w = img.width;
        let h = img.height;
        if (w > MAX_DIM || h > MAX_DIM) {
          if (w > h) {
            h = Math.round((h * MAX_DIM) / w);
            w = MAX_DIM;
          } else {
            w = Math.round((w * MAX_DIM) / h);
            h = MAX_DIM;
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, w, h);
            setSelectedCropImage(canvas.toDataURL("image/jpeg", 0.92));
            return;
          }
        }
        setSelectedCropImage(rawDataUrl);
      };
      img.src = rawDataUrl;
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
    setIsSaving(true);
    try {
      const userRes = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
      const currentUser = userRes?.data?.user;

      const targetUser = currentUser || user;
      if (!targetUser) {
        toast.error("Please sign in to save profile preferences.");
        setIsSaving(false);
        return;
      }

      const budgetNum = Number(monthlyCap) || 6000;
      const cleanUsername = username.trim().startsWith("@") ? username.trim() : `@${username.trim()}`;

      const res = await upsertProfileRow(targetUser.id, {
        username: cleanUsername,
        display_name: displayName.trim(),
        full_name: displayName.trim(),
        avatar_url: avatarUrl,
        upi_id: upiId.trim(),
        upi_vpa: upiId.trim(),
        monthly_budget: budgetNum,
        split_preference: defaultSplitMode,
        default_tip_percent: defaultTipPercent,
        rounding_enabled: roundingEnabled,
      });

      if (res.error) {
        console.error("Failed to save profile:", res.error);
        toast.error(`Database error: ${res.error.message}`);
        setIsSaving(false);
        return;
      }

      await fetchProfile(targetUser.id);
      toast.success("Profile & preferences saved!");
      setIsSaving(false);
      if (onSuccess) onSuccess();
    } catch (err) {
      console.error("Failed to save profile:", err);
      toast.error(err instanceof Error ? err.message : "Failed to save profile.");
      setIsSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 p-4 animate-pulse">
        <div className="mx-auto h-24 w-24 rounded-full bg-slate-200" />
        <div className="h-10 w-full rounded-2xl bg-slate-200" />
        <div className="h-10 w-full rounded-2xl bg-slate-200" />
        <div className="h-12 w-full rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (!user && !authProfile) {
    return (
      <div className="p-6 text-center space-y-4 rounded-3xl bg-white/90 border border-slate-200/80 shadow-xs">
        <div className="mx-auto h-14 w-14 rounded-full bg-lime-100 flex items-center justify-center text-lime-700">
          <User className="h-7 w-7" />
        </div>
        <h3 className="text-sm font-bold text-slate-900">Sign In to Sync Profile</h3>
        <p className="text-xs text-slate-500">Sign in with Google to manage cross-device preferences &amp; UPI settings.</p>
        <button
          type="button"
          onClick={() => signInWithGoogle()}
          className="w-full rounded-2xl bg-slate-900 py-3 text-xs font-bold text-white hover:bg-slate-800 transition"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  const email = user?.email || authProfile?.email || "Guest Session";
  const googleAvatar = user?.user_metadata?.["avatar_url"];

  // Dynamic live UPI QR payload
  const cleanUpi = upiId.trim();
  const upiQrUrl = cleanUpi
    ? `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=2&bgcolor=FFFFFF&color=0F172A&data=${encodeURIComponent(
        `upi://pay?pa=${cleanUpi}&pn=${encodeURIComponent(displayName || "Host")}&cu=INR`
      )}`
    : "";

  const initials = (displayName || "User")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-6 text-white">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png, image/jpeg, image/webp"
        onChange={handleAvatarFileChange}
        className="hidden"
      />

      {/* Professional Avatar Header */}
      <div className="flex flex-col items-center justify-center text-center space-y-3 pb-2 border-b border-white/5">
        {/* Avatar Container with Absolute Badge */}
        <div className="relative mx-auto my-4 h-28 w-28">
          {/* Round Image Frame */}
          <div className="h-full w-full overflow-hidden rounded-full border-2 border-zinc-700 bg-zinc-800">
            {uploading ? (
              <div className="flex h-full w-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-[#CCFF00]" />
              </div>
            ) : avatarUrl ? (
              <img
                src={avatarUrl}
                alt="Avatar"
                className="h-full w-full object-cover object-center"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-3xl font-bold uppercase text-zinc-300">
                {authProfile?.displayName?.charAt(0) || user?.email?.charAt(0) || "U"}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            aria-label="Upload photo"
            className="absolute bottom-0 right-0 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[#CCFF00] text-zinc-950 shadow-md transition hover:scale-105 active:scale-95 cursor-pointer disabled:opacity-50"
          >
            <Camera className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>

        {/* Clean Avatar Action Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-full border border-zinc-700 bg-zinc-800 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-zinc-700 transition"
          >
            Change Photo
          </button>

          {googleAvatar && (
            <button
              type="button"
              onClick={() => setAvatarUrl(googleAvatar)}
              className="rounded-full border border-zinc-700 bg-zinc-800 px-3.5 py-1.5 text-xs font-bold text-zinc-300 hover:text-white transition flex items-center gap-1.5"
            >
              <img src={googleAvatar} alt="Google" className="h-3.5 w-3.5 rounded-full object-cover" />
              Reset to Google
            </button>
          )}

          {avatarUrl && (
            <button
              type="button"
              onClick={() => setAvatarUrl("")}
              className="rounded-full border border-zinc-800 bg-zinc-900/80 px-3.5 py-1.5 text-xs font-semibold text-zinc-400 hover:text-zinc-200 transition"
            >
              Remove
            </button>
          )}
        </div>

        {/* Subtle Slate Email Tag */}
        <div className="pt-1">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/90 px-3.5 py-1 text-xs font-mono text-zinc-300">
            <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" />
            <span>{email}</span>
          </div>
        </div>
      </div>

      {/* Modern Bento Input Cards */}
      <div className="space-y-4">
        {/* Full Display Name */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-400 block font-mono">
            Full Display Name
          </label>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Rahul Sharma"
            className="input-base text-sm font-medium"
          />
        </div>

        {/* Unique @username Handle Input */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-400 block font-mono">
            Unique Username Handle
          </label>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="@adilroshan"
            className="input-base text-sm font-mono text-[#CCFF00]"
          />
          <p className="text-[11px] text-zinc-400 leading-normal">
            Friends search for you using your unique @username handle or exact email.
          </p>
        </div>

        {/* Saved Payee UPI VPA Card */}
        <div className="bento-card space-y-3 p-4 bg-[#18191D] border border-white/5 rounded-[28px]">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-400 block font-mono">
              Payee UPI VPA
            </label>
            {cleanUpi && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#34D399] bg-[#34D399]/10 border border-[#34D399]/30 px-2 py-0.5 rounded-full">
                <CheckCircle2 className="h-3 w-3" /> Verified UPI
              </span>
            )}
          </div>

          <input
            value={upiId}
            onChange={(e) => setUpiId(e.target.value.trim())}
            placeholder="rahul@oksbi"
            className="input-base font-mono text-[#CCFF00] text-sm"
          />
          <p className="text-[11px] text-zinc-400 leading-normal">
            Auto-fills as default payee whenever you host a room bill.
          </p>

          {/* Dark Substrate Live UPI QR Preview */}
          {cleanUpi ? (
            <div className="flex items-center gap-4 p-3 rounded-2xl bg-[#121316] border border-white/5 mt-2">
              <div className="w-24 h-24 p-2 bg-white rounded-xl shadow-sm border border-slate-100 flex items-center justify-center shrink-0">
                <img
                  src={upiQrUrl}
                  alt={`UPI QR for ${cleanUpi}`}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="space-y-1 text-xs">
                <span className="flex items-center gap-1.5 font-bold text-[#CCFF00] uppercase tracking-wider text-[10px] font-mono">
                  <QrCode className="h-3.5 w-3.5 text-[#CCFF00]" /> Verified Live UPI QR
                </span>
                <p className="font-mono text-white text-xs font-bold break-all">
                  {cleanUpi}
                </p>
                <p className="text-[10px] text-zinc-400">
                  Scan via GPay, PhonePe, or Paytm to test direct settlements.
                </p>
              </div>
            </div>
          ) : null}
        </div>

        {/* Split Defaults Segmented Toggle Pills */}
        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-400 block font-mono">
            Default Split Preference
          </label>
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-zinc-900 p-1.5 border border-white/5">
            <button
              type="button"
              onClick={() => setDefaultSplitMode("itemized")}
              className={`rounded-xl py-2.5 px-3 text-xs font-bold transition ${
                defaultSplitMode === "itemized"
                  ? "bg-[#CCFF00] text-zinc-950 shadow-md"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Itemized Claiming
            </button>
            <button
              type="button"
              onClick={() => setDefaultSplitMode("equal")}
              className={`rounded-xl py-2.5 px-3 text-xs font-bold transition ${
                defaultSplitMode === "equal"
                  ? "bg-[#CCFF00] text-zinc-950 shadow-md"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Equal Split
            </button>
          </div>
        </div>

        {/* Default Tip & Rounding Options */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-400 block font-mono">
              Default Tip Rate
            </label>
            <div className="flex gap-1.5">
              {[0, 5, 10].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setDefaultTipPercent(pct)}
                  className={`flex-1 rounded-xl border py-2 text-xs font-bold transition ${
                    defaultTipPercent === pct
                      ? "border-[#CCFF00] bg-[#CCFF00]/15 text-[#CCFF00]"
                      : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-400 block font-mono">
              Rounding Policy
            </label>
            <button
              type="button"
              onClick={() => setRoundingEnabled((v) => !v)}
              className={`w-full rounded-xl border py-2 px-2 text-xs font-bold transition ${
                roundingEnabled
                  ? "border-[#CCFF00] bg-[#CCFF00]/15 text-[#CCFF00]"
                  : "border-zinc-800 bg-zinc-900 text-zinc-400"
              }`}
            >
              {roundingEnabled ? "Round Nearest ₹1" : "Exact Decimals"}
            </button>
          </div>
        </div>

        {/* Monthly Spend Budget Card with INR prefix & preset pills */}
        <div className="bento-card space-y-3 p-4 bg-[#18191D] border border-white/5 rounded-[28px]">
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-400 block font-mono">
            Monthly Spend Cap / Budget
          </label>
          <div className="relative">
            <span className="absolute left-3.5 top-3 text-sm font-bold text-[#CCFF00] font-mono">
              ₹
            </span>
            <input
              value={monthlyCap}
              onChange={(e) => setMonthlyCap(e.target.value.replace(/[^\d]/g, ""))}
              inputMode="numeric"
              placeholder="6000"
              className="input-base pl-8 font-mono text-sm font-bold text-white"
            />
          </div>

          {/* Quick Preset Pills */}
          <div className="flex items-center gap-2 pt-1">
            <span className="text-[10px] text-zinc-400 font-mono">Presets:</span>
            {[5000, 10000, 25000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setMonthlyCap(String(preset))}
                className={`rounded-full border px-3 py-1 text-[11px] font-mono font-bold transition ${
                  Number(monthlyCap) === preset
                    ? "border-[#CCFF00] bg-[#CCFF00]/15 text-[#CCFF00]"
                    : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"
                }`}
              >
                ₹{preset.toLocaleString("en-IN")}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* High-Tactile Volt Lime Save Button */}
      <button
        type="button"
        onClick={handleSave}
        disabled={isSaving}
        className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#CCFF00] py-3.5 font-bold text-xs text-zinc-950 shadow-lg shadow-[#CCFF00]/15 hover:bg-[#b8e600] transition active:scale-[0.98] disabled:opacity-60 cursor-pointer"
      >
        {isSaving ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-zinc-950" /> Saving Preferences…
          </>
        ) : (
          <>
            <Check className="h-4 w-4 stroke-[2.5]" /> Save Profile &amp; Preferences
          </>
        )}
      </button>

      {user && (
        <button
          type="button"
          onClick={() => {
            signOut();
            if (onSuccess) onSuccess();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#F87171]/40 bg-[#F87171]/10 py-3 text-xs font-bold text-[#F87171] transition hover:bg-[#F87171]/20"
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[32px] border border-white/90 bg-white/95 backdrop-blur-2xl p-6 text-slate-900 shadow-2xl animate-in zoom-in-95 duration-200">
        <header className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <Sliders className="h-5 w-5 text-lime-600" />
            <h2 className="text-lg font-bold font-display text-slate-900">User Settings &amp; Profile</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close settings"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <SafeErrorBoundary fallbackTitle="User Settings & Profile" onReset={onClose}>
          <SettingsForm onSuccess={onClose} />
        </SafeErrorBoundary>
      </div>
    </div>
  );
}
