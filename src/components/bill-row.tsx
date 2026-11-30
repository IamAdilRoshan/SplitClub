import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { myBalanceOn } from "@/lib/insights";
import type { Bill } from "@/lib/types";
import { Balance } from "./kit";

const dateFmt = (t: number) =>
  new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function BillRow({ bill, uid }: { bill: Bill; uid: string }) {
  const balance = myBalanceOn(bill, uid);
  const isHost = bill.hostId === uid;
  const people = bill.memberIds.length;
  return (
    <Link
      to="/bill/$code"
      params={{ code: bill.code }}
      className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-secondary/60"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{bill.restaurant}</p>
        <p className="mt-0.5 truncate text-sm text-muted-foreground">
          {dateFmt(bill.createdAt)} · {isHost ? "You hosted" : `Hosted by ${bill.hostName}`} ·{" "}
          {people} {people === 1 ? "person" : "people"}
          {bill.status !== "open" && ` · ${bill.status === "locked" ? "Locked" : "Closed"}`}
        </p>
      </div>
      <Balance amount={balance} className="text-[15px]" />
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

export function BillList({ bills, uid }: { bills: Bill[]; uid: string }) {
  return (
    <div className="card divide-y divide-border overflow-hidden">
      {bills.map((b) => (
        <BillRow key={b.code} bill={b} uid={uid} />
      ))}
    </div>
  );
}
