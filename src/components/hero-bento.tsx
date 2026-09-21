import { inr } from "@/lib/splitclub";

interface HeroBentoProps {
  toCollect: number;
  toPay: number;
}

export function HeroBento({ toCollect, toPay }: HeroBentoProps) {
  const netDues = toCollect - toPay;

  return (
    <div
      className="relative overflow-hidden rounded-[28px] p-6 text-white shadow-xl"
      style={{
        background: "linear-gradient(135deg, #6366F1 0%, #4F46E5 50%, #4338CA 100%)",
        border: "1px solid rgba(255, 255, 255, 0.1)",
      }}
    >
      {/* Background ambient lighting subtle shapes */}
      <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-purple-900/40 blur-3xl" />

      <div className="relative z-10 space-y-4">
        {/* Top Header Label */}
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold tracking-wider text-purple-200/80 uppercase font-display">
            Active Group Dues
          </span>
          <span className="rounded-full bg-white/10 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-purple-200/80 uppercase font-mono">
            Live Ledger
          </span>
        </div>

        {/* Primary Metric: Net dues in ₹ */}
        <div className="space-y-1">
          <p className="font-mono text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums text-white">
            {inr(netDues)}
          </p>
          <p className="text-xs text-violet-200 font-medium">
            {netDues >= 0 ? "Net balance to collect from group" : "Net balance to pay to hosts"}
          </p>
        </div>

        {/* Sub-Metrics: Dual Pill Badges */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          {/* To Collect Pill */}
          <div className="flex items-center gap-2 rounded-full bg-white/15 backdrop-blur-md px-3.5 py-1.5 text-xs font-semibold text-white border border-white/10">
            <span className="h-2 w-2 rounded-full bg-[#34D399] shadow-[0_0_8px_#34D399]" />
            <span>To Collect:</span>
            <span className="font-mono tabular-nums text-emerald-300 font-bold">
              {inr(toCollect)}
            </span>
          </div>

          {/* To Pay Pill */}
          <div className="flex items-center gap-2 rounded-full bg-black/30 backdrop-blur-md px-3.5 py-1.5 text-xs font-semibold text-violet-200 border border-white/5">
            <span className="h-2 w-2 rounded-full bg-[#F87171] shadow-[0_0_8px_#F87171]" />
            <span>To Pay:</span>
            <span className="font-mono tabular-nums text-rose-300 font-bold">
              {inr(toPay)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
