import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { LogIn, LogOut, Settings, Sparkles, UtensilsCrossed } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { SettingsModal } from "./settings-modal";

export function TopNav() {
  const { user, profile, signInWithGoogle, signOut } = useAuth();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const displayName = profile?.displayName || "Friend";
  const avatarUrl = profile?.avatarUrl || "";
  const dietaryTag = profile?.dietaryTag || "";
  const initials = displayName.slice(0, 2).toUpperCase() || "SC";

  return (
    <>
      <header className="relative flex items-center justify-between gap-4 border-b border-border/60 pb-4 pt-2">
        <Link to="/" className="flex items-center gap-2 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-neon/15 border border-neon/40 text-neon shadow-neon transition group-hover:scale-105">
            <UtensilsCrossed className="h-5 w-5" />
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight text-foreground">
              Split<span className="text-neon">Club</span>
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex items-center gap-2 rounded-2xl border border-neon/30 bg-card/80 p-1.5 pr-3 text-xs font-semibold text-foreground transition hover:border-neon/60 hover:bg-card shadow-sm"
            aria-label="Profile settings"
          >
            <div className="relative flex h-8 w-8 items-center justify-center overflow-hidden rounded-xl border border-neon/40 bg-neon/10 text-xs font-bold text-neon shadow-neon">
              {avatarUrl ? (
                avatarUrl.length <= 4 ? (
                  <span>{avatarUrl}</span>
                ) : (
                  <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" />
                )
              ) : (
                <span>{initials}</span>
              )}
            </div>

            <span className="max-w-28 truncate font-medium">{displayName}</span>

            {dietaryTag && (
              <span className="rounded-full bg-neon/15 px-1.5 py-0.5 text-[10px] font-bold text-neon">
                {dietaryTag.split(" ")[1] || dietaryTag}
              </span>
            )}
          </button>

          {!user ? (
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-neon/40 bg-neon/15 px-3 py-2 text-xs font-semibold text-neon shadow-neon hover:bg-neon/25 transition"
            >
              <LogIn className="h-3.5 w-3.5" /> Sign In
            </button>
          ) : null}
        </div>
      </header>

      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
