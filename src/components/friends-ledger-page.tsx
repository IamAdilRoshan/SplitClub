import React, { useState } from "react";
import {
  Search,
  Bell,
  Share2,
  CheckCircle2,
  CheckCheck,
  ShieldCheck,
  ArrowRight,
  User,
  Zap,
  X,
} from "lucide-react";
import { toast } from "sonner";

export interface FriendEntry {
  id: string;
  name: string;
  vpa: string;
  amount: number; // positive = they owe you, negative = you owe them
  tablesCount: number;
  avatarBg?: string;
}

const INITIAL_FRIENDS: FriendEntry[] = [
  {
    id: "f-1",
    name: "Abhinav Sharma",
    vpa: "abhinav@oksbi",
    amount: 420,
    tablesCount: 2,
    avatarBg: "bg-slate-900 text-white",
  },
  {
    id: "f-2",
    name: "Rohan Sharma",
    vpa: "rohan@okhdfc",
    amount: 850,
    tablesCount: 1,
    avatarBg: "bg-indigo-950 text-white",
  },
  {
    id: "f-3",
    name: "Priya Patel",
    vpa: "priya@upi",
    amount: 150,
    tablesCount: 1,
    avatarBg: "bg-purple-950 text-white",
  },
  {
    id: "f-4",
    name: "Vikram Singh",
    vpa: "vikram@paytm",
    amount: -340,
    tablesCount: 1,
    avatarBg: "bg-slate-800 text-white",
  },
];

