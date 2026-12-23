import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { BottomFade } from "./bottom-fade";

/** The screen’s total and its one button, floating at thumb height on a colour block. */
export function ActionBar({
  label,
  value,
  tone = "pop-blue",
  children,
}: {
  label: string;
  value: string;
  tone?: string;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-x-0 bottom-[var(--bar-shift,0px)] z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <BottomFade />
      <div
        className={cn(
          "pop relative mx-auto flex max-w-md flex-wrap items-center gap-x-3 gap-y-1 !rounded-[32px] py-2 pl-6 pr-2 shadow-[0_16px_32px_-12px_var(--shadow)]",
          tone,
        )}
      >
        {/* No min-w-0: when large text needs the room, the button drops below the total. */}
        <div className="max-w-full flex-1">
          <p className="text-xs">{label}</p>
          <p className="num text-2xl font-bold leading-tight">{value}</p>
        </div>
        <div className="ml-auto flex gap-2">{children}</div>
      </div>
    </div>
  );
}
