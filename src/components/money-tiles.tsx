import { inr } from "@/lib/split";

/** The two numbers that matter, in their colours: lime comes to me, orange is mine to pay. */
export function MoneyTiles({ owedToMe, iOwe }: { owedToMe: number; iOwe: number }) {
  return (
    <div className="flex flex-wrap gap-2.5">
      <div className="pop pop-lime flex-1 basis-[calc(50%-0.3125rem)] p-4">
        <p className="text-xs">You'll get back</p>
        <p className="num text-[26px] font-bold leading-tight">{inr(owedToMe)}</p>
      </div>
      <div className="pop pop-orange flex-1 basis-[calc(50%-0.3125rem)] p-4">
        <p className="text-xs">You owe</p>
        <p className="num text-[26px] font-bold leading-tight">{inr(iOwe)}</p>
      </div>
    </div>
  );
}
