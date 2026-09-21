import { useEffect, useState } from "react";
import { TrendingUp, Calendar } from "lucide-react";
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

  // Initial active month hover/touch selection
  const [activeIdx, setActiveIdx] = useState<number>(rawPoints.length - 1);
  const activeVal = rawPoints[activeIdx]?.value || 0;

  // Dynamic Y-axis height scaling based on active point and overall monthly values
  const maxVal = Math.max(...monthlyValues, activeVal * 1.15, effectiveCap);
  const dynamicCeiling = maxVal * 1.25;

  // SVG dimensions
  const svgWidth = 380;
  const svgHeight = 150;
  const paddingX = 30;
  const paddingY = 32;
  const graphWidth = svgWidth - paddingX * 2;
  const graphHeight = svgHeight - paddingY * 2;

  // Map data points to SVG coordinates using dynamicCeiling
  const points = rawPoints.map((p, idx) => {
    const x = paddingX + (idx / (rawPoints.length - 1)) * graphWidth;
    const norm = dynamicCeiling > 0 ? p.value / dynamicCeiling : 0;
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
  const budgetY = Math.round(svgHeight - paddingY - (effectiveCap / dynamicCeiling) * graphHeight);

  // Active point
  const activePt = points[activeIdx] || points[points.length - 1]!;

  // Tooltip horizontal clamping (minimum 50px padding from SVG edges)
  const clampedX = Math.max(50, Math.min(activePt.x, svgWidth - 50));

  return (
    <div className="bento-card relative space-y-4 p-5 bg-[#16171C] border border-white/10 rounded-[28px] shadow-2xl">
      {/* 1. Header Spend Cap Layout (Single Non-wrapping Flex Row) */}
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
            <TrendingUp className="w-3.5 h-3.5 text-[#D4FF00]" />
            Monthly Tracker
          </div>
          <p className="text-[11px] text-zinc-500">Interactive velocity spline vs budget</p>
        </div>
        <div className="text-right shrink-0">
          <div className="flex items-baseline justify-end gap-1 font-mono text-xs whitespace-nowrap">
            <span className="font-bold text-[#D4FF00]">₹{monthSpend.toLocaleString()}</span>
            <span className="text-zinc-600">/</span>
            <span className="text-zinc-400">₹{effectiveCap.toLocaleString()}</span>
          </div>
          <span className="block text-[9px] font-semibold tracking-wider text-zinc-500 uppercase">
            SPEND CAP
          </span>
        </div>
      </div>

      {/* 2. SVG Interactive Bezier Spline Container with Dynamic Y-Scaling */}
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
          <path
            d={areaSplinePath}
            fill="url(#wave-area-fill)"
            style={{ transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)" }}
          />

          {/* Path 2: Subdued Budget Ceiling */}
          <line
            x1={paddingX}
            y1={budgetY}
            x2={svgWidth - paddingX}
            y2={budgetY}
            stroke="url(#budget-stroke-slate)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            style={{ transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)" }}
          />

          {/* Path 1: Primary Volt Lime Spline with Smooth Cubic Transition */}
          <path
            d={splinePath}
            fill="none"
            stroke="url(#wave-stroke-volt)"
            strokeWidth="3.5"
            strokeLinecap="round"
            style={{
              transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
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
            style={{ transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)" }}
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
            style={{ transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)" }}
          />

          {/* Embedded SVG Tooltip Group directly anchored to (clampedX, activePt.y) */}
          {activePt && (
            <g
              className="pointer-events-none transition-transform duration-150 ease-out"
              transform={`translate(${clampedX}, ${activePt.y})`}
            >
              {/* Vertical pointer line from curve to bubble */}
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="-16"
                stroke="#D4FF00"
                strokeWidth="1.5"
                strokeDasharray="2 2"
                opacity="0.8"
              />

              {/* Center-anchored Pill Container */}
              <g transform="translate(-48, -44)">
                <rect
                  width="96"
                  height="26"
                  rx="13"
                  fill="#D4FF00"
                  filter="drop-shadow(0px 0px 8px rgba(212, 255, 0, 0.45))"
                />
                <text
                  x="48"
                  y="17"
                  textAnchor="middle"
                  fill="#000000"
                  fontSize="11"
                  fontWeight="800"
                  fontFamily="monospace"
                >
                  {`₹${activePt.value.toLocaleString()}`}
                </text>
              </g>
            </g>
          )}
        </svg>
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

      {/* Sub-stats Row */}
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