export function FriendsLedgerPage() {
  const [friendsList, setFriendsList] = useState<FriendEntry[]>(INITIAL_FRIENDS);
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Calculate totals
  const totalOwedToMe = friendsList
    .filter((f) => f.amount > 0)
    .reduce((sum, f) => sum + f.amount, 0);

  const totalIOwe = Math.abs(
    friendsList.filter((f) => f.amount < 0).reduce((sum, f) => sum + f.amount, 0)
  );

  // Filtered friends
  const filteredFriends = friendsList.filter(
    (f) =>
      f.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      f.vpa.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Handlers
  const handleNudgePing = (friend: FriendEntry) => {
    toast.success(`Sent Nudge Ping to ${friend.name}!`, {
      description: `Notification dispatched for ₹${friend.amount} balance.`,
    });
  };

  const handleWhatsAppCard = (friend: FriendEntry) => {
    const text = `Hey ${friend.name}! Your split share on SplitClub comes to ₹${friend.amount}. Settle via UPI to ${friend.vpa} when free!`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(waUrl, "_blank");
    toast.success(`Prepared WhatsApp breakdown card for ${friend.name}`);
  };

  const handlePayUPI = (friend: FriendEntry) => {
    const payAmount = Math.abs(friend.amount);
    const upiUri = `upi://pay?pa=${encodeURIComponent(friend.vpa)}&pn=${encodeURIComponent(
      friend.name
    )}&am=${payAmount}&cu=INR&tn=${encodeURIComponent("SplitClub Settlement")}`;

    if (typeof window !== "undefined") {
      window.location.href = upiUri;
    }
    toast.info(`Opening UPI app to pay ₹${payAmount} to ${friend.name} (${friend.vpa})`);
  };

  const handleMarkSettled = (friendId: string, friendName: string) => {
    setFriendsList((prev) => prev.filter((f) => f.id !== friendId));
    toast.success(`Marked balance with ${friendName} as settled!`);
  };

  const getInitials = (name: string) => {
    const parts = name.trim().split(" ");
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      
      {/* 1. Header */}
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold font-display text-slate-900 tracking-tight">
            Friends &amp; Settlements
          </h1>
          <p className="text-xs text-slate-400">Consolidated net balances across all tables</p>
        </div>
      </header>

      {/* 2. 2-Column Summary Cards */}
      <div className="grid grid-cols-2 gap-3.5">
        {/* Card A: To Collect */}
        <div className="rounded-3xl border border-emerald-100/90 bg-white/85 p-4 shadow-[0_8px_24px_rgba(16,185,129,0.06)] backdrop-blur-xl space-y-1">
          <span className="text-[11px] font-bold text-emerald-700/80 uppercase tracking-wider block">
            You are owed
          </span>
          <div className="text-2xl font-black text-emerald-600 font-mono tracking-tight">
            +₹{totalOwedToMe.toLocaleString()}
          </div>
        </div>

        {/* Card B: To Pay */}
        <div className="rounded-3xl border border-rose-100/90 bg-white/85 p-4 shadow-[0_8px_24px_rgba(244,63,94,0.06)] backdrop-blur-xl space-y-1">
          <span className="text-[11px] font-bold text-rose-700/80 uppercase tracking-wider block">
            You owe
          </span>
          <div className="text-2xl font-black text-rose-500 font-mono tracking-tight">
            -₹{totalIOwe.toLocaleString()}
          </div>
        </div>
      </div>

      {/* 3. Search & Filter Bar */}
      <div className="relative">
        <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search friends or UPI VPAs..."
          className="w-full rounded-2xl border border-white/90 bg-white/85 backdrop-blur-xl pl-10 pr-9 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 shadow-sm outline-none focus:ring-2 focus:ring-lime-400"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* 4. Consolidated Friends Directory (List of Cards) */}
      <div className="space-y-3">
        {filteredFriends.length === 0 ? (
          <div className="rounded-3xl border border-white/90 bg-white/85 p-8 text-center space-y-2 backdrop-blur-xl shadow-sm">
            <CheckCheck className="h-8 w-8 text-emerald-500 mx-auto" />
            <h3 className="text-sm font-bold text-slate-900">All Cleared Up!</h3>
            <p className="text-xs text-slate-400">
              {searchQuery
                ? `No friends matching "${searchQuery}".`
                : "No pending debts across any of your rooms."}
            </p>
          </div>
        ) : (
          filteredFriends.map((friend) => {
            const isOwed = friend.amount > 0;

            return (
              <div
                key={friend.id}
                className="rounded-3xl border border-white/90 bg-white/85 p-4 shadow-[0_8px_24px_rgba(0,0,0,0.02)] backdrop-blur-xl flex items-center justify-between gap-3 transition hover:shadow-md"
              >
                {/* Left: Avatar & Info */}
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl font-bold text-xs shadow-xs ${
                      friend.avatarBg || "bg-slate-900 text-white"
                    }`}
                  >
                    {getInitials(friend.name)}
                  </div>

                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 truncate">{friend.name}</h3>
                    <p className="text-[11px] font-mono text-slate-400 truncate">{friend.vpa}</p>
                    <p
                      className={`text-[11px] font-semibold mt-0.5 ${
                        isOwed ? "text-emerald-600" : "text-rose-500"
                      }`}
                    >
                      {isOwed
                        ? `Owes you ₹${friend.amount} • ${friend.tablesCount} split table${
                            friend.tablesCount > 1 ? "s" : ""
                          }`
                        : `You owe ₹${Math.abs(friend.amount)} • ${friend.tablesCount} table`}
                    </p>
                  </div>
                </div>

                {/* Right Action Controls */}
                <div className="flex items-center gap-2 shrink-0">
                  {isOwed ? (
                    <>
                      {/* Nudge Ping Button */}
                      <button
                        type="button"
                        onClick={() => handleNudgePing(friend)}
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/80 bg-white/90 text-slate-600 shadow-sm hover:bg-slate-50 active:scale-95 transition-transform"
                        title="Nudge Ping Reminder"
                        aria-label="Nudge Ping"
                      >
                        <Bell className="h-4 w-4 text-slate-600" />
                      </button>

                      {/* WhatsApp Card Button */}
                      <button
                        type="button"
                        onClick={() => handleWhatsAppCard(friend)}
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/80 bg-white/90 text-slate-600 shadow-sm hover:bg-slate-50 active:scale-95 transition-transform"
                        title="Share WhatsApp Breakdown"
                        aria-label="Share WhatsApp"
                      >
                        <Share2 className="h-4 w-4 text-slate-600" />
                      </button>
                    </>
                  ) : (
                    <>
                      {/* Pay via UPI CTA Button */}
                      <button
                        type="button"
                        onClick={() => handlePayUPI(friend)}
                        className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#A3E635] to-[#84CC16] px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-sm hover:brightness-105 active:scale-95 transition-transform"
                      >
                        <Zap className="h-3.5 w-3.5 fill-slate-950 stroke-none" />
                        <span>Pay UPI</span>
                      </button>

                      {/* Mark Paid / Nod Button */}
                      <button
                        type="button"
                        onClick={() => handleMarkSettled(friend.id, friend.name)}
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/80 bg-white/90 text-slate-500 shadow-sm hover:bg-slate-50 hover:text-emerald-600 active:scale-95 transition-transform"
                        title="Mark Paid / Nod Clearance"
                        aria-label="Mark Paid"
                      >
                        <CheckCircle2 className="h-4 w-4 text-slate-500 hover:text-emerald-600" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

    </div>
  );
}
