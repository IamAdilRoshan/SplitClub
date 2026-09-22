import React, { useState, useEffect } from "react";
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
  Utensils,
  ArrowRight,
  X,
  Receipt,
  QrCode,
  TrendingUp,
  PieChart,
  ArrowUpRight,
  ArrowDownLeft,
  Download,
  CheckCircle2,
  Sliders,
  ShieldCheck,
  Check,
  Share2,
  Clock,
  Zap,
} from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { parseReceiptImage, getStoredKey } from "@/components/receipt-scanner";
import { listBills, inr, guestTotals, type Bill } from "@/lib/splitclub";
import { toast } from "sonner";

import { SpendStatisticsPage } from "@/components/spend-statistics-page";

export interface SplitClubDashboardProps {
  userName?: string;
  cycleDaysLeft?: number;
  onOpenScan?: () => void;
  onOpenCreate?: () => void;
  onOpenJoin?: () => void;
}

export type TabState = "home" | "rooms" | "friends" | "vault" | "analytics" | "stats";
export type ModalState = null | "quickLog" | "joinRoom" | "profile" | "ledgerSheet";

export function SplitClubDashboard({
  userName = "Adil Roshan",
  cycleDaysLeft = 9,
  onOpenScan,
  onOpenCreate,
  onOpenJoin,
}: SplitClubDashboardProps) {
  const navigate = useNavigate();
  const billScanInputRef = React.useRef<HTMLInputElement>(null);
  const [scanningOCR, setScanningOCR] = useState<boolean>(false);
  const [savedBills, setSavedBills] = useState<Bill[]>([]);

  // Navigation & Modal Architecture
  const [activeTab, setActiveTab] = useState<TabState>("home");
  const [modalState, setModalState] = useState<ModalState>(null);

  useEffect(() => {
    setSavedBills(listBills());
  }, [activeTab]);

  // Real OCR Receipt Scan Handler
  const handleBillImageCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      if (!getStoredKey()) {
        toast.error("Gemini API Key is missing. Please configure it in Settings.");
        return;
      }
      setScanningOCR(true);
      const loadingToastId = toast.loading("Extracting receipt items with Gemini AI...");
      
      const result = await parseReceiptImage(file);
      toast.dismiss(loadingToastId);

      if (!result.dishes || result.dishes.length === 0) {
        toast.error("No itemized dishes found on receipt. Please enter items manually.");
        setScanningOCR(false);
        return;
      }

      toast.success(`Extracted ${result.dishes.length} bill items!`);
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem("splitclub_pending_scan", JSON.stringify(result));
      }
      setModalState(null);
      setScanningOCR(false);

      if (onOpenCreate) {
        onOpenCreate();
      } else {
        navigate({ to: "/create" });
      }
    } catch (err) {
      setScanningOCR(false);
      toast.error(err instanceof Error ? err.message : "Failed to parse receipt. Please try typing manually.");
    }
  };

  // Component Interactive States
  const [activeHeroCard, setActiveHeroCard] = useState<0 | 1>(0); // 0: Budget Pace, 1: Net Position
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [selectedHub, setSelectedHub] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);

  // Touch gesture handlers for Hero Carousel
  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    setTouchStartX(touch.clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const touchEndX = touch.clientX;
    const diffX = touchStartX - touchEndX;
    if (diffX > 30) {
      // Swiped Left -> Move to Social Net Position (Card 1)
      setActiveHeroCard(1);
    } else if (diffX < -30) {
      // Swiped Right -> Move to Monthly Budget Pace (Card 0)
      setActiveHeroCard(0);
    }
    setTouchStartX(null);
  };
  
  // Profile & Settings Form State
  const [profileName, setProfileName] = useState<string>(userName);
  const [upiId, setUpiId] = useState<string>("name@oksbi");
  const [monthlyCap, setMonthlyCap] = useState<number>(6000);
  const [spentAmount, setSpentAmount] = useState<number>(2000);

  // Quick Log Form State
  const [quickAmount, setQuickAmount] = useState<string>("");
  const [quickNote, setQuickNote] = useState<string>("");

  // Room Join State
  const [roomCodeInput, setRoomCodeInput] = useState<string>("");
  const [roomCodeError, setRoomCodeError] = useState<string>("");

  const budgetPercentage = Math.min(100, Math.round((spentAmount / monthlyCap) * 100));

  // SVG Arch Gauge Calculations
  const progressFraction = Math.max(0, Math.min(1, budgetPercentage / 100));
  const arcRadius = 85;
  const arcCx = 100;
  const arcCy = 100;
  const arcAngle = Math.PI * (1 - progressFraction);
  const pinX = arcCx + arcRadius * Math.cos(arcAngle);
  const pinY = arcCy - arcRadius * Math.sin(arcAngle);
  const totalArcLength = Math.PI * arcRadius;

  // Quick spend logging handler
  const handleQuickSpend = (title: string, amount: number) => {
    setSpentAmount((prev) => prev + amount);
    toast.success(`Logged ${title} (₹${amount})`, {
      description: `Updated total monthly spend to ₹${(spentAmount + amount).toLocaleString()}`,
    });
  };

  const handleCustomQuickLog = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(quickAmount);
    if (!num || num <= 0) {
      toast.error("Please enter a valid amount.");
      return;
    }
    handleQuickSpend(quickNote.trim() || "Quick Spend", num);
    setQuickAmount("");
    setQuickNote("");
    setModalState(null);
  };

  const handleJoinRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = roomCodeInput.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(clean)) {
      setRoomCodeError("Room code must be 6 characters.");
      return;
    }
    setModalState(null);
    setRoomCodeInput("");
    setRoomCodeError("");
    toast.success(`Joined room #${clean}! Loading bill...`);
  };

  return (
    <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col justify-between overflow-x-hidden bg-[#F6F8F9] px-5 pt-10 pb-28 font-sans text-slate-900 antialiased selection:bg-lime-200">
      
      {/* -------------------------------------------------------------
          GLOBAL AMBIENT CANVAS AURAS
          ------------------------------------------------------------- */}
      <div className="pointer-events-none absolute -top-16 -left-16 h-80 w-80 rounded-full bg-[#D9F99D]/40 blur-[80px] z-0" />
      <div className="pointer-events-none absolute top-36 -right-20 h-80 w-80 rounded-full bg-[#E0E7FF]/50 blur-[90px] z-0" />
      <div className="pointer-events-none absolute bottom-20 left-4 h-72 w-72 rounded-full bg-[#E0F2FE]/45 blur-[80px] z-0" />

      {/* -------------------------------------------------------------
          HEADER & SCREEN VIEW ROUTER
          ------------------------------------------------------------- */}
      <div className="relative z-10 space-y-6">

        {/* =========================================================
            VIEW 1: HOME TAB SCREEN
            ========================================================= */}
        {activeTab === "home" && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* Header Bar */}
            <header className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {/* Slate Avatar Circle with onClick opening Profile Modal */}
                <button
                  type="button"
                  onClick={() => setModalState("profile")}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0F172A] text-sm font-bold text-white shadow-sm ring-2 ring-white hover:scale-105 active:scale-95 transition-transform"
                  aria-label="Open Profile Settings"
                >
                  {profileName.charAt(0)}
                </button>
                <div>
                  <h1 className="text-sm font-bold tracking-tight text-slate-900">
                    Hey {profileName}
                  </h1>
                  <p className="text-xs text-slate-400">Cycle: {cycleDaysLeft} days left.</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={billScanInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handleBillImageCapture}
                />
                <button
                  type="button"
                  onClick={() => billScanInputRef.current?.click()}
                  disabled={scanningOCR}
                  className="flex items-center gap-1.5 rounded-full border border-white/80 bg-white/70 px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-[0_2px_8px_rgba(0,0,0,0.02)] backdrop-blur-md active:scale-95 transition-transform disabled:opacity-50"
                >
                  <Camera className="h-3.5 w-3.5 text-slate-700" />
                  <span>{scanningOCR ? "Scanning…" : "Scan"}</span>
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

            {/* Search Overlay */}
            {searchOpen && (
              <div className="relative animate-in fade-in slide-in-from-top-2 duration-200">
                <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search dining rooms, friends, or bills..."
                  className="w-full rounded-2xl border border-slate-200/70 bg-white/90 backdrop-blur-xl pl-10 pr-4 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 shadow-sm outline-none focus:ring-2 focus:ring-lime-400"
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
            )}

            {/* Swipable Hero Card featuring Semi-Circular Arch Meter (Reference 150075.jpg) */}
            <div
              className="relative cursor-pointer select-none"
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              onClick={() => setActiveHeroCard((prev) => (prev === 0 ? 1 : 0))}
            >
              <div className="relative rounded-[32px] p-[1.5px] bg-gradient-to-r from-[#D9F99D] via-[#EEF2FF] to-[#DDD6FE] shadow-[0_16px_36px_-10px_rgba(163,230,53,0.22)]">
                <div className="relative overflow-hidden rounded-[30.5px] bg-white/90 p-6 backdrop-blur-2xl border border-white/90 shadow-[0_16px_36px_-10px_rgba(163,230,53,0.22)]">
                  
                  {/* Internal ambient bleeds */}
                  <div className="pointer-events-none absolute -top-10 -left-10 h-36 w-36 rounded-full bg-lime-300/30 blur-2xl" />
                  <div className="pointer-events-none absolute -bottom-10 -right-10 h-36 w-36 rounded-full bg-emerald-200/20 blur-2xl" />

                  <div className="relative z-10">
                    {activeHeroCard === 0 ? (
                      <div className="animate-in fade-in slide-in-from-right-4 duration-300 space-y-4">
                        {/* 1. Header & Metrics */}
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="text-3xl font-black tracking-tight text-slate-900">
                              ₹{spentAmount.toLocaleString()}
                            </div>
                            <div className="text-xs font-semibold text-slate-400 mt-0.5">
                              Monthly Budget Pace
                            </div>
                          </div>
                          
                          {/* Cycle countdown pill badge */}
                          <div className="flex items-center gap-1.5 rounded-full bg-slate-100/90 border border-slate-200/60 px-3 py-1 text-xs font-bold text-slate-700 shadow-sm">
                            <Clock className="h-3.5 w-3.5 text-slate-500" />
                            <span>{cycleDaysLeft}d left</span>
                          </div>
                        </div>

                        {/* 2. SVG Arc Gauge Layout */}
                        <div className="relative flex flex-col items-center justify-center my-1">
                          <svg viewBox="0 0 200 115" className="w-full max-w-[240px] overflow-visible">
                            <defs>
                              <linearGradient id="electricLimeArc" x1="0%" y1="0%" x2="100%" y2="0%">
                                <stop offset="0%" stopColor="#A3E635" />
                                <stop offset="100%" stopColor="#4ADE80" />
                              </linearGradient>
                              <filter id="beadShadow" x="-50%" y="-50%" width="200%" height="200%">
                                <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#0F172A" floodOpacity="0.2" />
                              </filter>
                            </defs>

                            {/* Soft Slate Background Track (#F1F5F9) */}
                            <path
                              d="M 15 100 A 85 85 0 0 1 185 100"
                              fill="none"
                              stroke="#F1F5F9"
                              strokeWidth="14"
                              strokeLinecap="round"
                            />

                            {/* Perimeter Milestone Dots */}
                            {[0.0, 0.2, 0.4, 0.6, 0.8, 1.0].map((frac) => {
                              const mAng = Math.PI * (1 - frac);
                              const mx = 100 + 85 * Math.cos(mAng);
                              const my = 100 - 85 * Math.sin(mAng);
                              return <circle key={frac} cx={mx} cy={my} r="2.2" fill="#CBD5E1" />;
                            })}

                            {/* Active Progress Track (Electric Lime to Emerald Gradient) */}
                            <path
                              d="M 15 100 A 85 85 0 0 1 185 100"
                              fill="none"
                              stroke="url(#electricLimeArc)"
                              strokeWidth="14"
                              strokeLinecap="round"
                              strokeDasharray={totalArcLength}
                              strokeDashoffset={totalArcLength * (1 - progressFraction)}
                              className="transition-all duration-700 ease-out"
                            />

                            {/* Node Pin: Floating indicator bead (white fill, dark slate border, subtle glow aura) */}
                            <circle
                              cx={pinX}
                              cy={pinY}
                              r="7.5"
                              fill="white"
                              stroke="#0F172A"
                              strokeWidth="2.5"
                              filter="url(#beadShadow)"
                              className="transition-all duration-700 ease-out"
                            />
                            <circle
                              cx={pinX}
                              cy={pinY}
                              r="2.5"
                              fill="#0F172A"
                              className="transition-all duration-700 ease-out"
                            />
                          </svg>

                          {/* Center Metric Text inside Arc */}
                          <div className="absolute top-[52%] left-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none">
                            <div className="text-4xl font-black text-slate-900 tracking-tight leading-none">
                              {budgetPercentage}%
                            </div>
                            <div className="mt-1 text-xs font-semibold text-slate-400 whitespace-nowrap">
                              ₹{spentAmount.toLocaleString()} / ₹{monthlyCap.toLocaleString()} spent
                            </div>
                          </div>
                        </div>

                        {/* 3. Bottom Utility Bar */}
                        <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                          <div className="flex flex-col gap-0.5">
                            <span className="w-fit rounded-lg bg-indigo-50/90 border border-indigo-100/80 px-2.5 py-0.5 text-[11px] font-bold text-indigo-600 tracking-wide">
                              okhdfc••••8024
                            </span>
                            <span className="text-xs font-semibold text-slate-500">
                              ₹{Math.max(0, monthlyCap - spentAmount).toLocaleString()} safe buffer
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setModalState("quickLog");
                            }}
                            className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#A3E635] to-[#84CC16] px-4 py-2 text-xs font-bold text-slate-950 shadow-[0_4px_16px_rgba(163,230,53,0.35)] hover:brightness-105 active:scale-95 transition-all"
                          >
                            <Zap className="h-3.5 w-3.5 fill-slate-950 stroke-none" />
                            <span>Quick Log</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="animate-in fade-in slide-in-from-left-4 duration-300 space-y-4">
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="text-3xl font-black tracking-tight text-slate-900">
                              +₹1,420
                            </div>
                            <div className="text-xs font-semibold text-slate-400 mt-0.5">
                              Social Net Position
                            </div>
                          </div>
                          <span className="rounded-full bg-emerald-50 border border-emerald-200/50 px-3 py-1 text-xs font-bold text-emerald-600">
                            Positive
                          </span>
                        </div>

                        <div className="py-6 text-center">
                          <div className="text-sm font-semibold text-slate-600">
                            You are owed <span className="font-bold text-emerald-600">₹1,420</span> across 3 active rooms
                          </div>
                          <div className="text-xs font-medium text-rose-500 mt-1">
                            You owe ₹340 in Settled Archives
                          </div>
                        </div>

                        <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                          <div className="flex flex-col gap-0.5">
                            <span className="w-fit rounded-lg bg-emerald-50 border border-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                              3 active balances
                            </span>
                            <span className="text-xs font-semibold text-slate-500">
                              Net balance safe
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveTab("vault");
                            }}
                            className="flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800 active:scale-95 transition-all"
                          >
                            <span>View Vault</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Carousel Indicators */}
              <div className="mt-3 flex justify-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveHeroCard(0);
                  }}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    activeHeroCard === 0 ? "w-6 bg-slate-800" : "w-1.5 bg-slate-300"
                  }`}
                  aria-label="Budget Pace"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveHeroCard(1);
                  }}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    activeHeroCard === 1 ? "w-6 bg-slate-800" : "w-1.5 bg-slate-300"
                  }`}
                  aria-label="Social Net"
                />
              </div>
            </div>

            {/* Recent Spends Horizontal Track (Read-Only History) */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold tracking-wider uppercase text-slate-400">
                <span>RECENT SPENDS</span>
                <span className="text-[10px] font-semibold text-slate-400">Read-Only Log</span>
              </div>

              <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar">
                {[
                  { label: "Chai", amount: "₹20", icon: Coffee, bg: "bg-amber-100/70", color: "text-amber-800" },
                  { label: "Auto", amount: "₹40", icon: Car, bg: "bg-sky-100/70", color: "text-sky-800" },
                  { label: "Snacks", amount: "₹60", icon: UtensilsCrossed, bg: "bg-orange-100/70", color: "text-orange-800" },
                ].map((spend, i) => (
                  <div
                    key={i}
                    className="flex min-w-[108px] flex-1 items-center gap-2.5 rounded-2xl border border-white/90 bg-white/75 p-2.5 shadow-[0_4px_16px_rgba(0,0,0,0.02)] backdrop-blur-md text-left"
                  >
                    <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${spend.bg} ${spend.color}`}>
                      <spend.icon className="h-4 w-4 stroke-[2.2]" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800">{spend.label}</p>
                      <p className="text-[11px] font-medium text-slate-400">({spend.amount})</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 2x2 Folder Hubs Grid (True Physical Folder Silhouette) */}
            <section className="relative space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                <span>YOUR HUBS</span>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                {/* Hub 1: Solo Street */}
                <div
                  onClick={() => setSelectedHub(selectedHub === "solo" ? null : "solo")}
                  className="group relative cursor-pointer pt-2 active:scale-95 transition-transform"
                >
                  <div className="h-2.5 w-14 rounded-t-xl bg-[#A3E635] ml-1" />
                  <div className="rounded-b-2xl rounded-tr-2xl border border-white/90 bg-gradient-to-b from-[#ECFCCB]/40 to-white/90 p-4 shadow-[0_8px_20px_rgba(0,0,0,0.02)] backdrop-blur-xl">
                    <h3 className="text-sm font-bold text-slate-900 leading-tight">Solo</h3>
                    <p className="text-xs font-medium text-slate-400">Street</p>
                  </div>
                </div>

                {/* Hub 2: Active Rooms */}
                <div
                  onClick={() => setActiveTab("rooms")}
                  className="group relative cursor-pointer pt-2 active:scale-95 transition-transform"
                >
                  <div className="h-2.5 w-14 rounded-t-xl bg-[#FB7185] ml-1" />
                  <div className="rounded-b-2xl rounded-tr-2xl border border-white/90 bg-gradient-to-b from-[#FFE4E6]/40 to-white/90 p-4 shadow-[0_8px_20px_rgba(0,0,0,0.02)] backdrop-blur-xl">
                    <h3 className="text-sm font-bold text-slate-900 leading-tight">Active</h3>
                    <p className="text-xs font-medium text-slate-400">Rooms</p>
                  </div>
                </div>

                {/* Hub 3: Settled Archives */}
                <div
                  onClick={() => setSelectedHub(selectedHub === "settled" ? null : "settled")}
                  className="group relative cursor-pointer pt-2 active:scale-95 transition-transform"
                >
                  <div className="h-2.5 w-14 rounded-t-xl bg-[#38BDF8] ml-1" />
                  <div className="rounded-b-2xl rounded-tr-2xl border border-white/90 bg-gradient-to-b from-[#E0F2FE]/40 to-white/90 p-4 shadow-[0_8px_20px_rgba(0,0,0,0.02)] backdrop-blur-xl">
                    <h3 className="text-sm font-bold text-slate-900 leading-tight">Settled</h3>
                    <p className="text-xs font-medium text-slate-400">Archives</p>
                  </div>
                </div>

                {/* Hub 4: Vault History */}
                <div
                  onClick={() => setActiveTab("vault")}
                  className="group relative cursor-pointer pt-2 active:scale-95 transition-transform"
                >
                  <div className="h-2.5 w-14 rounded-t-xl bg-[#94A3B8] ml-1" />
                  <div className="rounded-b-2xl rounded-tr-2xl border border-white/90 bg-gradient-to-b from-[#F1F5F9]/60 to-white/90 p-4 shadow-[0_8px_20px_rgba(0,0,0,0.02)] backdrop-blur-xl">
                    <h3 className="text-sm font-bold text-slate-900 leading-tight">Vault</h3>
                    <p className="text-xs font-medium text-slate-400">History</p>
                  </div>
                </div>
              </div>

              {/* Floating Ledger Popover */}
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
          </div>
        )}

        {/* =========================================================
            VIEW 2: ROOMS TAB SCREEN
            ========================================================= */}
        {activeTab === "rooms" && (
          <div className="space-y-5 animate-in fade-in duration-200">
            <header className="flex items-center justify-between">
              <div>
                <h1 className="text-xl font-bold font-display text-slate-900">Split Rooms</h1>
                <p className="text-xs text-slate-400">Active table bills and shared groups</p>
              </div>
              <button
                type="button"
                onClick={() => (onOpenCreate ? onOpenCreate() : toast.info("Create room"))}
                className="rounded-full bg-gradient-to-r from-[#A3E635] to-[#84CC16] px-3.5 py-2 text-xs font-bold text-slate-950 shadow-[0_6px_20px_rgba(163,230,53,0.35)] hover:brightness-105 active:scale-95 transition"
              >
                + Create Room
              </button>
            </header>

            {/* Active Rooms Cards */}
            <div className="space-y-3">
              {savedBills.length === 0 ? (
                <div className="rounded-3xl border border-white/90 bg-white/85 p-6 shadow-xs backdrop-blur-xl text-center space-y-2">
                  <Receipt className="h-8 w-8 text-slate-400 mx-auto" />
                  <p className="text-xs font-semibold text-slate-500">No active rooms found.</p>
                  <p className="text-[11px] text-slate-400">Create a room or join with code to track table bills.</p>
                </div>
              ) : (
                savedBills.map((b) => {
                  const isHost = b.hostName === profileName;
                  const grandTotal = b.items.reduce((s, item) => s + item.price, 0) + (b.taxAmount || 0) + (b.serviceCharge || 0);
                  const userTotals = guestTotals(b, profileName);

                  return (
                    <div
                      key={b.code}
                      onClick={() =>
                        navigate({
                          to: "/bill/$code",
                          params: { code: b.code },
                          search: { host: isHost ? 1 : undefined },
                        })
                      }
                      className="rounded-3xl border border-white/90 bg-white/85 p-5 shadow-[0_12px_36px_rgba(0,0,0,0.03)] backdrop-blur-xl flex items-center justify-between cursor-pointer hover:border-lime-300 transition"
                    >
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-11 rounded-2xl bg-lime-100/70 border border-lime-200/60 flex items-center justify-center text-lime-800">
                          <Receipt className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="font-bold text-slate-900 text-sm">{b.restaurant || "Restaurant Bill"}</h3>
                          <p className="text-xs text-slate-400 font-mono">Room #{b.code} · {b.items.length} Items</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-extrabold text-slate-900 block">{inr(grandTotal)}</span>
                        <span className="text-[10px] font-semibold text-slate-400 uppercase">
                          {isHost ? "HOST" : userTotals.total > 0 ? "PARTICIPANT" : "JOINED"}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Room Actions */}
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => (onOpenCreate ? onOpenCreate() : toast.info("Create room"))}
                className="flex-1 rounded-2xl bg-gradient-to-r from-[#A3E635] to-[#84CC16] py-3 text-xs font-bold text-slate-950 shadow-[0_6px_20px_rgba(163,230,53,0.35)] active:scale-95 transition"
              >
                + Create New Room
              </button>
              <button
                type="button"
                onClick={() => setModalState("joinRoom")}
                className="flex-1 rounded-2xl border border-slate-200/80 bg-white/80 py-3 text-xs font-bold text-slate-700 shadow-sm hover:bg-white active:scale-95 transition"
              >
                Join with Code
              </button>
            </div>
          </div>
        )}

        {/* =========================================================
            VIEW 3: FRIENDS TAB SCREEN
            ========================================================= */}
        {activeTab === "friends" && (
          <div className="space-y-5 animate-in fade-in duration-200">
            <header className="flex items-center justify-between">
              <div>
                <h1 className="text-xl font-bold font-display text-slate-900">Friends Ledger</h1>
                <p className="text-xs text-slate-400">Direct peer clearances &amp; UPI handles</p>
              </div>
            </header>

            {/* Summary Pills */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-emerald-200/60 bg-emerald-50/70 p-3.5 text-center">
                <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider block">TO COLLECT</span>
                <span className="text-lg font-extrabold text-emerald-700 font-mono">+₹1,420</span>
              </div>
              <div className="rounded-2xl border border-rose-200/60 bg-rose-50/70 p-3.5 text-center">
                <span className="text-[10px] font-bold text-rose-600 uppercase tracking-wider block">TO PAY</span>
                <span className="text-lg font-extrabold text-rose-700 font-mono">-₹340</span>
              </div>
            </div>

            {/* Friend Cards List */}
            <div className="space-y-3">
              <div className="rounded-3xl border border-white/90 bg-white/85 p-4 shadow-[0_12px_36px_rgba(0,0,0,0.03)] backdrop-blur-xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center">
                    RS
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Rohan Sharma</h3>
                    <p className="text-[11px] font-mono text-slate-400">rohan@okhdfc</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-emerald-600 font-mono">+₹850</span>
                  <button
                    type="button"
                    onClick={() => toast.success("Reminded Rohan Sharma via WhatsApp")}
                    className="rounded-xl border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 transition"
                  >
                    Remind
                  </button>
                </div>
              </div>

              <div className="rounded-3xl border border-white/90 bg-white/85 p-4 shadow-[0_12px_36px_rgba(0,0,0,0.03)] backdrop-blur-xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center">
                    PP
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Priya Patel</h3>
                    <p className="text-[11px] font-mono text-slate-400">priya@upi</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-emerald-600 font-mono">+₹570</span>
                  <button
                    type="button"
                    onClick={() => toast.success("Reminded Priya Patel via WhatsApp")}
                    className="rounded-xl border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 transition"
                  >
                    Remind
                  </button>
                </div>
              </div>

              <div className="rounded-3xl border border-white/90 bg-white/85 p-4 shadow-[0_12px_36px_rgba(0,0,0,0.03)] backdrop-blur-xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center">
                    VS
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Vikram Singh</h3>
                    <p className="text-[11px] font-mono text-slate-400">vikram@paytm</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-rose-500 font-mono">-₹340</span>
                  <button
                    type="button"
                    onClick={() => toast.info("Opening UPI App to pay Vikram Singh ₹340")}
                    className="rounded-xl bg-gradient-to-r from-[#A3E635] to-[#84CC16] px-3 py-1.5 text-xs font-bold text-slate-950 shadow-sm hover:brightness-105 transition"
                  >
                    Pay UPI
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================
            VIEW 4: VAULT & FINANCIAL TRACKER TAB SCREEN
            ========================================================= */}
        {activeTab === "vault" && (
          <div className="space-y-5 animate-in fade-in duration-200">
            <header className="flex items-center justify-between">
              <div>
                <h1 className="text-xl font-bold font-display text-slate-900">Vault &amp; Analytics</h1>
                <p className="text-xs text-slate-400">Monthly velocity &amp; category breakdown</p>
              </div>
              <span className="rounded-full border border-slate-200 bg-white/80 px-3 py-1 text-xs font-bold text-slate-700 shadow-xs">
                September 2026
              </span>
            </header>

            {/* Spending Velocity Card */}
            <div className="rounded-3xl border border-white/90 bg-white/85 p-5 shadow-[0_12px_36px_rgba(0,0,0,0.03)] backdrop-blur-xl space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <TrendingUp className="w-4 h-4 text-lime-600" />
                  <span>Spending Velocity</span>
                </div>
                <span className="font-mono text-xs font-bold text-slate-900">
                  ₹{spentAmount.toLocaleString()} / ₹{monthlyCap.toLocaleString()}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="rounded-2xl bg-slate-50 p-3 border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">AVG DAILY BURN</span>
                  <span className="text-sm font-extrabold text-slate-900 font-mono">₹220/day</span>
                </div>
                <div className="rounded-2xl bg-slate-50 p-3 border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">SAFE BUFFER</span>
                  <span className="text-sm font-extrabold text-emerald-600 font-mono">₹180/day</span>
                </div>
              </div>
            </div>

            {/* Category Breakdown Progress Meters */}
            <div className="rounded-3xl border border-white/90 bg-white/85 p-5 shadow-[0_12px_36px_rgba(0,0,0,0.03)] backdrop-blur-xl space-y-3">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <PieChart className="w-4 h-4 text-sky-500" /> Category Breakdown
              </h3>

              <div className="space-y-3 text-xs pt-1">
                <div>
                  <div className="flex justify-between font-bold text-slate-800 mb-1">
                    <span>Food &amp; Dining (45%)</span>
                    <span className="font-mono">₹900</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-lime-400 rounded-full w-[45%]" />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between font-bold text-slate-800 mb-1">
                    <span>Commute &amp; Auto (25%)</span>
                    <span className="font-mono font-bold">₹500</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-sky-400 rounded-full w-[25%]" />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between font-bold text-slate-800 mb-1">
                    <span>Shared Bills &amp; Utilities (30%)</span>
                    <span className="font-mono font-bold">₹600</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-indigo-400 rounded-full w-[30%]" />
                  </div>
                </div>
              </div>
            </div>

            {/* Export Transactions Button */}
            <button
              type="button"
              onClick={() => setActiveTab("stats")}
              className="w-full rounded-2xl border border-slate-200/80 bg-white/80 py-3 text-xs font-bold text-slate-700 shadow-sm hover:bg-white active:scale-95 transition flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" /> Open Full Spend Statistics &amp; Export
            </button>
          </div>
        )}

        {/* =========================================================
            VIEW 5: STATISTICS & SPEND TRACKER TAB SCREEN (Ref 149897.jpg)
            ========================================================= */}
        {(activeTab === "analytics" || activeTab === "stats") && (
          <div className="animate-in fade-in duration-200">
            <SpendStatisticsPage onBack={() => setActiveTab("home")} />
          </div>
        )}

      </div>

      {/* -------------------------------------------------------------
          UNIFIED DAYLIGHT MODALS & SHEETS
          ------------------------------------------------------------- */}

      {/* 1. JOIN ROOM MODAL */}
      {modalState === "joinRoom" && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/30 backdrop-blur-sm sm:items-center p-0 sm:p-4 animate-in fade-in duration-200">
          <button type="button" className="absolute inset-0" aria-label="Close" onClick={() => setModalState(null)} />
          <div className="relative w-full max-w-sm space-y-4 rounded-t-[32px] sm:rounded-[32px] bg-white/95 backdrop-blur-2xl border-t sm:border border-white/90 p-6 pb-12 sm:pb-6 text-slate-900 shadow-2xl animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-200 z-50">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-xl font-bold font-display text-slate-900">Join a Table Room</h2>
              <button
                type="button"
                onClick={() => setModalState(null)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleJoinRoomSubmit} className="space-y-4">
              <input
                value={roomCodeInput}
                onChange={(e) => {
                  setRoomCodeInput(e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 6));
                  setRoomCodeError("");
                }}
                autoCapitalize="characters"
                placeholder="e.g. EMP789"
                className="w-full rounded-2xl border border-slate-200/70 bg-slate-100/90 py-3.5 text-center text-2xl font-mono tracking-[0.3em] uppercase text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-lime-400 outline-none"
              />
              {roomCodeError && <p className="text-xs text-rose-500 font-semibold">{roomCodeError}</p>}
              
              <button
                type="submit"
                className="w-full rounded-2xl bg-gradient-to-r from-[#A3E635] to-[#84CC16] py-3.5 font-extrabold text-xs text-slate-950 shadow-[0_6px_20px_rgba(163,230,53,0.35)] hover:brightness-105 active:scale-98 transition"
              >
                Join Room
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                setModalState(null);
                toast.info("Opening table QR scanner...");
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200/80 bg-white/80 py-3 text-xs font-bold text-slate-700 shadow-sm hover:bg-white active:scale-98 transition"
            >
              <QrCode className="h-4 w-4 text-slate-600" /> Scan Table QR
            </button>
          </div>
        </div>
      )}

      {/* 2. PROFILE & SETTINGS MODAL */}
      {modalState === "profile" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative w-full max-w-sm rounded-[32px] border border-white/90 bg-white/95 backdrop-blur-2xl p-6 text-slate-900 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Sliders className="w-5 h-5 text-lime-600" />
                <h2 className="text-lg font-bold font-display text-slate-900">Profile &amp; Settings</h2>
              </div>
              <button
                type="button"
                onClick={() => setModalState(null)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Full Display Name
                </label>
                <input
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200/70 bg-slate-100/90 px-4 py-2.5 text-xs text-slate-900 font-medium outline-none focus:ring-2 focus:ring-lime-400"
                />
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Default Receiving UPI VPA
                </label>
                <input
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200/70 bg-slate-100/90 px-4 py-2.5 text-xs font-mono text-slate-900 font-medium outline-none focus:ring-2 focus:ring-lime-400"
                />
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Monthly Budget Cap (₹)
                </label>
                <input
                  type="number"
                  value={monthlyCap}
                  onChange={(e) => setMonthlyCap(Number(e.target.value) || 6000)}
                  className="w-full rounded-2xl border border-slate-200/70 bg-slate-100/90 px-4 py-2.5 text-xs font-mono text-slate-900 font-medium outline-none focus:ring-2 focus:ring-lime-400"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setModalState(null);
                toast.success("Profile & Settings saved successfully!");
              }}
              className="w-full rounded-2xl bg-gradient-to-r from-[#A3E635] to-[#84CC16] py-3.5 font-extrabold text-xs text-slate-950 shadow-[0_6px_20px_rgba(163,230,53,0.35)] hover:brightness-105 active:scale-98 transition"
            >
              Save Settings
            </button>
          </div>
        </div>
      )}

      {/* 3. QUICK-LOG SPEND MODAL */}
      {modalState === "quickLog" && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/30 backdrop-blur-md p-0 sm:p-4 animate-in fade-in duration-200">
          <button type="button" className="absolute inset-0" aria-label="Close" onClick={() => setModalState(null)} />
          <div className="relative w-full max-w-sm rounded-t-[32px] sm:rounded-[32px] border border-white/90 bg-white/95 backdrop-blur-2xl p-6 pb-12 sm:pb-6 shadow-2xl space-y-4 text-slate-900 animate-in slide-in-from-bottom-6 duration-300 z-50">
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
                onClick={() => setModalState(null)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Micro Chips */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  handleQuickSpend("Chai", 20);
                  setModalState(null);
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
                  setModalState(null);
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
                  setModalState(null);
                }}
                className="p-3 rounded-2xl border border-slate-200/70 bg-slate-100/80 hover:bg-lime-50 hover:border-lime-300 transition text-center space-y-1"
              >
                <UtensilsCrossed className="w-5 h-5 mx-auto text-orange-600" />
                <p className="text-xs font-bold text-slate-800">Snacks</p>
                <p className="text-[10px] font-mono text-slate-500">₹60</p>
              </button>
            </div>

            {/* Custom Amount Form */}
            <form onSubmit={handleCustomQuickLog} className="space-y-3 pt-1">
              {/* Scanner & UPI Utility Strip */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => billScanInputRef.current?.click()}
                  disabled={scanningOCR}
                  className="bg-slate-100/80 border border-slate-200/60 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 hover:bg-slate-200/70 transition active:scale-95 disabled:opacity-50"
                >
                  <Camera className="w-3.5 h-3.5 text-lime-600" />
                  <span>{scanningOCR ? "Scanning…" : "📷 Snap Bill & Split"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== "undefined") {
                      window.location.href = "upi://pay";
                    }
                    toast.info("Opening UPI scanner app...");
                  }}
                  className="bg-slate-100/80 border border-slate-200/60 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 hover:bg-slate-200/70 transition active:scale-95"
                >
                  <QrCode className="w-3.5 h-3.5 text-sky-600" />
                  <span>⚡ Scan Merchant UPI</span>
                </button>
              </div>

              <div>
                <input
                  type="number"
                  value={quickAmount}
                  onChange={(e) => setQuickAmount(e.target.value)}
                  placeholder="Enter amount (₹)..."
                  className="w-full rounded-2xl border border-slate-200/70 bg-slate-100/90 px-4 py-2.5 text-xs text-slate-900 font-mono outline-none focus:ring-2 focus:ring-lime-400"
                />
              </div>
              <div>
                <input
                  type="text"
                  value={quickNote}
                  onChange={(e) => setQuickNote(e.target.value)}
                  placeholder="Note (e.g. Lunch with team)..."
                  className="w-full rounded-2xl border border-slate-200/70 bg-slate-100/90 px-4 py-2.5 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-lime-400"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#A3E635] to-[#84CC16] text-slate-950 font-extrabold text-xs shadow-[0_6px_20px_rgba(163,230,53,0.35)] hover:brightness-105 active:scale-98 transition flex items-center justify-center gap-2"
              >
                <Receipt className="w-4 h-4" /> Log to Ledger
              </button>
            </form>
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------
          BOTTOM DOCK: 5-SLOT STATEFUL TAB NAVIGATION DOCK (z-30 with Auto-Hide)
          ------------------------------------------------------------- */}
      <nav
        className={`fixed inset-x-5 bottom-4 z-30 mx-auto max-w-sm flex items-center justify-between rounded-full border border-white/80 bg-white/85 px-6 py-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.06)] backdrop-blur-2xl transition-all duration-300 ${
          modalState !== null
            ? "translate-y-32 opacity-0 pointer-events-none"
            : "translate-y-0 opacity-100"
        }`}
      >
        {/* 1. Home */}
        <button
          type="button"
          onClick={() => setActiveTab("home")}
          className={`flex flex-col items-center gap-0.5 transition-colors ${
            activeTab === "home" ? "text-[#65A30D]" : "text-slate-400 hover:text-slate-600"
          }`}
          aria-label="Home Tab"
        >
          <Home className="h-5 w-5 stroke-[2.2]" />
          <span className="text-[10px] font-bold">Home</span>
        </button>

        {/* 2. Rooms */}
        <button
          type="button"
          onClick={() => setActiveTab("rooms")}
          className={`flex flex-col items-center gap-0.5 transition-colors ${
            activeTab === "rooms" ? "text-[#65A30D]" : "text-slate-400 hover:text-slate-600"
          }`}
          aria-label="Rooms Tab"
        >
          <Users className="h-5 w-5 stroke-[2]" />
          <span className="text-[10px] font-medium">Rooms</span>
        </button>

        {/* 3. Floating (+) Quick-Log Trigger */}
        <button
          type="button"
          onClick={() => setModalState("quickLog")}
          className="-mt-6 flex h-12 w-12 items-center justify-center rounded-full border-2 border-white bg-gradient-to-tr from-[#A3E635] to-[#BEF264] text-slate-950 shadow-[0_8px_20px_rgba(163,230,53,0.55)] active:scale-90 transition-transform"
          aria-label="Quick Log"
        >
          <Plus className="h-6 w-6 stroke-[2.5]" />
        </button>

        {/* 4. Friends */}
        <button
          type="button"
          onClick={() => setActiveTab("friends")}
          className={`flex flex-col items-center gap-0.5 transition-colors ${
            activeTab === "friends" ? "text-[#65A30D]" : "text-slate-400 hover:text-slate-600"
          }`}
          aria-label="Friends Tab"
        >
          <UserCheck className="h-5 w-5 stroke-[2]" />
          <span className="text-[10px] font-medium">Friends</span>
        </button>

        {/* 5. Vault */}
        <button
          type="button"
          onClick={() => setActiveTab("vault")}
          className={`flex flex-col items-center gap-0.5 transition-colors ${
            activeTab === "vault" ? "text-[#65A30D]" : "text-slate-400 hover:text-slate-600"
          }`}
          aria-label="Vault Tab"
        >
          <FolderLock className="h-5 w-5 stroke-[2]" />
          <span className="text-[10px] font-medium">Vault</span>
        </button>
      </nav>

    </div>
  );
}

export default SplitClubDashboard;
