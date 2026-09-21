import { useEffect, useState } from "react";
import { inr } from "@/lib/splitclub";
import { TrendingUp, Calendar, Zap } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";

interface MonthlyTrackerProps {
  monthSpend?: number;
  monthlyCap?: number;
}

export function MonthlyTracker({ monthSpend = 0, monthlyCap = 6000 }: MonthlyTrackerProps) {
  const { user, profile: authProfile } = useAuth();
  const [monthlyClaims, setMonthlyClaims] = useState<Record<string, number>>({});

  const effectiveCap = authProfile?.monthlyCap || (monthlyCap > 0 ? monthlyCap : 6000);
  const pctUsed = Math.min(100, Math.round((monthSpend / effectiveCap) * 100));

  // Compute days remaining in current calendar month
  const now = new Date();
  const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(0, lastDayOfMonth - now.getDate());

  useEffect(() => {
    async function fetchUserClaims() {
      if (!user?.id) return;
      try {
        const { data: claims, error } = await supabase
          .from("bill_claims")
          .select("amount, created_at, is_settled")
          .eq("user_id", user.id)
          .eq("is_settled", true);

        if (!error && claims && claims.length > 0) {
          const aggregated: Record<string, number> = {};
          claims.forEach((c) => {
            if (c.created_at) {
              const date = new Date(c.created_at);
              const monthKey = date.toLocaleDateString("en-US", { month: "short" });
              const amt = Number(c.amount) || 0;
              aggregated[monthKey] = (aggregated[monthKey] || 0) + amt;
            }
          });
          setMonthlyClaims(aggregated);
        }
      } catch (err) {
        console.warn("Failed to fetch bill_claims from Supabase:", err);
      }
    }
    fetchUserClaims();
  }, [user?.id]);

  // Generate 6 month labels (5 past months + 1 current active month)
  const getMonthLabels = () => {
    const labels: string[] = [];
    for (let i = 5; i >= 0; i--) {
      const monthDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
      labels.push(monthDate.toLocaleDateString("en-US", { month: "short" }));
    }
    return labels;
  };

  const monthLabels = getMonthLabels();

  // Baseline data: check settled claims first; if empty for current month, fallback to monthSpend
  const monthlyValues = monthLabels.map((label, idx) => {
    if (monthlyClaims[label] !== undefined) {
      return monthlyClaims[label]!;
    }
    if (idx === monthLabels.length - 1 && monthSpend > 0) {
      return monthSpend;
    }
    return 0;
  });

  const rawPoints = monthLabels.map((label, idx) => ({
    label,
    value: monthlyValues[idx] || 0,
  }));

  // Dynamic vertical chart bounds calculation
  const maxVal = Math.max(...monthlyValues, effectiveCap) * 1.25;

  // SVG dimensions with minimum 32px vertical padding
  const svgWidth = 380;
  const svgHeight = 150;
  const paddingX = 30;
  const paddingY = 32; // Minimum 32px top and bottom padding
  const graphWidth = svgWidth - paddingX * 2;
  const graphHeight = svgHeight - paddingY * 2;

  // Map data points to SVG coordinates
  const points = rawPoints.map((p, idx) => {
    const x = paddingX + (idx / (rawPoints.length - 1)) * graphWidth;
    const norm = maxVal > 0 ? p.value / maxVal : 0;
    const y = svgHeight - paddingY - norm * graphHeight;
    return { ...p, x: Math.round(x), y: Math.round(y) };
  });

  // Build cubic Bezier curve path string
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
  const areaSplinePath = `${splinePath} L ${lastPt.x} ${svgHeight - paddingY} L ${firstPt.x} ${svgHeight - paddingY} Z`;

  // Secondary projected budget ceiling line
  const budgetY = Math.round(svgHeight - paddingY - (effectiveCap / maxVal) * graphHeight);

  // Interactive Hover / Touch state
  const [activeIdx, setActiveIdx] = useState<number>(points.length - 1); // Default to current active month
  const activePt = points[activeIdx] || points[points.length - 1]!;

  // Tooltip positioning anchored directly to active point with clamped horizontal offset
  const clampedX = Math.max(48, Math.min(activePt.x, svgWidth - 48));
  const tooltipTop = activePt.y - 36;

  return (
    <div className="bento-card relative space-y-4 p-5 bg-[#16171C] border border-white/10 rounded-[28px] shadow-2xl">
      {/* Top Header & Spend Ratio with Mobile Spacing Fix */}
      <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#D4FF00]" />
            <h3 className="text-sm font-bold text-white tracking-tight font-display">
              Monthly Tracker
            </h3>
          </div>
          <p className="text-xs text-zinc-400">Interactive velocity spline vs budget</p>
        </div>

        <div className="text-right">
          <p className="font-mono text-base font-extrabold text-white tabular-nums">
            <span className={pctUsed > 100 ? "text-[#F87171]" : "text-[#D4FF00]"}>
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
      <div className="relative h-44 w-full overflow-visible rounded-2xl bg-[#0E0F12]/90 p-2 border border-white/5 select-none my-3">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-full w-full overflow-visible"
          preserveAspectRatio="none"
        >
          <defs>
            {/* Soft Translucent Wave Fill Gradient */}
            <linearGradient id="wave-area-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D4FF00" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#D4FF00" stopOpacity="0.0" />
            </linearGradient>

            {/* Volt Lime Animated Stroke Gradient */}
            <linearGradient id="wave-stroke-volt" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#D4FF00" />
              <stop offset="50%" stopColor="#CCFF00" />
              <stop offset="100%" stopColor="#A3E635" />
            </linearGradient>

            {/* Lavender Budget Stroke Gradient */}
            <linearGradient id="budget-stroke-slate" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#C4B5FD" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#64748B" stopOpacity="0.15" />
            </linearGradient>
          </defs>

          {/* Background Grid Lines */}
          <line x1={paddingX} y1={paddingY} x2={svgWidth - paddingX} y2={paddingY} stroke="rgba(255,255,255,0.04)" strokeDasharray="3 3" />
          <line x1={paddingX} y1={svgHeight / 2} x2={svgWidth - paddingX} y2={svgHeight / 2} stroke="rgba(255,255,255,0.04)" strokeDasharray="3 3" />
          <line x1={paddingX} y1={svgHeight - paddingY} x2={svgWidth - paddingX} y2={svgHeight - paddingY} stroke="rgba(255,255,255,0.04)" strokeDasharray="3 3" />

          {/* Translucent Fill beneath Volt Lime Spline */}
          <path d={areaSplinePath} fill="url(#wave-area-fill)" />

          {/* Path 2: Subdued Budget Ceiling */}
          <line
            x1={paddingX}
            y1={budgetY}
            x2={svgWidth - paddingX}
            y2={budgetY}
            stroke="url(#budget-stroke-slate)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />

          {/* Path 1: Primary Volt Lime Spline */}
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
            y2={svgHeight - paddingY}
            stroke="#D4FF00"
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
              fill={idx === activeIdx ? "#D4FF00" : "#16171C"}
              stroke="#D4FF00"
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
            stroke="#D4FF00"
            strokeOpacity="0.4"
            className="animate-ping"
          />
        </svg>

        {/* Floating Clamped Volt Lime Tooltip Pill */}
        <div
          className="absolute pointer-events-none transition-all duration-200 -translate-x-1/2 -translate-y-full z-20"
          style={{
            left: `${(clampedX / svgWidth) * 100}%`,
            top: `${(tooltipTop / svgHeight) * 100}%`,
          }}
        >
          <div className="flex items-center gap-1.5 rounded-full bg-[#D4FF00] px-3 py-1 font-mono text-[11px] font-extrabold text-black shadow-xl shadow-[#D4FF00]/20 whitespace-nowrap">
            <Zap className="h-3 w-3 text-black fill-black" />
            <span>{inr(activePt.value)}</span>
          </div>
          <div className="mx-auto -mt-0.5 h-1.5 w-1.5 rotate-45 bg-[#D4FF00]" />
        </div>
      </div>

      {/* Month Labels Axis */}
      <div className="flex justify-between px-2 text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-mono mb-2">
        {points.map((pt, idx) => (
          <button
            key={pt.label}
            type="button"
            onClick={() => setActiveIdx(idx)}
            className={`transition ${
              idx === activeIdx ? "text-[#D4FF00] font-extrabold scale-110" : "hover:text-zinc-300"
            }`}
          >
            {pt.label}
          </button>
        ))}
      </div>

      {/* Sub-stats Row (Mobile Spacing Fix) */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
        {/* % Used Pill Badge */}
        <div className="flex-1 flex items-center justify-between rounded-2xl bg-zinc-900/80 p-3 border border-white/5">
          <span className="text-xs text-zinc-400 font-semibold">% Used</span>
          <div className="flex items-center gap-2">
            <div className="h-2 w-12 overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full rounded-full transition-all ${
                  pctUsed > 100 ? "bg-[#F87171]" : "bg-[#D4FF00]"
                }`}
                style={{ width: `${Math.min(pctUsed, 100)}%` }}
              />
            </div>
            <span
              className={`font-mono text-xs font-bold ${
                pctUsed > 100 ? "text-[#F87171]" : "text-[#D4FF00]"
              }`}
            >
              {pctUsed}%
            </span>
          </div>
        </div>

        {/* Billing Cycle & Days Remaining Badge */}
        <div className="flex-1 flex items-center justify-between gap-3 flex-wrap rounded-2xl bg-zinc-900/80 p-3 border border-white/5 mb-3">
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

export const SpendingAnalyticsCard = MonthlyTracker;
