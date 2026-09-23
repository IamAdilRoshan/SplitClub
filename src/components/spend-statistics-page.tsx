import React, { useState } from "react";
import {
  ArrowLeft,
  Share2,
  ArrowUpDown,
  Filter,
  Download,
  UtensilsCrossed,
  CreditCard,
  Car,
  ShoppingBag,
  Coffee,
  Check,
  Calendar,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";

export interface SpendStatisticsPageProps {
  onBack?: () => void;
}

export type Timeframe = "week" | "month" | "year";
export type SortOption = "amount" | "date";
export type CategoryFilter = "all" | "dining" | "subscriptions" | "commute" | "provisions" | "micrologs";

interface MonthData {
  month: string;
  amount: number;
  x: number;
  y: number;
  dateRange: string;
}

interface SpendItem {
  id: string;
  title: string;
  date: string;
  amount: number;
  category: CategoryFilter;
  icon: React.ElementType;
  bgClass: string;
  iconColor: string;
}

const MONTH_SERIES: MonthData[] = [
  { month: "Jun", amount: 420.0, x: 30, y: 85, dateRange: "Jun 1 – Jun 30, 2026" },
  { month: "Jul", amount: 510.0, x: 80, y: 70, dateRange: "Jul 1 – Jul 31, 2026" },
  { month: "Aug", amount: 390.0, x: 130, y: 92, dateRange: "Aug 1 – Aug 31, 2026" },
  { month: "Sep", amount: 620.0, x: 180, y: 38, dateRange: "Sep 1 – Sep 22, 2026" },
  { month: "Oct", amount: 480.0, x: 230, y: 75, dateRange: "Oct 1 – Oct 31, 2026" },
  { month: "Nov", amount: 310.0, x: 280, y: 102, dateRange: "Nov 1 – Nov 30, 2026" },
];

interface ChartConfig {
  pathD: string;
  areaD: string;
  nodeX: number;
  nodeY: number;
  peakText: string;
  labels: string[];
  defaultActiveIdx: number;
}

const TIMEFRAME_CHARTS: Record<Timeframe, ChartConfig> = {
  week: {
    pathD: "M 20,95 C 45,105 60,75 75,82 C 105,92 120,98 135,92 C 155,85 175,25 202,32 C 225,45 240,90 255,88 C 270,85 282,105 290,98",
    areaD: "M 20,95 C 45,105 60,75 75,82 C 105,92 120,98 135,92 C 155,85 175,25 202,32 C 225,45 240,90 255,88 C 270,85 282,105 290,98 L 290,130 L 20,130 Z",
    nodeX: 202,
    nodeY: 32,
    peakText: "Peak Burn: ₹280.00",
    labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    defaultActiveIdx: 4,
  },
  month: {
    pathD: "M 30,85 C 55,95 65,55 80,70 C 105,85 115,98 130,92 C 150,85 160,25 180,38 C 205,50 215,85 230,75 C 255,65 265,115 280,102",
    areaD: "M 30,85 C 55,95 65,55 80,70 C 105,85 115,98 130,92 C 150,85 160,25 180,38 C 205,50 215,85 230,75 C 255,65 265,115 280,102 L 280,130 L 30,130 Z",
    nodeX: 180,
    nodeY: 38,
    peakText: "Peak Burn: ₹620.00",
    labels: ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"],
    defaultActiveIdx: 3,
  },
  year: {
    pathD: "M 40,100 C 70,110 90,75 120,80 C 150,85 170,20 200,30 C 230,40 250,90 275,85",
    areaD: "M 40,100 C 70,110 90,75 120,80 C 150,85 170,20 200,30 C 230,40 250,90 275,85 L 275,130 L 40,130 Z",
    nodeX: 200,
    nodeY: 30,
    peakText: "Peak Burn: ₹4,200.00",
    labels: ["Q1", "Q2", "Q3", "Q4"],
    defaultActiveIdx: 2,
  },
};

const INITIAL_SPENDS: SpendItem[] = [
  {
    id: "sp-1",
    title: "Bistro & Fine Dining",
    date: "21 Sep, 2026",
    amount: 745.0,
    category: "dining",
    icon: UtensilsCrossed,
    bgClass: "bg-orange-100/80 text-orange-800",
    iconColor: "text-orange-700",
  },
  {
    id: "sp-2",
    title: "Figma Pro Suite",
    date: "18 Sep, 2026",
    amount: 450.0,
    category: "subscriptions",
    icon: CreditCard,
    bgClass: "bg-purple-100/80 text-purple-800",
    iconColor: "text-purple-700",
  },
  {
    id: "sp-3",
    title: "Uber Intercity Cab",
    date: "14 Sep, 2026",
    amount: 320.0,
    category: "commute",
    icon: Car,
    bgClass: "bg-sky-100/80 text-sky-800",
    iconColor: "text-sky-700",
  },
  {
    id: "sp-4",
    title: "Blinkit Superstore",
    date: "10 Sep, 2026",
    amount: 285.0,
    category: "provisions",
    icon: ShoppingBag,
    bgClass: "bg-amber-100/80 text-amber-800",
    iconColor: "text-amber-700",
  },
  {
    id: "sp-5",
    title: "Chai & Morning Snacks",
    date: "05 Sep, 2026",
    amount: 120.0,
    category: "micrologs",
    icon: Coffee,
    bgClass: "bg-lime-100/80 text-lime-800",
    iconColor: "text-lime-800",
  },
];

export function SpendStatisticsPage({ onBack }: SpendStatisticsPageProps) {
  const [timeframe, setTimeframe] = useState<Timeframe>("month");
  const [activeLabelIdx, setActiveLabelIdx] = useState<number>(TIMEFRAME_CHARTS.month.defaultActiveIdx);
  const [sortBy, setSortBy] = useState<SortOption>("amount");
  const [filterCategory, setFilterCategory] = useState<CategoryFilter>("all");
  const [showFilterBar, setShowFilterBar] = useState<boolean>(false);

  const currentChart = TIMEFRAME_CHARTS[timeframe];
  const activeMonthData =
    MONTH_SERIES[activeLabelIdx] ||
    MONTH_SERIES[3] || {
      month: "Sep",
      amount: 620.0,
      x: 180,
      y: 38,
      dateRange: "Sep 1 – Sep 22, 2026",
    };

  const handleTimeframeChange = (t: Timeframe) => {
    setTimeframe(t);
    setActiveLabelIdx(TIMEFRAME_CHARTS[t].defaultActiveIdx);
  };

  // Dynamic Total Spend metric calculation
  const baseTotal = 5480.0;
  const timeframeMultiplier = timeframe === "week" ? 0.35 : timeframe === "year" ? 4.2 : 1;
  const currentSpendTotal = (baseTotal * timeframeMultiplier).toFixed(2);

  // Filtered & Sorted Spend Items
  const filteredSpends = INITIAL_SPENDS.filter((item) => {
    if (filterCategory === "all") return true;
    return item.category === filterCategory;
  }).sort((a, b) => {
    if (sortBy === "amount") {
      return b.amount - a.amount;
    } else {
      return b.id.localeCompare(a.id);
    }
  });

  // Action handlers
  const handleDownloadCSV = () => {
    const csvContent =
      "Title,Category,Date,Amount (INR)\n" +
      filteredSpends.map((s) => `"${s.title}","${s.category}","${s.date}",${s.amount}`).join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `SplitClub_Statistics_${activeMonthData.month}_2026.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast.success("Downloaded CSV Spend Report!", {
      description: `Saved ${filteredSpends.length} transaction rows.`,
    });
  };

  const handleShareSummary = async () => {
    const text = `SplitClub Spend Summary (${activeMonthData.month} 2026):\nTotal Spend: ₹${currentSpendTotal}\nTop Category: Bistro & Fine Dining (₹745.00)`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "SplitClub Spend Statistics",
          text: text,
        });
        toast.success("Shared spend summary!");
      } catch {
        // Share dismissed
      }
    } else {
      await navigator.clipboard.writeText(text);
      toast.success("Copied summary to clipboard!", { description: text });
    }
  };

  return (
    <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col justify-between overflow-x-hidden bg-[#F8F9FA] px-5 pt-8 pb-28 font-sans text-slate-900 antialiased selection:bg-lime-200">
      
      {/* 1. Diffuse Ambient Background Glows */}
      <div className="pointer-events-none absolute -top-16 -left-16 h-80 w-80 rounded-full bg-[#D9F99D]/40 blur-[80px] z-0" />
      <div className="pointer-events-none absolute top-36 -right-20 h-80 w-80 rounded-full bg-[#E0E7FF]/50 blur-[90px] z-0" />

      <div className="relative z-10 space-y-6">

        {/* -------------------------------------------------------------
            2. SCREEN HEADER & PRIMARY METRIC
            ------------------------------------------------------------- */}
        <header className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200/60 bg-white/80 text-slate-700 shadow-sm backdrop-blur-md active:scale-95 transition-transform"
            aria-label="Go Back"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <h1 className="text-base font-bold tracking-tight text-slate-900">Statistics</h1>

          <button
            type="button"
            onClick={handleShareSummary}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200/60 bg-white/80 text-slate-700 shadow-sm backdrop-blur-md active:scale-95 transition-transform"
            aria-label="Share Summary"
          >
            <Share2 className="h-4.5 w-4.5" />
          </button>
        </header>

        {/* Hero Spend Metric Display */}
        <div className="text-center space-y-1 py-1">
          <div className="text-4xl font-black tracking-tight text-slate-900">
            ₹{Number(currentSpendTotal).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
          </div>
          <p className="text-xs font-semibold text-slate-400">
            {timeframe === "week"
              ? "Sep 15 – Sep 22, 2026"
              : timeframe === "year"
              ? "Jan 1 – Dec 31, 2026"
              : activeMonthData.dateRange}
          </p>
        </div>

        {/* Time Segmented Control (Week, Month, Year) */}
        <div className="flex justify-center">
          <div className="flex w-fit items-center rounded-full border border-slate-200/70 bg-slate-100/90 p-1 shadow-inner backdrop-blur-md">
            {(["week", "month", "year"] as Timeframe[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleTimeframeChange(t)}
                className={`rounded-full px-5 py-1.5 text-xs transition-all ${
                  timeframe === t
                    ? "bg-[#0F172A] font-bold text-white shadow-sm"
                    : "font-semibold text-slate-500 hover:text-slate-900"
                }`}
              >
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* -------------------------------------------------------------
            3. FLUID SPLINE VELOCITY CHART (Ref 149897.jpg)
            ------------------------------------------------------------- */}
        <section className="relative overflow-hidden rounded-[28px] border border-white/90 bg-white/85 p-5 shadow-[0_12px_36px_rgba(0,0,0,0.03)] backdrop-blur-xl space-y-4">
          
          {/* Internal subtle gradient glow */}
          <div className="pointer-events-none absolute -top-8 -right-8 h-28 w-28 rounded-full bg-lime-300/20 blur-xl" />

          {/* SVG Spline Canvas */}
          <div className="relative w-full">
            <svg viewBox="0 0 310 135" className="w-full overflow-visible">
              <defs>
                <linearGradient id="splineLimeGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#A3E635" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#A3E635" stopOpacity="0.0" />
                </linearGradient>
                <filter id="activeNodeGlow" x="-50%" y="-50%" width="200%" height="200%">
                  <feDropShadow dx="0" dy="2" stdDeviation="4" floodColor="#A3E635" floodOpacity="0.5" />
                </filter>
              </defs>

              {/* Gradient Area Fill Underneath Curve */}
              <path
                d={currentChart.areaD}
                fill="url(#splineLimeGradient)"
                className="transition-all duration-500 ease-out"
              />

              {/* Smooth Deep Slate Spline Stroke */}
              <path
                d={currentChart.pathD}
                fill="none"
                stroke="#0F172A"
                strokeWidth="3.2"
                strokeLinecap="round"
                className="transition-all duration-500 ease-out"
              />

              {/* Vertical Dotted Line from Active Node Pin */}
              <line
                x1={currentChart.nodeX}
                y1={currentChart.nodeY}
                x2={currentChart.nodeX}
                y2={125}
                stroke="#CBD5E1"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                className="transition-all duration-500 ease-out"
              />

              {/* Active Node Pin: White Bead with Lime Glow Aura */}
              <circle
                cx={currentChart.nodeX}
                cy={currentChart.nodeY}
                r="7.5"
                fill="white"
                stroke="#A3E635"
                strokeWidth="3"
                filter="url(#activeNodeGlow)"
                className="transition-all duration-500 ease-out cursor-pointer"
              />
              <circle
                cx={currentChart.nodeX}
                cy={currentChart.nodeY}
                r="2.5"
                fill="#0F172A"
                className="transition-all duration-500 ease-out"
              />

              {/* Floating Pinned Pill Callout above Node */}
              <g
                transform={`translate(${currentChart.nodeX}, ${Math.max(22, currentChart.nodeY - 26)})`}
                className="transition-all duration-500 ease-out"
              >
                <rect
                  x="-65"
                  y="-12"
                  width="130"
                  height="24"
                  rx="12"
                  fill="#0F172A"
                  className="shadow-lg"
                />
                <text
                  x="0"
                  y="3"
                  textAnchor="middle"
                  fill="#A3E635"
                  fontSize="10"
                  fontWeight="800"
                  fontFamily="sans-serif"
                >
                  {currentChart.peakText}
                </text>
              </g>
            </svg>
          </div>

          {/* X-Axis Dynamic Labels */}
          <div className="flex justify-between px-1 pt-1 border-t border-slate-100">
            {currentChart.labels.map((lbl, idx) => (
              <button
                key={lbl}
                type="button"
                onClick={() => setActiveLabelIdx(idx)}
                className={`text-xs transition-all ${
                  activeLabelIdx === idx
                    ? "font-extrabold text-slate-900 underline underline-offset-4 decoration-[#A3E635] decoration-2"
                    : "font-medium text-slate-400 hover:text-slate-600"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </section>

        {/* -------------------------------------------------------------
            4. SORTABLE "TOP SPENDING" SECTION
            ------------------------------------------------------------- */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold tracking-tight text-slate-900">Top Spending</h3>

            <div className="flex items-center gap-2">
              {/* Sort Toggle Button with Fixed Width w-32 to prevent layout shift */}
              <button
                type="button"
                onClick={() => setSortBy((prev) => (prev === "amount" ? "date" : "amount"))}
                className="w-32 justify-center text-center flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/80 px-2 py-1 text-xs font-semibold text-slate-700 shadow-sm active:scale-95 transition-all shrink-0"
              >
                <ArrowUpDown className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                <span className="truncate">{sortBy === "amount" ? "Highest Amount" : "Most Recent"}</span>
              </button>

              {/* Filter Button */}
              <button
                type="button"
                onClick={() => setShowFilterBar((prev) => !prev)}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold shadow-sm active:scale-95 transition-transform ${
                  filterCategory !== "all"
                    ? "border-lime-300 bg-lime-100 text-slate-900 font-bold"
                    : "border-slate-200/80 bg-white/80 text-slate-700"
                }`}
              >
                <Filter className="h-3.5 w-3.5 text-slate-500" />
                <span className="capitalize">{filterCategory === "all" ? "Filter" : filterCategory}</span>
              </button>
            </div>
          </div>

          {/* Filter Category Expandable Pills */}
          {showFilterBar && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 animate-in fade-in duration-200">
              {(["all", "dining", "subscriptions", "commute", "provisions", "micrologs"] as CategoryFilter[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCategory(cat)}
                  className={`rounded-xl px-3 py-1 text-xs font-bold capitalize transition-all whitespace-nowrap ${
                    filterCategory === cat
                      ? "bg-[#0F172A] text-white shadow-sm"
                      : "bg-white/80 border border-slate-200/60 text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {/* List of Spend Items */}
          <div className="space-y-2.5">
            {filteredSpends.length === 0 ? (
              <div className="rounded-2xl border border-slate-200/60 bg-white/80 p-6 text-center text-xs font-semibold text-slate-400">
                No transactions matching selected category filter.
              </div>
            ) : (
              filteredSpends.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-2xl border border-white/90 bg-white/85 p-3.5 shadow-[0_4px_16px_rgba(0,0,0,0.02)] backdrop-blur-md transition hover:shadow-md"
                >
                  <div className="flex items-center gap-3">
                    <div className={`flex h-10 w-10 items-center justify-center rounded-2xl ${item.bgClass}`}>
                      <item.icon className="h-5 w-5 stroke-[2.2]" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">{item.title}</h4>
                      <p className="text-[11px] font-medium text-slate-400">{item.date}</p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-xs font-extrabold text-slate-900">
                      -₹{item.amount.toFixed(2)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

      </div>

      {/* -------------------------------------------------------------
          5. ACTION BAR (BOTTOM)
          ------------------------------------------------------------- */}
      <div className="mt-8 flex items-center gap-3">
        {/* Download CSV Action Button */}
        <button
          type="button"
          onClick={handleDownloadCSV}
          className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-200/80 bg-white/90 py-3.5 px-4 text-xs font-bold text-slate-800 shadow-sm hover:bg-slate-50 active:scale-95 transition-all"
        >
          <Download className="h-4 w-4 text-slate-700" />
          <span>Download CSV</span>
        </button>

        {/* Share Summary Action Button */}
        <button
          type="button"
          onClick={handleShareSummary}
          className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#A3E635] to-[#84CC16] py-3.5 px-4 text-xs font-bold text-slate-950 shadow-[0_6px_20px_rgba(163,230,53,0.35)] hover:brightness-105 active:scale-95 transition-all"
        >
          <Share2 className="h-4 w-4 stroke-[2.5]" />
          <span>Share Summary</span>
        </button>
      </div>

    </div>
  );
}
