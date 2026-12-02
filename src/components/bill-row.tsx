import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { myBalanceOn, myShare } from "@/lib/insights";
import { inr, payerOf } from "@/lib/split";
import type { Bill } from "@/lib/types";
import { Balance } from "./kit";

const dateFmt = (t: number) =>
  new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function BillRow({ bill, uid }: { bill: Bill; uid: string }) {
  const balance = myBalanceOn(bill, uid);
  const isHost = bill.hostId === uid;
  const payer = payerOf(bill);
  // Quick splits a friend paid for: say who paid, not who made the entry.
  const who =
    payer !== bill.hostId
      ? payer === uid
        ? "You paid"
        : `${bill.members[payer]?.name ?? "A friend"} paid`
      : isHost
        ? "You hosted"
        : `Hosted by ${bill.hostName}`;
  const people = bill.memberIds.length;
  return (
    <Link
      to="/bill/$code"
      params={{ code: bill.code }}
      className="-mx-2 flex items-center gap-3 rounded-[14px] px-2 py-3.5 transition-colors duration-200 hover:bg-secondary/60 active:bg-secondary"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{bill.restaurant}</p>
        <p className="mt-0.5 truncate text-sm text-muted-foreground">
          {dateFmt(bill.createdAt)} · {who} · {people} {people === 1 ? "person" : "people"}
          {bill.status === "locked" && " · Locked"}
          {bill.status === "closed" && Math.round(balance) !== 0 && " · Closed, still unpaid"}
        </p>
      </div>
      {Math.round(balance) === 0 ? (
        // Nothing owed either way: show what this bill cost you instead of "Settled".
        <span className="num text-[15px] text-muted-foreground">{inr(myShare(bill, uid))}</span>
      ) : (
        <Balance amount={balance} className="text-[15px]" />
      )}
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

export function BillList({ bills, uid }: { bills: Bill[]; uid: string }) {
  return (
    <div className="divide-y divide-border border-y border-border px-2">
      {bills.map((b) => (
        <BillRow key={b.code} bill={b} uid={uid} />
      ))}
    </div>
  );
}
