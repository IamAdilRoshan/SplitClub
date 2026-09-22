import React, { useState } from "react";
import {
  Camera,
  Search,
  Coffee,
  Car,
  Utensils,
  Plus,
  Home,
  Users,
  UserCheck,
  FolderLock,
  ArrowRight,
  Clock,
  X,
  Receipt,
  Scan,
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
  // Interactive State
  const [activeCard, setActiveCard] = useState<0 | 1>(0); // 0: Budget Pace, 1: Social Net
  const [activeHub, setActiveHub] = useState<number>(1); // Default to Active Rooms (1)
  const [showLedgerPreview, setShowLedgerPreview] = useState<boolean>(true);
  const [activeNavTab, setActiveNavTab] = useState<string>("home");
  const [quickLogOpen, setQuickLogOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);

  // Budget Pace state
  const [spentAmount, setSpentAmount] = useState<number>(2000);
  const totalCap = 6000;
  const budgetPercentage = Math.min(100, Math.round((spentAmount / totalCap) * 100));

  // Quick spend handler
  const handleQuickSpend = (title: string, amount: number) => {
    setSpentAmount((prev) => prev + amount);
    toast.success(`Logged ${title} (₹${amount})`, {
      description: `Updated total monthly spend to ₹${(spentAmount + amount).toLocaleString()}`,
    });
  };

  // Folder Hub definitions
  const hubs = [
    {
      id: 0,
      line1: "Solo",
      line2: "Street",
      tabColor: "bg-[#A3E635]", // Electric Lime
      items: [
        { title: "Chai & Maskabun", amount: 65 },
        { title: "Biryani Express", amount: 320 },
      ],
    },
    {
      id: 1,
      line1: "Active",
      line2: "Rooms",
      tabColor: "bg-[#FB7185]", // Coral / Peach
      items: [
        { title: "Auto Ride", amount: 40, icon: "car" },
        { title: "Snacks", amount: 110, icon: "food" },
      ],
    },
    {
      id: 2,
      line1: "Settled",
      line2: "Archives",
      tabColor: "bg-[#38BDF8]", // Sky Blue
      items: [
        { title: "Starbucks Coffee", amount: 450 },
        { title: "Airport Cab", amount: 620 },
      ],
    },
    {
      id: 3,
      line1: "Vault",
      line2: "History",
      tabColor: "bg-[#94A3B8]", // Muted Slate
      items: [
        { title: "Monthly Grocery Share", amount: 1200 },
      ],
    },
  ];

  return (
    <div className="relative min-h-screen w-full bg-[#F8F9FA] text-[#0F172A] font-sans antialiased overflow-x-hidden selection:bg-[#A3E635]/30">
      {/* -------------------------------------------------------------
          CANVAS & AURA: Ultra-soft, diffuse ambient background glows
          ------------------------------------------------------------- */}
      {/* Pale Lime (#ECFCCB) top-left */}
      <div className="pointer-events-none fixed -top-16 -left-16 h-80 w-80 rounded-full bg-[#ECFCCB]/60 blur-[90px] z-0" />
      {/* Faint Lavender/Sky (#EEF2FF) center-right */}
      <div className="pointer-events-none fixed top-1/3 -right-16 h-80 w-80 rounded-full bg-[#EEF2FF]/80 blur-[90px] z-0" />
      {/* Soft Cyan (#E0F2FE) bottom-left */}
      <div className="pointer-events-none fixed bottom-10 -left-16 h-80 w-80 rounded-full bg-[#E0F2FE]/70 blur-[90px] z-0" />

      {/* -------------------------------------------------------------
          MAIN CONTAINER: Fixed mobile layout constrained to max-w-md
          ------------------------------------------------------------- */}
      <div className="relative z-10 mx-auto min-h-screen max-w-md px-6 pt-10 pb-32 flex flex-col justify-between">
        
        {/* TOP CONTENT SECTION */}
        <div className="space-y-6">

          {/* =========================================================
              1. TOP APP BAR
              ========================================================= */}
          <header className="flex items-center justify-between">
            {/* Left: User Avatar + Greeting */}
            <div className="flex items-center gap-3">
              {/* Circular slate avatar badge */}
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-800 text-white font-bold text-sm shadow-sm ring-2 ring-white">
                {userName.charAt(0)}
              </div>

              <div>
                <h1 className="text-sm font-extrabold text-[#0F172A] tracking-tight font-display">
                  Hey {userName}
                </h1>
                <p className="text-xs font-medium text-[#64748B]">
                  Cycle: {cycleDaysLeft} days left.
                </p>
              </div>
            </div>

            {/* Right: Frosted Capsule Controls */}
            <div className="flex items-center gap-2">
              {/* [Scan] Capsule Button */}
              <button
                type="button"
                onClick={() => (onOpenScan ? onOpenScan() : toast.info("Scan camera ready"))}
                className="flex items-center gap-1.5 rounded-full border border-white/90 bg-white/80 backdrop-blur-xl px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] shadow-[0_4px_16px_rgba(0,0,0,0.02)] hover:bg-white transition active:scale-95"
              >
                <Scan className="h-3.5 w-3.5 text-slate-700 stroke-[2.2]" />
                <span>Scan</span>
              </button>

              {/* Circular Frosted Search Button */}
              <button
                type="button"
                onClick={() => setSearchOpen((prev) => !prev)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/90 bg-white/80 backdrop-blur-xl text-slate-700 shadow-[0_4px_16px_rgba(0,0,0,0.02)] hover:bg-white transition active:scale-95"
                aria-label="Search"
              >
                <Search className="h-4 w-4 stroke-[2.2]" />
              </button>
            </div>
          </header>

          {/* Search Bar Collapsible Overlay */}
          {searchOpen && (
            <div className="animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="relative">
                <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search dining rooms or friends…"
                  className="w-full rounded-2xl border border-slate-200/70 bg-slate-100/90 backdrop-blur-xl pl-10 pr-4 py-2.5 text-xs text-slate-900 placeholder-slate-400 shadow-sm outline-none focus:ring-2 focus:ring-lime-400"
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

          {/* =========================================================
              2. HERO SECTION (SWIPABLE BUDGET PACE CARD - ZERO MASCOT)
              ========================================================= */}
          <section className="relative mt-2">
            {/* Main Swipable Card - Clean top border with ZERO mascot */}
            <div
              className="relative overflow-hidden rounded-3xl border border-white/90 bg-white/80 backdrop-blur-xl shadow-[0_12px_40px_rgba(0,0,0,0.03)] transition-all duration-300 cursor-pointer select-none"
              onClick={() => setActiveCard((prev) => (prev === 0 ? 1 : 0))}
            >
              {/* CARD A: Monthly Budget Pace */}
              {activeCard === 0 && (
                <div className="p-6 space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
                  {/* Header Row */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
                      MONTHLY BUDGET PACE
                    </span>
                    <span className="rounded-full bg-slate-100/90 border border-slate-200/50 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                      {budgetPercentage}%
                    </span>
                  </div>

                  {/* Spend Metric */}
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-[#0F172A] font-display tracking-tight">
                      ₹{spentAmount.toLocaleString()}
                    </span>
                    <span className="text-sm font-medium text-[#64748B]">
                      / ₹{totalCap.toLocaleString()} spent
                    </span>
                  </div>

                  {/* Pacing Slider with Pin Indicator */}
                  <div className="pt-2 pb-1">
                    <div className="relative h-2.5 w-full rounded-full bg-slate-100 overflow-visible">
                      {/* Smooth Electric Lime Gradient Fill */}
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-lime-300 to-lime-400 transition-all duration-500 shadow-sm"
                        style={{ width: `${budgetPercentage}%` }}
                      />

                      {/* Black Circular Pin Node */}
                      <div
                        className="absolute -top-6 -translate-x-1/2 transition-all duration-500 flex flex-col items-center"
                        style={{ left: `${Math.max(10, Math.min(90, budgetPercentage))}%` }}
                      >
                        <div className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white shadow-md font-mono">
                          {budgetPercentage}%
                        </div>
                        <div className="w-2 h-2 rounded-full bg-slate-900 mt-0.5 ring-2 ring-white" />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* CARD B: Social Net Position */}
              {activeCard === 1 && (
                <div className="p-6 space-y-4 animate-in fade-in slide-in-from-left-4 duration-300">
                  {/* Header Row */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
                      SOCIAL NET POSITION
                    </span>
                    <span className="rounded-full bg-emerald-50 border border-emerald-200/60 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                      All Good / Positive
                    </span>
                  </div>

                  {/* Spend Metric */}
                  <div className="space-y-1">
                    <div className="text-2xl font-bold text-emerald-600 font-display tracking-tight">
                      Owed: +₹1,420
                    </div>
                    <div className="text-sm font-medium text-[#FB7185]">
                      vs Owe: -₹340
                    </div>
                  </div>

                  {/* Pacing bar fallback */}
                  <div className="pt-1 flex items-center gap-2">
                    <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden flex">
                      <div className="w-[80%] bg-emerald-400 h-full rounded-l-full" />
                      <div className="w-[20%] bg-rose-400 h-full rounded-r-full" />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Swipe Indicators (2 subtle centered pill dots) */}
            <div className="flex items-center justify-center gap-1.5 mt-3">
              <button
                type="button"
                onClick={() => setActiveCard(0)}
                className={`h-1.5 transition-all duration-300 ${
                  activeCard === 0 ? "w-5 bg-slate-800 rounded-full" : "w-1.5 bg-slate-300 rounded-full hover:bg-slate-400"
                }`}
                aria-label="Card A"
              />
              <button
                type="button"
                onClick={() => setActiveCard(1)}
                className={`h-1.5 transition-all duration-300 ${
                  activeCard === 1 ? "w-5 bg-slate-800 rounded-full" : "w-1.5 bg-slate-300 rounded-full hover:bg-slate-400"
                }`}
                aria-label="Card B"
              />
            </div>
          </section>

          {/* =========================================================
              3. RECENT SPENDS MICRO-PILLS
              ========================================================= */}
          <section className="space-y-3 pt-1">
            {/* Header */}
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold text-[#0F172A] uppercase tracking-wider">
                Recent Spends
              </h2>
              <button
                type="button"
                onClick={() => (onOpenCreate ? onOpenCreate() : toast.info("Log drawer"))}
                className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] transition flex items-center gap-1 group"
              >
                <span>Tap to Log</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform text-slate-400" />
              </button>
            </div>

            {/* Horizontal Snap Row with 3 Frosted Micro-Cards */}
            <div className="flex items-center gap-3 overflow-x-auto no-scrollbar py-1 scroll-smooth">
              {/* Chai (₹20) — Amber warm tint icon badge */}
              <button
                type="button"
                onClick={() => handleQuickSpend("Chai", 20)}
                className="flex shrink-0 items-center gap-2.5 rounded-2xl border border-white/80 bg-white/80 backdrop-blur-xl px-3.5 py-2.5 shadow-[0_4px_20px_rgba(0,0,0,0.02)] transition hover:bg-white hover:shadow-md active:scale-95 text-left"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100/70 text-amber-700 border border-amber-200/50">
                  <Coffee className="h-4 w-4 stroke-[2.2]" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#0F172A] leading-tight">Chai</p>
                  <p className="text-[11px] font-medium text-[#64748B] font-mono">(₹20)</p>
                </div>
              </button>

              {/* Auto (₹40) — Sky cool tint icon badge */}
              <button
                type="button"
                onClick={() => handleQuickSpend("Auto Ride", 40)}
                className="flex shrink-0 items-center gap-2.5 rounded-2xl border border-white/80 bg-white/80 backdrop-blur-xl px-3.5 py-2.5 shadow-[0_4px_20px_rgba(0,0,0,0.02)] transition hover:bg-white hover:shadow-md active:scale-95 text-left"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-100/70 text-sky-700 border border-sky-200/50">
                  <Car className="h-4 w-4 stroke-[2.2]" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#0F172A] leading-tight">Auto</p>
                  <p className="text-[11px] font-medium text-[#64748B] font-mono">(₹40)</p>
                </div>
              </button>

              {/* Snacks (₹60) — Orange tint icon badge */}
              <button
                type="button"
                onClick={() => handleQuickSpend("Snacks", 60)}
                className="flex shrink-0 items-center gap-2.5 rounded-2xl border border-white/80 bg-white/80 backdrop-blur-xl px-3.5 py-2.5 shadow-[0_4px_20px_rgba(0,0,0,0.02)] transition hover:bg-white hover:shadow-md active:scale-95 text-left"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-100/70 text-orange-700 border border-orange-200/50">
                  <Utensils className="h-4 w-4 stroke-[2.2]" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#0F172A] leading-tight">Snacks</p>
                  <p className="text-[11px] font-medium text-[#64748B] font-mono">(₹60)</p>
                </div>
              </button>
            </div>
          </section>

          {/* =========================================================
              4. 2x2 FOLDER HUBS GRID + FLOATING LEDGER POPOVER
              ========================================================= */}
          <section className="relative space-y-3 pt-2">
            {/* Header */}
            <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Your Hubs
            </h2>

            {/* 2x2 Grid with Asymmetric Folder Ear Tab Silhouette */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              {hubs.map((hub) => {
                const isActive = activeHub === hub.id;
                return (
                  <div
                    key={hub.id}
                    onClick={() => {
                      setActiveHub(hub.id);
                      setShowLedgerPreview(true);
                    }}
                    className="relative cursor-pointer group transition-transform active:scale-[0.98]"
                  >
                    {/* Asymmetric Top Ear Tab protruding smoothly from top-left */}
                    <div
                      className={`w-24 h-5 rounded-t-xl ${hub.tabColor} shadow-2xs z-10 transition-colors`}
                    />

                    {/* Folder Card Main Body */}
                    <div
                      className={`rounded-b-2xl rounded-tr-2xl border bg-white/80 backdrop-blur-xl p-4 shadow-[0_12px_40px_rgba(0,0,0,0.03)] transition-all ${
                        isActive
                          ? "border-slate-800 ring-2 ring-slate-800/10 bg-white"
                          : "border-white/90 hover:border-slate-300"
                      }`}
                    >
                      <div className="text-sm font-bold text-[#0F172A] leading-snug font-display">
                        {hub.line1}
                        <br />
                        {hub.line2}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* DIRECTIVE 4: Floating Ledger Popover (Absolute Positioned Card floating over Hubs) */}
            {showLedgerPreview && (
              <div className="absolute right-0 top-10 z-30 w-56 sm:w-64 bg-white/95 backdrop-blur-2xl border border-white/90 shadow-[0_12px_40px_rgba(0,0,0,0.08)] rounded-2xl p-3.5 space-y-2 text-xs text-slate-800 animate-in fade-in zoom-in-95 duration-200">
                <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-[11px] font-medium text-slate-400">Ledger</span>
                  <button
                    type="button"
                    onClick={() => setShowLedgerPreview(false)}
                    className="text-slate-400 hover:text-slate-600 text-[10px] font-bold"
                  >
                    Close
                  </button>
                </div>

                {/* Line items 1:1 with reference */}
                <div className="space-y-2 pt-0.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-slate-700">
                      <Car className="w-4 h-4 text-slate-600" />
                      <span className="font-semibold text-slate-800">Auto Ride</span>
                    </div>
                    <span className="font-mono font-medium text-slate-600">(40)</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-slate-700">
                      <Utensils className="w-4 h-4 text-slate-600" />
                      <span className="font-semibold text-slate-800">Snacks</span>
                    </div>
                    <span className="font-mono font-medium text-slate-600">(110)</span>
                  </div>
                </div>
              </div>
            )}
          </section>

        </div>

        {/* =========================================================
            5. BOTTOM FLOATING NAVIGATION DOCK
            ========================================================= */}
        <nav
          className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-3rem)] max-w-xs z-30 rounded-full border border-white/90 bg-white/85 backdrop-blur-xl px-4 py-2 shadow-lg flex items-center justify-between select-none"
          aria-label="Bottom Navigation"
        >
          {/* 1. Home (Lime active tint) */}
          <button
            type="button"
            onClick={() => setActiveNavTab("home")}
            className={`flex flex-col items-center justify-center p-1 rounded-full transition-colors ${
              activeNavTab === "home" ? "text-slate-950 font-bold" : "text-slate-400 hover:text-slate-600"
            }`}
            aria-label="Home"
          >
            <div
              className={`p-1.5 rounded-full transition-all ${
                activeNavTab === "home" ? "bg-lime-300 text-slate-950 shadow-xs" : ""
              }`}
            >
              <Home className="h-4 w-4 stroke-[2.4]" />
            </div>
            <span className="text-[9px] font-bold mt-0.5">Home</span>
          </button>

          {/* 2. Rooms */}
          <button
            type="button"
            onClick={() => {
              setActiveNavTab("rooms");
              if (onOpenJoin) onOpenJoin();
            }}
            className={`flex flex-col items-center justify-center p-1 rounded-full transition-colors ${
              activeNavTab === "rooms" ? "text-slate-950 font-bold" : "text-slate-400 hover:text-slate-600"
            }`}
            aria-label="Rooms"
          >
            <div
              className={`p-1.5 rounded-full transition-all ${
                activeNavTab === "rooms" ? "bg-lime-300 text-slate-950 shadow-xs" : ""
              }`}
            >
              <Users className="h-4 w-4 stroke-[2.4]" />
            </div>
            <span className="text-[9px] font-bold mt-0.5">Rooms</span>
          </button>

          {/* 3. Floating Lime Quick-Log Circle (+) */}
          <div className="relative -mt-6">
            <button
              type="button"
              onClick={() => {
                setQuickLogOpen(true);
                if (onOpenCreate) onOpenCreate();
              }}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-tr from-lime-300 to-lime-400 text-slate-950 shadow-[0_8px_24px_rgba(163,230,53,0.3)] transition hover:brightness-105 active:scale-95"
              aria-label="Quick Log"
            >
              <Plus className="h-6 w-6 stroke-[3]" />
            </button>
          </div>

          {/* 4. Friends */}
          <button
            type="button"
            onClick={() => {
              setActiveNavTab("friends");
              toast.info("Friends settlement ledger");
            }}
            className={`flex flex-col items-center justify-center p-1 rounded-full transition-colors ${
              activeNavTab === "friends" ? "text-slate-950 font-bold" : "text-slate-400 hover:text-slate-600"
            }`}
            aria-label="Friends"
          >
            <div
              className={`p-1.5 rounded-full transition-all ${
                activeNavTab === "friends" ? "bg-lime-300 text-slate-950 shadow-xs" : ""
              }`}
            >
              <UserCheck className="h-4 w-4 stroke-[2.4]" />
            </div>
            <span className="text-[9px] font-bold mt-0.5">Friends</span>
          </button>

          {/* 5. Vault */}
          <button
            type="button"
            onClick={() => {
              setActiveNavTab("vault");
              toast.info("Vault History");
            }}
            className={`flex flex-col items-center justify-center p-1 rounded-full transition-colors ${
              activeNavTab === "vault" ? "text-slate-950 font-bold" : "text-slate-400 hover:text-slate-600"
            }`}
            aria-label="Vault"
          >
            <div
              className={`p-1.5 rounded-full transition-all ${
                activeNavTab === "vault" ? "bg-lime-300 text-slate-950 shadow-xs" : ""
              }`}
            >
              <FolderLock className="h-4 w-4 stroke-[2.4]" />
            </div>
            <span className="text-[9px] font-bold mt-0.5">Vault</span>
          </button>
        </nav>

        {/* DIRECTIVE 2: Pure Daylight Frosted Glass Quick Log Modal */}
        {quickLogOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/30 backdrop-blur-md p-4 animate-in fade-in duration-200">
            <div className="w-full max-w-sm rounded-[32px] border border-white/90 bg-white/95 backdrop-blur-2xl p-6 shadow-2xl space-y-4 text-slate-900 animate-in slide-in-from-bottom-6 duration-300">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-lime-100 text-lime-800">
                    <Plus className="w-5 h-5 stroke-[2.5]" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 font-display">Quick Log Spend</h3>
                    <p className="text-xs text-slate-500">Record a personal or group item</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setQuickLogOpen(false)}
                  className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleQuickSpend("Chai", 20);
                    setQuickLogOpen(false);
                  }}
                  className="p-3 rounded-2xl border border-slate-200/70 bg-slate-100/80 hover:bg-lime-50 hover:border-lime-300 transition text-center space-y-1"
                >
                  <Coffee className="w-5 h-5 mx-auto text-amber-600" />
                  <p className="text-xs font-bold text-slate-800">Chai</p>
                  <p className="text-[10px] font-mono text-slate-500">₹20</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleQuickSpend("Auto Ride", 40);
                    setQuickLogOpen(false);
                  }}
                  className="p-3 rounded-2xl border border-slate-200/70 bg-slate-100/80 hover:bg-lime-50 hover:border-lime-300 transition text-center space-y-1"
                >
                  <Car className="w-5 h-5 mx-auto text-sky-600" />
                  <p className="text-xs font-bold text-slate-800">Auto</p>
                  <p className="text-[10px] font-mono text-slate-500">₹40</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleQuickSpend("Snacks", 60);
                    setQuickLogOpen(false);
                  }}
                  className="p-3 rounded-2xl border border-slate-200/70 bg-slate-100/80 hover:bg-lime-50 hover:border-lime-300 transition text-center space-y-1"
                >
                  <Utensils className="w-5 h-5 mx-auto text-orange-600" />
                  <p className="text-xs font-bold text-slate-800">Snacks</p>
                  <p className="text-[10px] font-mono text-slate-500">₹60</p>
                </button>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setQuickLogOpen(false);
                    if (onOpenCreate) onOpenCreate();
                  }}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-lime-300 to-lime-400 text-slate-900 font-extrabold text-xs shadow-[0_8px_24px_rgba(163,230,53,0.3)] hover:brightness-105 active:scale-98 transition flex items-center justify-center gap-2"
                >
                  <Receipt className="w-4 h-4" /> Launch Full Room Split
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
