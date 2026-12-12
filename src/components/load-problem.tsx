import { CloudOff } from "lucide-react";
import { useData } from "@/context/DataContext";

/** Says when something didn’t load, so a failure never passes for an empty account. */
export function LoadProblem() {
  const { problem, retry } = useData();
  if (!problem) return null;
  return (
    <div
      role="alert"
      className="mb-3 mt-2 flex items-center gap-2.5 rounded-[18px] border border-destructive bg-card py-1.5 pl-3.5 pr-1.5 text-xs"
    >
      <CloudOff className="h-4 w-4 shrink-0 text-destructive" />
      <p className="min-w-0 flex-1">
        <span className="font-semibold">
          {problem === "failed" ? "Couldn’t load everything." : "Can’t reach SplitClub."}
        </span>{" "}
        Totals may be missing bills.
      </p>
      <button
        type="button"
        onClick={retry}
        className="press tap relative min-h-9 shrink-0 rounded-full bg-button px-4 font-semibold text-primary-foreground"
      >
        Try again
      </button>
    </div>
  );
}
