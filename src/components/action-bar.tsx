import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { BottomFade } from "./bottom-fade";

/** The screen's total and its one button, floating at thumb height on a colour block. */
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
    <div className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <BottomFade />
      <div
        className={cn(
          "pop relative mx-auto flex max-w-md items-center gap-3 !rounded-full py-2 pl-6 pr-2 shadow-[0_16px_32px_-12px_var(--shadow)]",
          tone,
        )}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs">{label}</p>
          <p className="num text-2xl font-bold leading-tight">{value}</p>
        </div>
        {children}
      </div>
    </div>
  );
}
