import { useState } from "react";
import { inr } from "@/lib/splitclub";
import { TrendingUp, Calendar, Zap, AlertCircle } from "lucide-react";

interface SpendingAnalyticsCardProps {
  monthSpend: number;
  monthlyCap: number;
}

export function SpendingAnalyticsCard({ monthSpend, monthlyCap }: SpendingAnalyticsCardProps) {
  const effectiveCap = monthlyCap > 0 ? monthlyCap : 6000;
  const pctUsed = Math.min(100, Math.round((monthSpend / effectiveCap) * 100));

  // Compute days remaining in current calendar month
  const now = new Date();
  const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(0, lastDayOfMonth - now.getDate());

  // Generate 6 monthly data points (Feb..Jul) dynamically based on actual monthSpend
  const baseSpend = monthSpend > 0 ? monthSpend : 12500;

  // Normalized height points (0 to 1) for Bezier curve construction
  const rawPoints = [
    { label: "Feb", value: Math.round(baseSpend * 0.45) },
    { label: "Mar", value: Math.round(baseSpend * 0.62) },
    { label: "Apr", value: Math.round(baseSpend * 0.38) },
    { label: "May", value: Math.round(baseSpend * 0.85) },
    { label: "Jun", value: monthSpend }, // Current active month
    { label: "Jul", value: Math.round(baseSpend * 0.55) },
  ];

  const maxVal = Math.max(effectiveCap, ...rawPoints.map((p) => p.value), 1000);

  // SVG dimensions: viewBox 0 0 380 140
  const svgWidth = 380;
  const svgHeight = 140;
  const paddingX = 25;
  const paddingY = 25;
  const graphWidth = svgWidth - paddingX * 2;
  const graphHeight = svgHeight - paddingY * 2;

  // Map data points to SVG coordinates
  const points = rawPoints.map((p, idx) => {
    const x = paddingX + (idx / (rawPoints.length - 1)) * graphWidth;
    const y = svgHeight - paddingY - (p.value / maxVal) * graphHeight;
    return { ...p, x: Math.round(x), y: Math.round(y) };
  });

  // Build cubic Bezier curve path string (M... C...)
  let splinePath = `M ${points[0]!.x} ${points[0]!.y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i]!;
    const p1 = points[i + 1]!;
    const controlX1 = Math.round(p0.x + (p1.x - p0.x) / 2);
    const controlY1 = p0.y;
    const controlX2 = Math.round(p0.x + (p1.x - p0.x) / 2);
    const controlY2 = p1.y;
    splinePath += ` C ${controlX1} ${controlY1}, ${controlX2} ${controlY2}, ${p1.x} ${p1.y}`;
  }

  // Build area fill path
  const lastPt = points[points.length - 1]!;
  const firstPt = points[0]!;
  const areaSplinePath = `${splinePath} L ${lastPt.x} ${svgHeight - 15} L ${firstPt.x} ${svgHeight - 15} Z`;

  // Secondary projected budget ceiling wave
  const budgetPoints = points.map((p) => ({
    x: p.x,
    y: Math.round(svgHeight - paddingY - (effectiveCap * 0.85 / maxVal) * graphHeight),
  }));
  let budgetSplinePath = `M ${budgetPoints[0]!.x} ${budgetPoints[0]!.y}`;
  for (let i = 0; i < budgetPoints.length - 1; i++) {
    const p0 = budgetPoints[i]!;
    const p1 = budgetPoints[i + 1]!;
    const controlX1 = Math.round(p0.x + (p1.x - p0.x) / 2);
    const controlY1 = p0.y - 10;
    const controlX2 = Math.round(p0.x + (p1.x - p0.x) / 2);
    const controlY2 = p1.y + 10;
    budgetSplinePath += ` C ${controlX1} ${controlY1}, ${controlX2} ${controlY2}, ${p1.x} ${p1.y}`;
  }

  // Interactive Hover / Touch state
  const [activeIdx, setActiveIdx] = useState<number>(4); // Default to Jun (active month)
  const activePt = points[activeIdx] || points[4]!;

  return (
    <div className="bento-card relative space-y-4 p-5 bg-[#18191D] border border-white/5 rounded-[28px] shadow-2xl">
      {/* Top Header & Spend Ratio */}
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#CCFF00]" />
            <h3 className="text-sm font-bold text-white tracking-tight font-display">
              Monthly Tracker
            </h3>
          </div>
          <p className="text-xs text-zinc-400">Interactive velocity spline vs budget</p>
        </div>

        <div className="text-right">
          <p className="font-mono text-base font-extrabold text-white tabular-nums">
            <span className={pctUsed > 100 ? "text-[#F87171]" : "text-[#CCFF00]"}>
              {inr(monthSpend)}
            </span>
            <span className="text-xs text-zinc-500 font-normal"> / {inr(effectiveCap)}</span>
          </p>
          <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block font-mono">
            {pctUsed > 100 ? "Cap Exceeded" : "Spend Cap"}
          </span>
        </div>
      </div>

      {/* SVG Interactive Bezier Spline Container */}
      <div className="relative h-40 w-full overflow-hidden rounded-2xl bg-[#0A0A0C]/80 p-2 border border-white/5 select-none">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-full w-full overflow-visible"
          preserveAspectRatio="none"
        >
          <defs>
            {/* Soft Translucent Wave Fill Gradient */}
            <linearGradient id="wave-area-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#CCFF00" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#CCFF00" stopOpacity="0.0" />
            </linearGradient>

            {/* Volt Lime Animated Stroke Gradient */}
            <linearGradient id="wave-stroke-volt" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#D4FF00" />
              <stop offset="50%" stopColor="#CCFF00" />
              <stop offset="100%" stopColor="#A3E635" />
            </linearGradient>

            {/* Lavender Budget Stroke Gradient */}
            <linearGradient id="budget-stroke-slate" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#C4B5FD" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#64748B" stopOpacity="0.2" />
            </linearGradient>
          </defs>

          {/* Background Grid Lines */}
          <line x1="20" y1="30" x2="360" y2="30" stroke="rgba(255,255,255,0.04)" strokeDasharray="3 3" />
          <line x1="20" y1="70" x2="360" y2="70" stroke="rgba(255,255,255,0.04)" strokeDasharray="3 3" />
          <line x1="20" y1="110" x2="360" y2="110" stroke="rgba(255,255,255,0.04)" strokeDasharray="3 3" />

          {/* Translucent Fill beneath Volt Lime Spline */}
          <path d={areaSplinePath} fill="url(#wave-area-fill)" />

          {/* Path 2: Subdued Projected Budget Ceiling */}
          <path
            d={budgetSplinePath}
            fill="none"
            stroke="url(#budget-stroke-slate)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray="4 4"
          />

          {/* Path 1: Primary Volt Lime Spline with CSS Draw Animation */}
          <path
            d={splinePath}
            fill="none"
            stroke="url(#wave-stroke-volt)"
            strokeWidth="3.5"
            strokeLinecap="round"
            style={{
              strokeDasharray: 1000,
              strokeDashoffset: 0,
              transition: "stroke-dashoffset 1.5s ease-in-out",
            }}
          />

          {/* Vertical dashed guide line under active point */}
          <line
            x1={activePt.x}
            y1={activePt.y}
            x2={activePt.x}
            y2={svgHeight - 15}
            stroke="#CCFF00"
            strokeOpacity="0.4"
            strokeWidth="1.5"
            strokeDasharray="2 2"
          />

          {/* All Data Points on Spline */}
          {points.map((pt, idx) => (
            <circle
              key={pt.label}
              cx={pt.x}
              cy={pt.y}
              r={idx === activeIdx ? "6" : "3.5"}
              fill={idx === activeIdx ? "#CCFF00" : "#18191D"}
              stroke="#CCFF00"
              strokeWidth={idx === activeIdx ? "2" : "1.5"}
              className="cursor-pointer transition-all duration-200"
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => setActiveIdx(idx)}
            />
          ))}

          {/* Active Glowing Ring */}
          <circle
            cx={activePt.x}
            cy={activePt.y}
            r="9"
            fill="none"
            stroke="#CCFF00"
            strokeOpacity="0.4"
            className="animate-ping"
          />
        </svg>

        {/* Floating Volt Lime Tooltip Pill */}
        <div
          className="absolute pointer-events-none transition-all duration-200 -translate-x-1/2 -translate-y-full"
          style={{
            left: `${(activePt.x / svgWidth) * 100}%`,
            top: `${(activePt.y / svgHeight) * 100 - 8}%`,
          }}
        >
          <div className="flex items-center gap-1.5 rounded-full bg-[#CCFF00] px-3 py-1 font-mono text-[11px] font-extrabold text-zinc-950 shadow-xl shadow-[#CCFF00]/20">
            <Zap className="h-3 w-3 text-zinc-950 fill-zinc-950" />
            <span>{inr(activePt.value)}</span>
          </div>
          <div className="mx-auto -mt-0.5 h-1.5 w-1.5 rotate-45 bg-[#CCFF00]" />
        </div>
      </div>

      {/* Month Labels Axis */}
      <div className="flex justify-between px-2 text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-mono">
        {points.map((pt, idx) => (
          <button
            key={pt.label}
            type="button"
            onClick={() => setActiveIdx(idx)}
            className={`transition ${
              idx === activeIdx ? "text-[#CCFF00] font-extrabold scale-110" : "hover:text-zinc-300"
            }`}
          >
            {pt.label}
          </button>
        ))}
      </div>

      {/* Sub-stats Row */}
      <div className="grid grid-cols-2 gap-3 pt-1">
        {/* % Used Pill Badge */}
        <div className="flex items-center justify-between rounded-2xl bg-zinc-900/80 p-3 border border-white/5">
          <span className="text-xs text-zinc-400 font-semibold">% Used</span>
          <div className="flex items-center gap-2">
            <div className="h-2 w-12 overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full rounded-full transition-all ${
                  pctUsed > 100 ? "bg-[#F87171]" : "bg-[#CCFF00]"
                }`}
                style={{ width: `${Math.min(pctUsed, 100)}%` }}
              />
            </div>
            <span
              className={`font-mono text-xs font-bold ${
                pctUsed > 100 ? "text-[#F87171]" : "text-[#CCFF00]"
              }`}
            >
              {pctUsed}%
            </span>
          </div>
        </div>

        {/* Days Remaining Pill Badge */}
        <div className="flex items-center justify-between rounded-2xl bg-zinc-900/80 p-3 border border-white/5">
          <span className="text-xs text-zinc-400 font-semibold flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-violet-400" /> Cycle
          </span>
          <span className="font-mono text-xs font-bold text-violet-300">
            {daysLeft} Days Left
          </span>
        </div>
      </div>
    </div>
  );
}
