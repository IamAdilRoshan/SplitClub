import React, { useState } from "react";
import {
  Camera,
  Search,
  Plus,
  Home,
  Users,
  UserCheck,
  FolderLock,
  Coffee,
  Car,
  UtensilsCrossed,
  ArrowRight,
  X,
  Receipt,
} from "lucide-react";
import { toast } from "sonner";

export interface SplitClubDashboardProps {
  userName?: string;
  cycleDaysLeft?: number;
  onOpenScan?: () => void;
  onOpenCreate?: () => void;
  onOpenJoin?: () => void;
}

export function SplitClubDashboard({
  userName = "Adil Roshan",
  cycleDaysLeft = 9,
  onOpenScan,
  onOpenCreate,
  onOpenJoin,
}: SplitClubDashboardProps) {
  const [activeCard, setActiveCard] = useState<0 | 1>(0);
  const [selectedHub, setSelectedHub] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [activeNavTab, setActiveNavTab] = useState<string>("home");

  return (
    <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col justify-between overflow-x-hidden bg-[#F6F8F9] px-5 pt-12 pb-24 font-sans text-slate-900 antialiased selection:bg-lime-200">
      
      {/* 1. True Diffuse Ambient Background Glows */}
      <div className="pointer-events-none absolute -top-16 -left-16 h-80 w-80 rounded-full bg-[#D9F99D]/40 blur-[80px]" />
      <div className="pointer-events-none absolute top-36 -right-20 h-80 w-80 rounded-full bg-[#E0E7FF]/50 blur-[90px]" />
      <div className="pointer-events-none absolute bottom-20 left-4 h-72 w-72 rounded-full bg-[#E0F2FE]/45 blur-[80px]" />

      {/* 2. Top Header Bar */}
      <header className="relative z-10 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0F172A] text-sm font-bold text-white shadow-sm ring-2 ring-white">
            {userName.charAt(0)}
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-slate-900">Hey {userName}</h1>
            <p className="text-xs text-slate-400">Cycle: {cycleDaysLeft} days left.</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => (onOpenScan ? onOpenScan() : toast.info("Scan camera ready"))}
            className="flex items-center gap-1.5 rounded-full border border-white/80 bg-white/70 px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-[0_2px_8px_rgba(0,0,0,0.02)] backdrop-blur-md active:scale-95 transition-transform"
          >
            <Camera className="h-3.5 w-3.5 text-slate-700" />
            <span>Scan</span>
          </button>
          <button
            type="button"
            onClick={() => setSearchOpen((prev) => !prev)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/70 text-slate-700 shadow-[0_2px_8px_rgba(0,0,0,0.02)] backdrop-blur-md active:scale-95 transition-transform"
            aria-label="Search"
          >
            <Search className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Search Bar Collapsible Overlay */}
      {searchOpen && (
        <div className="relative z-20 mt-3 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="relative">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search dining rooms or friends…"
              className="w-full rounded-2xl border border-slate-200/70 bg-white/90 backdrop-blur-xl pl-10 pr-4 py-2.5 text-xs text-slate-900 placeholder-slate-400 shadow-sm outline-none focus:ring-2 focus:ring-lime-400"
              autoFocus
            />
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* 3. Hero Card with Radiant Gradient Border & Soft Mesh Inset */}
      <div className="relative z-10 mt-6 cursor-pointer select-none" onClick={() => setActiveCard((prev) => (prev === 0 ? 1 : 0))}>
        <div className="relative rounded-[32px] p-[1.5px] bg-gradient-to-r from-[#D9F99D] via-[#EEF2FF] to-[#DDD6FE] shadow-[0_16px_36px_-10px_rgba(163,230,53,0.22)]">
          <div className="relative overflow-hidden rounded-[30.5px] bg-white/85 p-6 backdrop-blur-2xl">
            
            {/* Subtle internal bleeds */}
            <div className="pointer-events-none absolute -top-10 -left-10 h-32 w-32 rounded-full bg-lime-300/30 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-10 -right-10 h-32 w-32 rounded-full bg-indigo-200/30 blur-2xl" />

            <div className="relative z-10">
              {activeCard === 0 ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold tracking-wider uppercase text-slate-400">
                      Monthly Budget Pace
                    </span>
                    <span className="rounded-full bg-slate-100/90 border border-slate-200/50 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                      33%
                    </span>
                  </div>

                  <div className="mt-3 flex items-baseline gap-1.5 text-3xl font-black tracking-tight text-slate-900">
                    <span>₹2,000</span>
                    <span className="text-sm font-medium text-slate-400">/ ₹6,000 spent</span>
                  </div>

                  {/* Gradient Progress Bar */}
                  <div className="relative mt-5 h-2.5 w-full rounded-full bg-slate-100">
                    <div 
                      className="h-full rounded-full bg-gradient-to-r from-[#A3E635] to-[#84CC16] shadow-[0_2px_8px_rgba(163,230,53,0.5)] transition-all duration-500" 
                      style={{ width: '33%' }}
                    />
                    <div 
                      className="absolute top-1/2 -mt-2 h-4 w-4 -ml-2 rounded-full border-2 border-white bg-slate-950 shadow-md transition-all duration-500"
                      style={{ left: '33%' }}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold tracking-wider uppercase text-slate-400">
                      Social Net Position
                    </span>
                    <span className="rounded-full bg-emerald-50 border border-emerald-200/50 px-2.5 py-0.5 text-xs font-bold text-emerald-600">
                      Positive
                    </span>
                  </div>

                  <div className="mt-3 text-3xl font-black tracking-tight text-slate-900">
                    Owed: <span className="text-emerald-600">+₹1,420</span>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-slate-400">
                    vs Owe: <span className="text-rose-500 font-bold">-₹340</span>
                  </p>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Carousel indicator dots */}
        <div className="mt-3 flex justify-center gap-1.5">
          <button 
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveCard(0);
            }} 
            className={`h-1.5 rounded-full transition-all duration-300 ${activeCard === 0 ? 'w-6 bg-slate-800' : 'w-1.5 bg-slate-300'}`} 
            aria-label="Card A"
          />
          <button 
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveCard(1);
            }} 
            className={`h-1.5 rounded-full transition-all duration-300 ${activeCard === 1 ? 'w-6 bg-slate-800' : 'w-1.5 bg-slate-300'}`} 
            aria-label="Card B"
          />
        </div>
      </div>

      {/* 4. Recent Spends Horizontal Track */}
      <section className="relative z-10 mt-6">
        <div className="flex items-center justify-between text-xs font-bold text-slate-800 mb-2.5">
          <span>RECENT SPENDS</span>
          <button
            type="button"
            onClick={() => (onOpenCreate ? onOpenCreate() : toast.info("Log room"))}
            className="text-[11px] font-semibold text-slate-400 hover:text-slate-600 flex items-center gap-0.5"
          >
            Tap to Log <ArrowRight className="h-3 w-3 ml-0.5" />
          </button>
        </div>

        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar">
          {[
            { label: 'Chai', amount: '₹20', icon: Coffee, bg: 'bg-amber-100/70', color: 'text-amber-800' },
            { label: 'Auto', amount: '₹40', icon: Car, bg: 'bg-sky-100/70', color: 'text-sky-800' },
            { label: 'Snacks', amount: '₹60', icon: UtensilsCrossed, bg: 'bg-orange-100/70', color: 'text-orange-800' }
          ].map((spend, i) => (
            <button 
              key={i}
              type="button"
              onClick={() => toast.success(`Logged ${spend.label} (${spend.amount})`)}
              className="flex min-w-[108px] flex-1 items-center gap-2.5 rounded-2xl border border-white/90 bg-white/75 p-2.5 shadow-[0_4px_16px_rgba(0,0,0,0.02)] backdrop-blur-md active:scale-95 transition-transform text-left"
            >
              <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${spend.bg} ${spend.color}`}>
                <spend.icon className="h-4 w-4 stroke-[2.2]" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800">{spend.label}</p>
                <p className="text-[11px] font-medium text-slate-400">({spend.amount})</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 5. Clean 2x2 Folder Hubs Grid (Fixed Anatomy) */}
      <section className="relative z-10 mt-6">
        <div className="flex items-center justify-between text-xs font-bold text-slate-800 mb-3">
          <span>YOUR HUBS</span>
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          {/* Hub 1: Solo Street */}
          <div 
            onClick={() => setSelectedHub(selectedHub === 'solo' ? null : 'solo')}
            className="group relative cursor-pointer overflow-hidden rounded-2xl border border-white/90 bg-gradient-to-b from-[#ECFCCB]/50 to-white/90 p-4 shadow-[0_8px_20px_rgba(0,0,0,0.02)] backdrop-blur-lg active:scale-95 transition-transform"
          >
            <div className="h-1.5 w-10 rounded-full bg-[#A3E635] mb-3" />
            <h3 className="text-sm font-bold text-slate-900 leading-tight">Solo</h3>
            <p className="text-xs font-medium text-slate-400">Street</p>
          </div>

          {/* Hub 2: Active Rooms */}
          <div 
            onClick={() => setSelectedHub(selectedHub === 'rooms' ? null : 'rooms')}
            className="group relative cursor-pointer overflow-hidden rounded-2xl border border-white/90 bg-gradient-to-b from-[#FFE4E6]/50 to-white/90 p-4 shadow-[0_8px_20px_rgba(0,0,0,0.02)] backdrop-blur-lg active:scale-95 transition-transform"
          >
            <div className="h-1.5 w-10 rounded-full bg-[#FB7185] mb-3" />
            <h3 className="text-sm font-bold text-slate-900 leading-tight">Active</h3>
            <p className="text-xs font-medium text-slate-400">Rooms</p>
          </div>

          {/* Hub 3: Settled Archives */}
          <div 
            onClick={() => setSelectedHub(selectedHub === 'settled' ? null : 'settled')}
            className="group relative cursor-pointer overflow-hidden rounded-2xl border border-white/90 bg-gradient-to-b from-[#E0F2FE]/50 to-white/90 p-4 shadow-[0_8px_20px_rgba(0,0,0,0.02)] backdrop-blur-lg active:scale-95 transition-transform"
          >
            <div className="h-1.5 w-10 rounded-full bg-[#38BDF8] mb-3" />
            <h3 className="text-sm font-bold text-slate-900 leading-tight">Settled</h3>
            <p className="text-xs font-medium text-slate-400">Archives</p>
          </div>

          {/* Hub 4: Vault History */}
          <div 
            onClick={() => setSelectedHub(selectedHub === 'vault' ? null : 'vault')}
            className="group relative cursor-pointer overflow-hidden rounded-2xl border border-white/90 bg-gradient-to-b from-[#F1F5F9]/80 to-white/90 p-4 shadow-[0_8px_20px_rgba(0,0,0,0.02)] backdrop-blur-lg active:scale-95 transition-transform"
          >
            <div className="h-1.5 w-10 rounded-full bg-[#94A3B8] mb-3" />
            <h3 className="text-sm font-bold text-slate-900 leading-tight">Vault</h3>
            <p className="text-xs font-medium text-slate-400">History</p>
          </div>
        </div>

        {/* 6. Floating Ledger Popover (Rendered OUTSIDE the grid so it doesn't break it) */}
        {selectedHub && (
          <div className="mt-3.5 rounded-2xl border border-white/90 bg-white/85 p-3.5 shadow-[0_12px_30px_rgba(0,0,0,0.04)] backdrop-blur-xl animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700 pb-2 border-b border-slate-100">
              <span className="capitalize">{selectedHub} Ledger</span>
              <button type="button" onClick={() => setSelectedHub(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-2.5 space-y-2 text-xs">
              <div className="flex justify-between items-center text-slate-700">
                <span className="flex items-center gap-2"><Car className="h-3.5 w-3.5 text-slate-400" /> Auto Ride</span>
                <span className="font-semibold text-slate-900">₹40</span>
              </div>
              <div className="flex justify-between items-center text-slate-700">
                <span className="flex items-center gap-2"><Coffee className="h-3.5 w-3.5 text-slate-400" /> Snacks</span>
                <span className="font-semibold text-slate-900">₹110</span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 7. Floating Bottom Navigation Dock */}
      <nav className="fixed inset-x-5 bottom-4 z-50 mx-auto max-w-sm flex items-center justify-between rounded-full border border-white/80 bg-white/85 px-6 py-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.06)] backdrop-blur-2xl">
        <button
          type="button"
          onClick={() => setActiveNavTab("home")}
          className={`flex flex-col items-center gap-0.5 ${
            activeNavTab === "home" ? "text-[#65A30D]" : "text-slate-400 hover:text-slate-600"
          }`}
        >
          <Home className="h-5 w-5 stroke-[2.2]" />
          <span className="text-[10px] font-bold">Home</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveNavTab("rooms");
            if (onOpenJoin) onOpenJoin();
          }}
          className={`flex flex-col items-center gap-0.5 ${
            activeNavTab === "rooms" ? "text-[#65A30D]" : "text-slate-400 hover:text-slate-600"
          }`}
        >
          <Users className="h-5 w-5 stroke-[2]" />
          <span className="text-[10px] font-medium">Rooms</span>
        </button>

        {/* Floating Center (+) with Real Lime Glow */}
        <button
          type="button"
          onClick={() => (onOpenCreate ? onOpenCreate() : toast.info("Create room"))}
          className="-mt-6 flex h-12 w-12 items-center justify-center rounded-full border-2 border-white bg-gradient-to-tr from-[#A3E635] to-[#BEF264] text-slate-950 shadow-[0_8px_20px_rgba(163,230,53,0.55)] active:scale-90 transition-transform"
        >
          <Plus className="h-6 w-6 stroke-[2.5]" />
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveNavTab("friends");
            toast.info("Friends ledger");
          }}
          className={`flex flex-col items-center gap-0.5 ${
            activeNavTab === "friends" ? "text-[#65A30D]" : "text-slate-400 hover:text-slate-600"
          }`}
        >
          <UserCheck className="h-5 w-5 stroke-[2]" />
          <span className="text-[10px] font-medium">Friends</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveNavTab("vault");
            toast.info("Vault history");
          }}
          className={`flex flex-col items-center gap-0.5 ${
            activeNavTab === "vault" ? "text-[#65A30D]" : "text-slate-400 hover:text-slate-600"
          }`}
        >
          <FolderLock className="h-5 w-5 stroke-[2]" />
          <span className="text-[10px] font-medium">Vault</span>
        </button>
      </nav>

    </div>
  );
}

export default SplitClubDashboard;
