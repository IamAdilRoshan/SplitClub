import { inr } from "@/lib/split";

/** Both totals in one quiet line. Home has them big, so here they only need to be handy. */
export function MoneyLine({ owedToMe, iOwe }: { owedToMe: number; iOwe: number }) {
  const part = (dot: string, label: string, amount: number) => (
    <p className="flex flex-wrap items-center gap-x-2">
      <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: dot }} />
      <span className="text-muted-foreground">{label}</span>
      <span className="num font-semibold">{inr(amount)}</span>
    </p>
  );
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 rounded-[18px] bg-card px-4 py-3 text-sm">
      {part("var(--c-lime)", "Get back", owedToMe)}
      {part("var(--c-orange)", "You owe", iOwe)}
    </div>
  );
}
