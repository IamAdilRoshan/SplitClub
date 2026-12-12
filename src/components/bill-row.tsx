import { Link } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowUpRight, Check } from "lucide-react";
import { myBalanceOn, myShare } from "@/lib/insights";
import { breakdown, inr, payerOf, r2 } from "@/lib/split";
import type { Bill } from "@/lib/types";
import { cn } from "@/lib/utils";

const dateFmt = (t: number) =>
  new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** A bill as a card: the colour tile says which way the money goes before you read a word. */
export function BillRow({ bill, uid }: { bill: Bill; uid: string }) {
  const balance = r2(myBalanceOn(bill, uid));
  const payer = payerOf(bill);
  const first = (id: string) =>
    id === uid ? "You" : (bill.members[id]?.name ?? bill.hostName).split(" ")[0]!;
  const payers = bill.payments ? Object.keys(breakdown(bill).settle!.paidIn) : [payer];
  const who =
    payers.length > 2 ? `${payers.length} people paid` : `${payers.map(first).join(" and ")} paid`;
  const people = bill.memberIds.length;
  const Icon = balance > 0 ? ArrowDownLeft : balance < 0 ? ArrowUpRight : Check;
  return (
    <Link
      to="/bill/$code"
      params={{ code: bill.code }}
      viewTransition
      className="press flex flex-wrap items-center gap-3 rounded-[22px] bg-card p-3"
      style={{ viewTransitionName: `bill-${bill.code}` }}
    >
      <span
        className={cn(
          "flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] text-[#101014]",
          balance > 0
            ? "bg-[var(--c-lime)]"
            : balance < 0
              ? "bg-[var(--c-orange)]"
              : "bg-[var(--c-blue)]",
        )}
        aria-hidden
      >
        <Icon className="h-5 w-5" strokeWidth={2.5} />
      </span>
      <span className="max-w-full flex-1">
        <span className="line-clamp-2 break-words font-semibold">{bill.restaurant}</span>
        <span className="block text-xs text-muted-foreground">
          {dateFmt(bill.createdAt)} · {who} · {people} {people === 1 ? "person" : "people"}
        </span>
      </span>
      <span className="ml-auto shrink-0 text-right">
        <span
          className={cn(
            "num block font-bold",
            balance > 0 && "text-gain",
            balance < 0 && "text-owe",
          )}
        >
          {inr(balance === 0 ? myShare(bill, uid) : Math.abs(balance))}
        </span>
        <span className="block text-xs text-muted-foreground">
          {balance > 0 ? "to get" : balance < 0 ? "to pay" : "your share"}
        </span>
      </span>
    </Link>
  );
}

export function BillList({ bills, uid }: { bills: Bill[]; uid: string }) {
  return (
    <div className="space-y-2">
      {bills.map((b) => (
        <BillRow key={b.code} bill={b} uid={uid} />
      ))}
    </div>
  );
}
