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
  ArrowUpRight,
  Sparkles,
  CheckCircle2,
  X,
  ArrowRight,
  Clock,
  TrendingUp,
  Receipt,
  QrCode,
  ShieldCheck,
  ChevronRight,
  SlidersHorizontal,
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
  userName = "Adil",
  cycleDaysLeft = 9,
  onOpenScan,
  onOpenCreate,
  onOpenJoin,
}: SplitClubDashboardProps) {
  // Interactive State Management
  const [activeCard, setActiveCard] = useState<0 | 1>(0); // 0: Budget Pace, 1: Social Net
  const [activeHub, setActiveHub] = useState<number>(1); // Default to Active Rooms (1)
  const [showLedgerPreview, setShowLedgerPreview] = useState<boolean>(true);
  const [activeNavTab, setActiveNavTab] = useState<string>("home");
  const [quickLogOpen, setQuickLogOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);

  // Dynamic budget state for demonstration
  const [spentAmount, setSpentAmount] = useState<number>(2000);
  const totalCap = 6000;
  const budgetPercentage = Math.min(100, Math.round((spentAmount / totalCap) * 100));

  // Quick log spend handler
  const handleQuickSpend = (title: string, amount: number) => {
    setSpentAmount((prev) => prev + amount);
    toast.success(`Logged ${title} (₹${amount}) to your ledger!`, {
      description: `Monthly spend updated to ₹${(spentAmount + amount).toLocaleString()}`,
    });
  };

  // Hub definitions
  const hubs = [
    {
      id: 0,
      title: "Solo Street",
      subtitle: "Personal Spends",
      earColor: "bg-[#A3E635]", // Electric Lime
      earBorder: "border-[#90d828]",
      badge: "3 items",
      items: [
        { icon: Coffee, title: "Chai & Maskabun", amount: 65, time: "Today, 10:15 AM", category: "Amber" },
        { icon: Utensils, title: "Biryani Express", amount: 320, time: "Yesterday", category: "Orange" },
      ],
    },
    {
      id: 1,
      title: "Active Rooms",
      subtitle: "Open Table Bills",
      earColor: "bg-[#FB7185]", // Coral / Rose
      earBorder: "border-[#f4536c]",
      badge: "2 Live",
      items: [
        { icon: Car, title: "Auto Ride", amount: 40, time: "2h ago", category: "Sky" },
        { icon: Utensils, title: "Snacks & Drinks", amount: 110, time: "4h ago", category: "Orange" },
      ],
    },
    {
      id: 2,
      title: "Settled Archives",
      subtitle: "Past Clearances",
      earColor: "bg-[#38BDF8]", // Sky Blue
      earBorder: "border-[#20acee]",
      badge: "12 Clear",
      items: [
        { icon: Coffee, title: "Starbucks Coffee", amount: 450, time: "Sep 18", category: "Amber" },
        { icon: Car, title: "Airport Cab", amount: 620, time: "Sep 15", category: "Sky" },
      ],
    },
    {
      id: 3,
      title: "Vault History",
      subtitle: "Monthly Audits",
      earColor: "bg-[#94A3B8]", // Muted Slate
      earBorder: "border-[#7d8fa7]",
      badge: "Sep Cycle",
      items: [
        { icon: Utensils, title: "Monthly Grocery Share", amount: 1200, time: "Sep 01", category: "Orange" },
      ],
    },
  ];

  const currentHubData = hubs.find((h) => h.id === activeHub) || hubs[1];

  return (
    <div className="relative min-h-screen w-full bg-[#F8F9FA] text-[#0F172A] font-sans antialiased overflow-x-hidden selection:bg-[#A3E635]/30">
      {/* -------------------------------------------------------------
          CANVAS & AURA: Ultra-soft, diffuse ambient background glows
          ------------------------------------------------------------- */}
      {/* Pale Lime (#ECFCCB) top-left */}
      <div className="pointer-events-none fixed -top-16 -left-16 h-80 w-80 rounded-full bg-[#ECFCCB]/70 blur-[90px] z-0" />
      {/* Faint Indigo (#EEF2FF) center-right */}
      <div className="pointer-events-none fixed top-1/3 -right-16 h-80 w-80 rounded-full bg-[#EEF2FF]/80 blur-[90px] z-0" />
      {/* Soft Cyan (#E0F2FE) bottom-left */}
      <div className="pointer-events-none fixed bottom-10 -left-16 h-80 w-80 rounded-full bg-[#E0F2FE]/70 blur-[90px] z-0" />

      {/* -------------------------------------------------------------
          MAIN CONTAINER: Mobile constrained layout (max-w-md mx-auto)
          ------------------------------------------------------------- */}
      <div className="relative z-10 mx-auto min-h-screen max-w-md px-6 pt-10 pb-32 flex flex-col justify-between">
        
        {/* TOP SECTION: Header + Hero Carousel + Micro Spends + Hubs */}
        <div className="space-y-6">

          {/* =========================================================
              1. TOP HEADER
              ========================================================= */}
          <header className="flex items-center justify-between">
            {/* Left: User Avatar + Greeting */}
            <div className="flex items-center gap-3">
              {/* Neutral slate ring avatar */}
              <div className="relative flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 ring-2 ring-slate-200/80 shadow-sm overflow-hidden">
                <img
                  src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80"
                  alt={userName}
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    // Fallback to stylized SVG avatar if image unloads
                    (e.target as HTMLElement).style.display = "none";
                  }}
                />
                <div className="absolute inset-0 flex items-center justify-center bg-slate-800 text-white text-xs font-bold font-mono">
                  {userName.charAt(0)}
                </div>
              </div>

              <div>
                <h1 className="text-lg font-extrabold text-[#0F172A] tracking-tight font-display">
                  Hey {userName}
                </h1>
                <p className="text-xs font-medium text-[#64748B] flex items-center gap-1">
                  <Clock className="w-3 h-3 text-slate-400 inline" />
                  Cycle: <span className="font-semibold text-slate-700">{cycleDaysLeft} days left.</span>
                </p>
              </div>
            </div>

            {/* Right: Frosted Pill Controls */}
            <div className="flex items-center gap-2">
              {/* [Scan] Trigger Button */}
              <button
                type="button"
                onClick={() => (onOpenScan ? onOpenScan() : toast.info("Scan camera ready"))}
                className="flex items-center gap-1.5 rounded-full border border-white/90 bg-white/70 backdrop-blur-xl px-3.5 py-1.5 text-xs font-bold text-slate-800 shadow-[0_4px_16px_rgba(0,0,0,0.03)] hover:bg-white hover:shadow-md transition active:scale-95"
              >
                <Camera className="h-3.5 w-3.5 text-slate-700 stroke-[2.2]" />
                <span>Scan</span>
              </button>

              {/* Search Icon Button */}
              <button
                type="button"
                onClick={() => setSearchOpen((prev) => !prev)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/90 bg-white/70 backdrop-blur-xl text-slate-700 shadow-[0_4px_16px_rgba(0,0,0,0.03)] hover:bg-white hover:shadow-md transition active:scale-95"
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
                  placeholder="Search dining rooms, friends, or transactions…"
                  className="w-full rounded-2xl border border-white/90 bg-white/90 backdrop-blur-xl pl-10 pr-4 py-2.5 text-xs text-slate-800 placeholder-slate-400 shadow-sm outline-none focus:ring-2 focus:ring-[#A3E635]"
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
              2. SWIPABLE HERO CAROUSEL + MASCOT ANCHOR SLOT
              ========================================================= */}
          <section className="relative mt-2">
            {/* Mascot Anchor Slot: Fixed absolute position top: -24px, left: -12px */}
            <div
              id="mascot-slot"
              className="absolute -top-6 -left-3 w-24 h-24 z-20 pointer-events-none select-none"
            >
              {/* Custom Mascot Illustration (Rex - The split dino) */}
              <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-md overflow-visible">
                <g transform="translate(0, 0)">
                  {/* Tail */}
                  <path
                    d="M 22 72 Q 10 75 14 62 Q 20 66 26 68 Z"
                    fill="#86EFAC"
                    stroke="#15803D"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                  {/* Body Back & Head */}
                  <path
                    d="M 26 68 C 24 50 30 28 52 24 C 70 20 80 32 78 44 C 76 52 68 56 60 56 C 54 56 50 62 48 70 C 44 76 34 76 26 68 Z"
                    fill="#86EFAC"
                    stroke="#15803D"
                    strokeWidth="3"
                    strokeLinejoin="round"
                  />
                  {/* Dorsal Spikes */}
                  <path d="M 32 34 L 28 26 L 38 30 Z" fill="#FDE047" stroke="#15803D" strokeWidth="2" />
                  <path d="M 44 26 L 42 18 L 50 22 Z" fill="#FDE047" stroke="#15803D" strokeWidth="2" />
                  <path d="M 58 24 L 60 16 L 66 22 Z" fill="#FDE047" stroke="#15803D" strokeWidth="2" />
                  
                  {/* Cute Belly */}
                  <path
                    d="M 36 60 C 38 48 46 44 54 48 C 50 64 42 70 36 60 Z"
                    fill="#FEF08A"
                  />
                  
                  {/* Eyes (Happy Closed Arch ^ ^) */}
                  <path d="M 54 36 Q 58 30 62 36" fill="none" stroke="#0F172A" strokeWidth="3" strokeLinecap="round" />
                  <path d="M 68 36 Q 72 30 76 36" fill="none" stroke="#0F172A" strokeWidth="3" strokeLinecap="round" />
                  
                  {/* Rosy Cheeks */}
                  <circle cx="50" cy="40" r="4.5" fill="#FB7185" opacity="0.6" />
                  <circle cx="78" cy="40" r="4.5" fill="#FB7185" opacity="0.6" />

                  {/* Open Happy Smile */}
                  <path d="M 58 42 Q 66 52 74 42 Z" fill="#FB7185" stroke="#0F172A" strokeWidth="2" />
                  
                  {/* Left Arm leaning over card edge */}
                  <path
                    d="M 46 54 C 42 60 40 68 50 68 C 54 68 52 58 48 54 Z"
                    fill="#86EFAC"
                    stroke="#15803D"
                    strokeWidth="2.5"
                  />
                  {/* Right Arm waving */}
                  <path
                    d="M 64 54 C 70 58 76 66 82 60 C 84 56 76 52 68 50 Z"
                    fill="#86EFAC"
                    stroke="#15803D"
                    strokeWidth="2.5"
                  />
                </g>
              </svg>
            </div>

            {/* Interactive Card Carousel Container */}
            <div
              className="relative overflow-hidden rounded-[28px] border border-white/80 bg-white/80 backdrop-blur-xl shadow-[0_12px_40px_rgba(0,0,0,0.03)] transition-all duration-300 cursor-pointer select-none"
              onClick={() => setActiveCard((prev) => (prev === 0 ? 1 : 0))}
            >
              {/* CARD A: Monthly Budget Pace */}
              {activeCard === 0 && (
                <div className="p-6 pt-7 space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
                  {/* Header Row */}
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold tracking-wider text-[#64748B] uppercase">
                      MONTHLY BUDGET PACE
                    </span>
                    <span className="rounded-full bg-slate-100/90 border border-slate-200/60 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                      {budgetPercentage}%
                    </span>
                  </div>

                  {/* Main Metric */}
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold text-[#0F172A] font-display tracking-tight">
                      ₹{spentAmount.toLocaleString()}
                    </span>
                    <span className="text-sm font-semibold text-[#64748B]">
                      / ₹{totalCap.toLocaleString()} spent
                    </span>
                  </div>

                  {/* Progress Track & Pin Indicator */}
                  <div className="pt-2 pb-1">
                    <div className="relative h-3 w-full rounded-full bg-slate-100 overflow-visible">
                      {/* Gradient Fill Track */}
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-lime-300 to-lime-400 transition-all duration-500 shadow-sm"
                        style={{ width: `${budgetPercentage}%` }}
                      />

                      {/* Floating Dark-Slate Pin Indicator */}
                      <div
                        className="absolute -top-7 -translate-x-1/2 transition-all duration-500 flex flex-col items-center"
                        style={{ left: `${Math.max(12, Math.min(88, budgetPercentage))}%` }}
                      >
                        <div className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-md font-mono">
                          {budgetPercentage}%
                        </div>
                        {/* Little triangle pin pointer */}
                        <div className="w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[5px] border-t-slate-900" />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* CARD B: Social Net Position */}
              {activeCard === 1 && (
                <div className="p-6 pt-7 space-y-4 animate-in fade-in slide-in-from-left-4 duration-300">
                  {/* Header Row */}
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold tracking-wider text-[#64748B] uppercase">
                      SOCIAL NET POSITION
                    </span>
                    <span className="rounded-full bg-emerald-50 border border-emerald-200/70 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-emerald-500" /> All Good / Positive
                    </span>
                  </div>

                  {/* Main Metric */}
                  <div className="space-y-1">
                    <div className="text-2xl font-extrabold text-emerald-600 font-display tracking-tight flex items-baseline gap-1.5">
                      <span>Owed:</span>
                      <span className="text-3xl font-black text-emerald-600">+₹1,420</span>
                    </div>
                    <div className="text-xs font-bold text-[#FB7185] flex items-center gap-1">
                      <span>vs Owe:</span>
                      <span className="font-semibold text-rose-500">-₹340</span>
                    </div>
                  </div>

                  {/* Micro Net bar visualization */}
                  <div className="pt-1 flex items-center gap-2">
                    <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden flex">
                      <div className="w-[80%] bg-emerald-400 h-full rounded-l-full" />
                      <div className="w-[20%] bg-rose-400 h-full rounded-r-full" />
                    </div>
                    <span className="text-[10px] font-bold text-slate-500 font-mono">+₹1,080 Net</span>
                  </div>
                </div>
              )}
            </div>

            {/* Dot Indicators below Card */}
            <div className="flex items-center justify-center gap-1.5 mt-3">
              <button
                type="button"
                onClick={() => setActiveCard(0)}
                className={`h-1.5 transition-all duration-300 ${
                  activeCard === 0 ? "w-6 bg-slate-800 rounded-full" : "w-1.5 bg-slate-300 rounded-full hover:bg-slate-400"
                }`}
                aria-label="Card A"
              />
              <button
                type="button"
                onClick={() => setActiveCard(1)}
                className={`h-1.5 transition-all duration-300 ${
                  activeCard === 1 ? "w-6 bg-slate-800 rounded-full" : "w-1.5 bg-slate-300 rounded-full hover:bg-slate-400"
                }`}
                aria-label="Card B"
              />
            </div>
          </section>

          {/* =========================================================
              3. RECENT SPENDS MICRO-ROW
              ========================================================= */}
          <section className="space-y-3 pt-1">
            {/* Section Header */}
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold text-[#0F172A] uppercase tracking-wider">
                Recent Spends
              </h2>
              <button
                type="button"
                onClick={() => (onOpenCreate ? onOpenCreate() : toast.info("Opening log drawer"))}
                className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] transition flex items-center gap-1 group"
              >
                <span>Tap to Log</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform text-slate-400" />
              </button>
            </div>

            {/* Horizontal Snap Track with 3 Quick Micro-cards */}
            <div className="flex items-center gap-3 overflow-x-auto no-scrollbar py-1 scroll-smooth">
              {/* Chip 1: Chai (₹20) */}
              <button
                type="button"
                onClick={() => handleQuickSpend("Chai", 20)}
                className="flex shrink-0 items-center gap-2.5 rounded-2xl border border-white/80 bg-white/80 backdrop-blur-xl px-3.5 py-2.5 shadow-[0_4px_20px_rgba(0,0,0,0.02)] transition hover:bg-white hover:shadow-md active:scale-95 text-left"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100/70 text-amber-700 border border-amber-200/60 shadow-xs">
                  <Coffee className="h-4 w-4 stroke-[2.2]" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-[#0F172A] leading-tight">Chai</p>
                  <p className="text-[11px] font-semibold text-[#64748B] font-mono">(₹20)</p>
                </div>
              </button>

              {/* Chip 2: Auto (₹40) */}
              <button
                type="button"
                onClick={() => handleQuickSpend("Auto Ride", 40)}
                className="flex shrink-0 items-center gap-2.5 rounded-2xl border border-white/80 bg-white/80 backdrop-blur-xl px-3.5 py-2.5 shadow-[0_4px_20px_rgba(0,0,0,0.02)] transition hover:bg-white hover:shadow-md active:scale-95 text-left"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-100/70 text-sky-700 border border-sky-200/60 shadow-xs">
                  <Car className="h-4 w-4 stroke-[2.2]" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-[#0F172A] leading-tight">Auto</p>
                  <p className="text-[11px] font-semibold text-[#64748B] font-mono">(₹40)</p>
                </div>
              </button>

              {/* Chip 3: Snacks (₹60) */}
              <button
                type="button"
                onClick={() => handleQuickSpend("Snacks", 60)}
                className="flex shrink-0 items-center gap-2.5 rounded-2xl border border-white/80 bg-white/80 backdrop-blur-xl px-3.5 py-2.5 shadow-[0_4px_20px_rgba(0,0,0,0.02)] transition hover:bg-white hover:shadow-md active:scale-95 text-left"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-100/70 text-orange-700 border border-orange-200/60 shadow-xs">
                  <Utensils className="h-4 w-4 stroke-[2.2]" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-[#0F172A] leading-tight">Snacks</p>
                  <p className="text-[11px] font-semibold text-[#64748B] font-mono">(₹60)</p>
                </div>
              </button>
            </div>
          </section>

          {/* =========================================================
              4. YOUR HUBS (2x2 ASYMMETRIC FOLDER TABS)
              ========================================================= */}
          <section className="space-y-3 pt-2">
            {/* Section Header */}
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold text-[#0F172A] uppercase tracking-wider">
                Your Hubs
              </h2>
              <span className="text-[11px] font-semibold text-[#64748B]">
                {hubs.length} Folders
              </span>
            </div>

            {/* 2x2 Grid of Folders with Asymmetric Physical "Ear" Tabs */}
            <div className="grid grid-cols-2 gap-3 pt-2">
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
                    {/* Asymmetric Ear Tab rising from top-left */}
                    <div
                      className={`absolute -top-3.5 left-0 px-3.5 py-1 rounded-t-xl text-[10px] font-black tracking-wider uppercase text-slate-900 shadow-xs z-10 transition-colors ${hub.earColor}`}
                    >
                      {hub.title.split(" ")[0]}
                    </div>

                    {/* Folder Card Main Body */}
                    <div
                      className={`rounded-b-2xl rounded-tr-2xl border bg-white/80 backdrop-blur-xl p-4 pt-4 shadow-[0_8px_30px_rgba(0,0,0,0.03)] transition-all ${
                        isActive
                          ? "border-slate-800 ring-2 ring-slate-800/10 bg-white"
                          : "border-white/80 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <h3 className="text-xs font-extrabold text-[#0F172A] font-display leading-tight">
                          {hub.title}
                        </h3>
                        <span className="text-[9px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                          {hub.badge}
                        </span>
                      </div>
                      <p className="text-[10px] font-semibold text-[#64748B] mt-1">
                        {hub.subtitle}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Floating Preview Ledger Chip when a Folder is tapped */}
            {showLedgerPreview && (
              <div className="mt-3 relative animate-in fade-in zoom-in-95 duration-200">
                <div className="rounded-2xl border border-white/90 bg-white/90 backdrop-blur-xl p-3.5 shadow-[0_12px_40px_rgba(0,0,0,0.06)] space-y-2.5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <div className="flex items-center gap-2">
                      <div className={`w-2.5 h-2.5 rounded-full ${currentHubData.earColor}`} />
                      <span className="text-xs font-extrabold text-slate-900">
                        {currentHubData.title} Ledger
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowLedgerPreview(false)}
                      className="text-slate-400 hover:text-slate-600 text-[10px] font-bold"
                    >
                      Dismiss
                    </button>
                  </div>

                  {/* Ledger line items */}
                  <div className="space-y-1.5">
                    {currentHubData.items.map((item, idx) => {
                      const IconComp = item.icon;
                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between rounded-xl bg-slate-50/80 p-2 px-2.5 border border-slate-100 text-xs text-slate-800"
                        >
                          <div className="flex items-center gap-2">
                            <div className="p-1 rounded-lg bg-white border border-slate-200 text-slate-700">
                              <IconComp className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <p className="font-bold text-slate-900 leading-none">{item.title}</p>
                              <p className="text-[9px] text-slate-400 font-medium mt-0.5">{item.time}</p>
                            </div>
                          </div>
                          <span className="font-mono font-extrabold text-slate-900">
                            ({item.amount})
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>

        </div>

        {/* =========================================================
            5. FLOATING BOTTOM NAVIGATION DOCK
            ========================================================= */}
        <nav
          className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-3rem)] max-w-xs z-30 rounded-full border border-white/80 bg-white/80 backdrop-blur-xl px-4 py-2 shadow-[0_12px_40px_rgba(0,0,0,0.06)] flex items-center justify-between select-none"
          aria-label="Bottom Navigation"
        >
          {/* 1. Home */}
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
                activeNavTab === "home" ? "bg-[#A3E635] text-slate-950 shadow-xs" : ""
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
                activeNavTab === "rooms" ? "bg-[#A3E635] text-slate-950 shadow-xs" : ""
              }`}
            >
              <Users className="h-4 w-4 stroke-[2.4]" />
            </div>
            <span className="text-[9px] font-bold mt-0.5">Rooms</span>
          </button>

          {/* 3. Raised Center (+) Quick Log Button */}
          <div className="relative -mt-6">
            <button
              type="button"
              onClick={() => {
                setQuickLogOpen(true);
                if (onOpenCreate) onOpenCreate();
              }}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-tr from-[#A3E635] to-[#86EFAC] text-slate-950 shadow-[0_4px_20px_rgba(163,230,53,0.5)] transition hover:brightness-105 active:scale-95"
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
                activeNavTab === "friends" ? "bg-[#A3E635] text-slate-950 shadow-xs" : ""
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
              toast.info("Vault History & Settings");
            }}
            className={`flex flex-col items-center justify-center p-1 rounded-full transition-colors ${
              activeNavTab === "vault" ? "text-slate-950 font-bold" : "text-slate-400 hover:text-slate-600"
            }`}
            aria-label="Vault"
          >
            <div
              className={`p-1.5 rounded-full transition-all ${
                activeNavTab === "vault" ? "bg-[#A3E635] text-slate-950 shadow-xs" : ""
              }`}
            >
              <FolderLock className="h-4 w-4 stroke-[2.4]" />
            </div>
            <span className="text-[9px] font-bold mt-0.5">Vault</span>
          </button>
        </nav>

        {/* Quick Log Modal Overlay */}
        {quickLogOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="w-full max-w-sm rounded-[28px] border border-white/90 bg-white p-6 shadow-2xl space-y-4 animate-in slide-in-from-bottom-6 duration-300">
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
                    handleQuickSpend("Chai / Tea", 20);
                    setQuickLogOpen(false);
                  }}
                  className="p-3 rounded-2xl border border-slate-100 bg-slate-50 hover:bg-lime-50 hover:border-lime-300 transition text-center space-y-1"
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
                  className="p-3 rounded-2xl border border-slate-100 bg-slate-50 hover:bg-lime-50 hover:border-lime-300 transition text-center space-y-1"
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
                  className="p-3 rounded-2xl border border-slate-100 bg-slate-50 hover:bg-lime-50 hover:border-lime-300 transition text-center space-y-1"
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
                  className="w-full py-3 rounded-2xl bg-[#A3E635] text-slate-950 font-extrabold text-xs shadow-md hover:bg-[#90d828] transition flex items-center justify-center gap-2"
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
