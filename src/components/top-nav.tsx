import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { LogIn } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { SettingsModal } from "./settings-modal";

interface TopNavProps {
  onOpenSettings?: () => void;
}

export function TopNav({ onOpenSettings }: TopNavProps) {
  const { user, profile, signInWithGoogle } = useAuth();
  const [localSettingsOpen, setLocalSettingsOpen] = useState(false);

  const displayName = profile?.displayName || "User";
  const avatarUrl = profile?.avatarUrl || "";
  const initials = (displayName || "User")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleAvatarClick = () => {
    if (onOpenSettings) {
      onOpenSettings();
    } else {
      setLocalSettingsOpen(true);
    }
  };

  return (
    <>
      <header className="relative flex items-center justify-between gap-4 border-b border-white/5 pb-4 pt-2">
        {/* Brand Mark: SplitClub + Volt Lime Status Dot */}
        <Link to="/" className="flex items-center gap-2 group">
          <span className="h-2.5 w-2.5 rounded-full bg-[#CCFF00] shadow-[0_0_8px_#CCFF00] animate-pulse" />
          <span className="text-xl font-extrabold tracking-tight text-white font-display">
            SplitClub
          </span>
        </Link>

        {/* Right Actions: Circular Avatar Button */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleAvatarClick}
            className="relative h-10 w-10 overflow-hidden rounded-full border-2 border-zinc-700 bg-zinc-800 transition hover:border-zinc-500 shrink-0 cursor-pointer"
            aria-label="Profile settings"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName || "Profile"}
                className="block h-full w-full object-cover"
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-sm font-bold text-zinc-300 font-mono">
                {initials}
              </span>
            )}
          </button>

          {!user ? (
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#CCFF00]/40 bg-[#CCFF00]/10 px-3.5 py-1.5 text-xs font-semibold text-[#CCFF00] hover:bg-[#CCFF00]/20 transition"
            >
              <LogIn className="h-3.5 w-3.5" /> Sign In
            </button>
          ) : null}
        </div>
      </header>

      {!onOpenSettings && (
        <SettingsModal
          isOpen={localSettingsOpen}
          onClose={() => setLocalSettingsOpen(false)}
        />
      )}
    </>
  );
}

