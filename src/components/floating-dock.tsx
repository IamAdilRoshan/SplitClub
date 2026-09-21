import { useState } from "react";
import { Home, Receipt, Plus, TrendingUp, User, Camera, QrCode } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";

interface FloatingDockProps {
  activeTab?: "home" | "rooms" | "analytics" | "profile";
  onOpenScan?: () => void;
  onOpenJoin?: () => void;
  onOpenSettings?: () => void;
}

export function FloatingDock({
  activeTab = "home",
  onOpenScan,
  onOpenJoin,
  onOpenSettings,
}: FloatingDockProps) {
  const navigate = useNavigate();
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);

  const handleCenterFabClick = () => {
    if (onOpenScan) {
      onOpenScan();
    } else {
      setQuickMenuOpen((v) => !v);
    }
  };

  return (
    <>
      {/* Quick Actions Popup Menu when FAB is toggled */}
      {quickMenuOpen && (
        <div className="fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              if (onOpenScan) onOpenScan();
              else navigate({ to: "/create" });
            }}
            className="flex items-center gap-2.5 rounded-full border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-bold text-white shadow-xl hover:bg-zinc-800 transition active:scale-95"
          >
            <Camera className="h-4 w-4 text-[#CCFF00]" />
            <span>Scan Receipt OCR</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              if (onOpenJoin) onOpenJoin();
            }}
            className="flex items-center gap-2.5 rounded-full border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-bold text-white shadow-xl hover:bg-zinc-800 transition active:scale-95"
          >
            <QrCode className="h-4 w-4 text-[#CCFF00]" />
            <span>Join 6-Letter Room Code</span>
          </button>
        </div>
      )}

      {/* Centered Fixed Floating Dock */}
      <nav
        className="fixed bottom-6 left-1/2 -translate-x-1/2 w-[90%] max-w-md bg-zinc-950/85 backdrop-blur-xl border border-zinc-800/90 rounded-full px-5 py-2.5 flex items-center justify-between z-50 shadow-2xl"
        aria-label="Bottom Navigation"
      >
        {/* Item 1: Home */}
        <button
          type="button"
          onClick={() => navigate({ to: "/" })}
          className={`flex flex-col items-center justify-center p-2 rounded-full transition ${
            activeTab === "home" ? "text-[#CCFF00]" : "text-zinc-400 hover:text-zinc-200"
          }`}
          aria-label="Home"
        >
          <Home className="h-5 w-5" />
          <span className="text-[10px] font-semibold mt-0.5">Home</span>
        </button>

        {/* Item 2: Rooms / Splits */}
        <button
          type="button"
          onClick={() => navigate({ to: "/" })}
          className={`flex flex-col items-center justify-center p-2 rounded-full transition ${
            activeTab === "rooms" ? "text-[#CCFF00]" : "text-zinc-400 hover:text-zinc-200"
          }`}
          aria-label="Rooms"
        >
          <Receipt className="h-5 w-5" />
          <span className="text-[10px] font-semibold mt-0.5">Rooms</span>
        </button>

        {/* Item 3: Center Floating Action Button (FAB) */}
        <div className="relative -top-4">
          <button
            type="button"
            onClick={handleCenterFabClick}
            className="h-12 w-12 rounded-full bg-[#CCFF00] text-zinc-950 flex items-center justify-center font-bold shadow-lg shadow-[#CCFF00]/25 active:scale-95 transition hover:brightness-110"
            aria-label="Quick Action"
          >
            <Plus className="h-6 w-6 stroke-[2.5]" />
          </button>
        </div>

        {/* Item 4: Analytics */}
        <button
          type="button"
          onClick={() => navigate({ to: "/" })}
          className={`flex flex-col items-center justify-center p-2 rounded-full transition ${
            activeTab === "analytics" ? "text-[#CCFF00]" : "text-zinc-400 hover:text-zinc-200"
          }`}
          aria-label="Analytics"
        >
          <TrendingUp className="h-5 w-5" />
          <span className="text-[10px] font-semibold mt-0.5">Analytics</span>
        </button>

        {/* Item 5: Vault / Settings */}
        <button
          type="button"
          onClick={() => {
            if (onOpenSettings) onOpenSettings();
            else navigate({ to: "/settings" });
          }}
          className={`flex flex-col items-center justify-center p-2 rounded-full transition ${
            activeTab === "profile" ? "text-[#CCFF00]" : "text-zinc-400 hover:text-zinc-200"
          }`}
          aria-label="Profile Settings"
        >
          <User className="h-5 w-5" />
          <span className="text-[10px] font-semibold mt-0.5">Vault</span>
        </button>
      </nav>
    </>
  );
}
