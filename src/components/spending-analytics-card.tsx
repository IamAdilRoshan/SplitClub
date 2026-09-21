import { inr } from "@/lib/splitclub";
import { TrendingUp, Calendar } from "lucide-react";

interface SpendingAnalyticsCardProps {
  monthSpend: number;
  monthlyCap: number;
}

export function SpendingAnalyticsCard({ monthSpend, monthlyCap }: SpendingAnalyticsCardProps) {
  const effectiveCap = monthlyCap > 0 ? monthlyCap : 6000;
  const pctUsed = Math.min(100, Math.round((monthSpend / effectiveCap) * 100));

  // Compute days remaining in the current calendar month
  const now = new Date();
  const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(0, lastDayOfMonth - now.getDate());

  // Smooth SVG Bezier Dual-Wave Data Points inspiration from graph and ui ideas.jpg
  // Path 1 (Actual Spend Curve): smooth wave passing through active data point at Jun (index 4)
  const actualPathD = "M 20 85 C 50 65, 80 110, 120 90 C 160 70, 200 100, 240 55 C 280 20, 320 60, 360 75";

  // Gradient area fill path for Path 1
  const areaPathD = `${actualPathD} L 360 130 L 20 130 Z`;

  // Path 2 (Projected Budget Curve): contrasting smooth wave
  const budgetPathD = "M 20 70 C 60 95, 100 60, 140 85 C 180 105, 220 50, 240 78 C 260 98, 300 45, 360 60";

  // Highlight point coordinates (Jun data point at X=240, Y=55)
  const tooltipX = 240;
  const tooltipY = 55;
  const activeWeekVelocity = Math.round(monthSpend * 0.28) || 1250;

  return (
    <div className="bento-card relative space-y-4 p-5 bg-[#18191D] border border-white/5 rounded-[28px]">
      {/* Top Title & Spent Ratio */}
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#CCFF00]" />
            <h3 className="text-sm font-bold text-white tracking-tight">Monthly Tracker</h3>
          </div>
          <p className="text-xs text-zinc-400">Current velocity vs spend cap</p>
        </div>

        <div className="text-right">
          <p className="font-mono text-base font-extrabold text-white tabular-nums">
            <span className="text-[#CCFF00]">{inr(monthSpend)}</span>
            <span className="text-xs text-zinc-500 font-normal"> / {inr(effectiveCap)}</span>
          </p>
          <span className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider block">
            Budget Cap
          </span>
        </div>
      </div>

      {/* SVG Dual-Wave Bezier Graph Container */}
      <div className="relative h-36 w-full overflow-hidden rounded-2xl bg-[#121316]/60 p-2 border border-white/5">
        <svg
          viewBox="0 0 380 140"
          className="h-full w-full overflow-visible"
          preserveAspectRatio="none"
        >
          <defs>
            {/* Volt Lime Area Gradient */}
            <linearGradient id="lime-area-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#CCFF00" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#CCFF00" stopOpacity="0.0" />
            </linearGradient>

            {/* Volt Lime Line Gradient */}
            <linearGradient id="lime-stroke-gradient" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#D4FF00" />
              <stop offset="100%" stopColor="#CCFF00" />
            </linearGradient>

            {/* Lavender/Slate Budget Stroke Gradient */}
            <linearGradient id="slate-stroke-gradient" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#C4B5FD" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#71717A" stopOpacity="0.3" />
            </linearGradient>
          </defs>

          {/* Background Grid Lines */}
          <line x1="20" y1="35" x2="360" y2="35" stroke="rgba(255,255,255,0.04)" strokeDasharray="4 4" />
          <line x1="20" y1="75" x2="360" y2="75" stroke="rgba(255,255,255,0.04)" strokeDasharray="4 4" />
          <line x1="20" y1="115" x2="360" y2="115" stroke="rgba(255,255,255,0.04)" strokeDasharray="4 4" />

          {/* Area Fill beneath Volt Lime Wave */}
          <path d={areaPathD} fill="url(#lime-area-gradient)" />

          {/* Path 2: Subdued Budget Wave */}
          <path
            d={budgetPathD}
            fill="none"
            stroke="url(#slate-stroke-gradient)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {/* Path 1: Primary Volt Lime Wave */}
          <path
            d={actualPathD}
            fill="none"
            stroke="url(#lime-stroke-gradient)"
            strokeWidth="3.5"
            strokeLinecap="round"
          />

          {/* Vertical highlight bar under active point */}
          <line
            x1={tooltipX}
            y1={tooltipY}
            x2={tooltipX}
            y2="125"
            stroke="#CCFF00"
            strokeOpacity="0.3"
            strokeWidth="1.5"
            strokeDasharray="2 2"
          />

          {/* Glowing active data point */}
          <circle cx={tooltipX} cy={tooltipY} r="6" fill="#CCFF00" className="animate-pulse" />
          <circle cx={tooltipX} cy={tooltipY} r="3" fill="#121316" />
        </svg>

        {/* Floating Volt Lime Tooltip Pill */}
        <div
          className="absolute -translate-x-1/2 -translate-y-full pointer-events-none transition-all duration-300"
          style={{ left: "63%", top: "34%" }}
        >
          <div className="flex items-center gap-1 rounded-full bg-[#CCFF00] px-2.5 py-1 font-mono text-[11px] font-extrabold text-zinc-950 shadow-lg shadow-[#CCFF00]/20">
            <span>{inr(activeWeekVelocity)}</span>
          </div>
          {/* Tooltip triangle tail */}
          <div className="mx-auto -mt-0.5 h-1.5 w-1.5 rotate-45 bg-[#CCFF00]" />
        </div>
      </div>

      {/* Month Labels Axis */}
      <div className="flex justify-between px-2 text-[10px] font-semibold text-zinc-500 uppercase tracking-wider font-mono">
        <span>Feb</span>
        <span>Mar</span>
        <span>Apr</span>
        <span>May</span>
        <span className="text-[#CCFF00] font-bold">Jun</span>
        <span>Jul</span>
        <span>Aug</span>
      </div>

      {/* Bottom Sub-stats Row */}
      <div className="grid grid-cols-2 gap-3 pt-1">
        {/* % Used Pill Badge */}
        <div className="flex items-center justify-between rounded-xl bg-zinc-900/80 p-3 border border-zinc-800/80">
          <span className="text-xs text-zinc-400 font-medium">% Used</span>
          <div className="flex items-center gap-2">
            <div className="h-2 w-12 overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full rounded-full transition-all ${pctUsed > 100 ? "bg-[#F87171]" : "bg-[#CCFF00]"}`}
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
        <div className="flex items-center justify-between rounded-xl bg-zinc-900/80 p-3 border border-zinc-800/80">
          <span className="text-xs text-zinc-400 font-medium flex items-center gap-1.5">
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
