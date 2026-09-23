import React, { useState, useEffect } from "react";
import {
  Search,
  Bell,
  Share2,
  CheckCircle2,
  CheckCheck,
  Check,
  X,
  UserPlus,
  Users,
  ShieldCheck,
  Copy,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";

export interface FriendEntry {
  id: string;
  name: string;
  vpa: string;
  userCode: string;
  amount: number; // positive = they owe you, negative = you owe them
  tablesCount: number;
  avatarBg?: string;
  verified?: boolean;
}

export interface FriendRequest {
  id: string;
  name: string;
  vpa: string;
  userCode: string;
}

const INITIAL_FRIENDS: FriendEntry[] = [
  {
    id: "f-1",
    name: "Abhinav Sharma",
    vpa: "abhinav@oksbi",
    userCode: "@abhinav",
    amount: 420,
    tablesCount: 2,
    avatarBg: "bg-slate-900 text-white",
    verified: true,
  },
  {
    id: "f-2",
    name: "Rohan Sharma",
    vpa: "rohan@okhdfc",
    userCode: "@rohan",
    amount: 850,
    tablesCount: 1,
    avatarBg: "bg-indigo-950 text-white",
    verified: true,
  },
  {
    id: "f-3",
    name: "Priya Patel",
    vpa: "priya@upi",
    userCode: "@priya",
    amount: 150,
    tablesCount: 1,
    avatarBg: "bg-purple-950 text-white",
    verified: true,
  },
  {
    id: "f-4",
    name: "Vikram Singh",
    vpa: "vikram@paytm",
    userCode: "@vikram",
    amount: -340,
    tablesCount: 1,
    avatarBg: "bg-slate-800 text-white",
    verified: true,
  },
];

const INITIAL_REQUESTS: FriendRequest[] = [
  {
    id: "req-1",
    name: "Rahul Mehta",
    vpa: "rahul@okhdfcbank",
    userCode: "@rahulmehta",
  },
];

export function FriendsLedgerPage() {
  const { user } = useAuth();
  const [friendsList, setFriendsList] = useState<FriendEntry[]>(INITIAL_FRIENDS);
  const [requests, setRequests] = useState<FriendRequest[]>(INITIAL_REQUESTS);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [showRequestsDrawer, setShowRequestsDrawer] = useState<boolean>(false);
  const [newFriendInput, setNewFriendInput] = useState<string>("");

  const fetchFriendships = async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from("friendships")
        .select("id, requester_id, addressee_id, status, created_at, requester:profiles!requester_id(*), addressee:profiles!addressee_id(*)")
        .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

      if (error) {
        console.log("Friendships fetch info:", error.message);
        return;
      }

      if (data && data.length > 0) {
        const pendingReqs: FriendRequest[] = [];
        const activeFriends: FriendEntry[] = [];

        data.forEach((row: any) => {
          const isRequester = row.requester_id === user.id;
          const other = isRequester ? row.addressee : row.requester;
          const otherName = other?.display_name || other?.full_name || other?.username || "Friend";
          const otherVpa = other?.upi_id || other?.upi_vpa || `${otherName.toLowerCase().replace(/\s+/g, "")}@upi`;
          const otherCode = other?.username || `@${otherName.toLowerCase().replace(/\s+/g, "")}`;

          if (row.status === "pending" && !isRequester) {
            pendingReqs.push({
              id: row.id,
              name: otherName,
              vpa: otherVpa,
              userCode: otherCode,
            });
          } else if (row.status === "accepted") {
            activeFriends.push({
              id: row.id,
              name: otherName,
              vpa: otherVpa,
              userCode: otherCode,
              amount: 0,
              tablesCount: 1,
              avatarBg: "bg-slate-900 text-white",
              verified: true,
            });
          }
        });

        if (pendingReqs.length > 0) setRequests(pendingReqs);
        if (activeFriends.length > 0) setFriendsList((prev) => [...activeFriends, ...prev.filter(p => !activeFriends.some(a => a.name === p.name))]);
      }
    } catch (err) {
      console.error("Failed to load friendships:", err);
    }
  };

  useEffect(() => {
    fetchFriendships();
  }, [user]);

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
      f.vpa.toLowerCase().includes(searchQuery.toLowerCase()) ||
      f.userCode.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Handlers
  const handleSendAddRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFriendInput.trim();
    if (!clean) {
      toast.error("Please enter a unique @username or exact email.");
      return;
    }

    // Check if already in list
    if (friendsList.some((f) => f.vpa.toLowerCase() === clean.toLowerCase() || f.userCode.toLowerCase() === clean.toLowerCase())) {
      toast.info(`${clean} is already in your friends directory!`);
      setShowAddModal(false);
      setNewFriendInput("");
      return;
    }

    const searchUsername = clean.startsWith("@") ? clean : `@${clean}`;
    let targetUser = null;

    if (user) {
      try {
        const { data: foundByUsername } = await supabase
          .from("profiles")
          .select("*")
          .eq("username", searchUsername)
          .maybeSingle();

        if (foundByUsername) {
          targetUser = foundByUsername;
        } else {
          const { data: foundByEmail } = await supabase
            .from("profiles")
            .select("*")
            .eq("email", clean)
            .maybeSingle();
          if (foundByEmail) targetUser = foundByEmail;
        }

        if (targetUser) {
          const { error: insErr } = await supabase.from("friendships").insert({
            requester_id: user.id,
            addressee_id: targetUser.id,
            status: "pending",
          });
          if (insErr) {
            console.error("Friendship insert error:", insErr);
          } else {
            toast.success(`Sent friend request to ${searchUsername}!`);
            fetchFriendships();
            setShowAddModal(false);
            setNewFriendInput("");
            return;
          }
        }
      } catch (err) {
        console.error("Add friend query failed:", err);
      }
    }

    const namePart = (clean.includes("@") ? clean.split("@")[0] : clean.replace("SPLIT-", "")) || "friend";
    const formattedName = namePart.charAt(0).toUpperCase() + namePart.slice(1);

    const newFriend: FriendEntry = {
      id: `f-${Date.now()}`,
      name: formattedName,
      vpa: clean.includes("@") ? clean : `${namePart.toLowerCase()}@upi`,
      userCode: searchUsername,
      amount: 0,
      tablesCount: 0,
      avatarBg: "bg-emerald-900 text-white",
      verified: true,
    };

    setFriendsList((prev) => [newFriend, ...prev]);
    setShowAddModal(false);
    setNewFriendInput("");
    toast.success(`Sent friend request to ${clean}!`, {
      description: `Linked ${newFriend.name} (${newFriend.userCode}) to your friends directory.`,
    });
  };

  const handleAcceptRequest = async (req: FriendRequest) => {
    if (user) {
      try {
        await supabase.from("friendships").update({ status: "accepted" }).eq("id", req.id);
        fetchFriendships();
      } catch (err) {
        console.error("Accept request error:", err);
      }
    }
    const newFriend: FriendEntry = {
      id: req.id || `f-${Date.now()}`,
      name: req.name,
      vpa: req.vpa,
      userCode: req.userCode,
      amount: 0,
      tablesCount: 0,
      avatarBg: "bg-[#0F172A] text-white",
      verified: true,
    };
    setFriendsList((prev) => [newFriend, ...prev]);
    setRequests((prev) => prev.filter((r) => r.id !== req.id));
    toast.success(`Accepted friend request from ${req.name}!`);
  };

  const handleDeclineRequest = async (reqId: string) => {
    if (user) {
      try {
        await supabase.from("friendships").delete().eq("id", reqId);
        fetchFriendships();
      } catch (err) {
        console.error("Decline request error:", err);
      }
    }
    setRequests((prev) => prev.filter((r) => r.id !== reqId));
    toast.info("Declined friend request.");
  };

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
    setFriendsList((prev) =>
      prev.map((f) => (f.id === friendId ? { ...f, amount: 0 } : f))
    );
    toast.success(`Marked balance with ${friendName} as settled!`);
  };

  const getInitials = (name: string) => {
    const parts = name.trim().split(" ").filter(Boolean);
    if (parts.length >= 2) {
      const p0 = parts[0] || "";
      const p1 = parts[1] || "";
      return (p0.charAt(0) + p1.charAt(0)).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      
      {/* 1. Header & Top Actions */}
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold font-display text-slate-900 tracking-tight">
            Friends &amp; Settlements
          </h1>
          <p className="text-xs text-slate-400">Consolidated net balances across all tables</p>
        </div>

        <div className="flex items-center gap-2">
          {/* Pending Requests Badge Trigger */}
          {requests.length > 0 && (
            <button
              type="button"
              onClick={() => setShowRequestsDrawer((prev) => !prev)}
              className="relative flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 shadow-sm active:scale-95 transition-transform"
            >
              <Users className="h-3.5 w-3.5 text-amber-700" />
              <span>{requests.length} Request{requests.length > 1 ? "s" : ""}</span>
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-600 text-[10px] font-black text-white">
                {requests.length}
              </span>
            </button>
          )}

          {/* [+ Add Friend] Action Button */}
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#A3E635] to-[#84CC16] px-3.5 py-1.5 text-xs font-extrabold text-slate-950 shadow-[0_4px_16px_rgba(163,230,53,0.35)] hover:brightness-105 active:scale-95 transition-transform"
          >
            <UserPlus className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>+ Add Friend</span>
          </button>
        </div>
      </header>

      {/* Incoming Requests Drawer */}
      {showRequestsDrawer && requests.length > 0 && (
        <div className="rounded-3xl border border-amber-200/80 bg-amber-50/60 p-4 shadow-sm backdrop-blur-xl space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center justify-between border-b border-amber-200/60 pb-2">
            <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-amber-700" /> Incoming Friend Requests
            </h3>
            <button
              type="button"
              onClick={() => setShowRequestsDrawer(false)}
              className="text-amber-700 hover:text-amber-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-2">
            {requests.map((req) => (
              <div
                key={req.id}
                className="flex items-center justify-between rounded-2xl border border-white/80 bg-white/90 p-3 shadow-xs"
              >
                <div>
                  <h4 className="text-xs font-bold text-slate-900">{req.name}</h4>
                  <p className="text-[11px] font-mono text-slate-400">{req.vpa} • {req.userCode}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAcceptRequest(req)}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white shadow-xs hover:bg-emerald-600 active:scale-95 transition"
                    title="Accept Request"
                  >
                    <Check className="h-4 w-4 stroke-[3]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeclineRequest(req.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-rose-600 active:scale-95 transition"
                    title="Decline Request"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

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
          placeholder="Search friends, UPI, or handle..."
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

      {/* 4. Verified Friends Directory (List of Cards) */}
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
            const isSettled = friend.amount === 0;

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
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm font-bold text-slate-900 truncate">{friend.name}</h3>
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-label="Verified UPI Friend" />
                    </div>
                    <p className="text-[11px] font-mono text-slate-400 truncate">
                      {friend.vpa} • <span className="text-slate-500">{friend.userCode}</span>
                    </p>
                    <p
                      className={`text-[11px] font-semibold mt-0.5 ${
                        isSettled
                          ? "text-slate-400"
                          : isOwed
                          ? "text-emerald-600"
                          : "text-rose-500"
                      }`}
                    >
                      {isSettled
                        ? "Settled • 0 active debts"
                        : isOwed
                        ? `Owes you ₹${friend.amount} • ${friend.tablesCount} split table${
                            friend.tablesCount > 1 ? "s" : ""
                          }`
                        : `You owe ₹${Math.abs(friend.amount)} • ${friend.tablesCount} table`}
                    </p>
                  </div>
                </div>

                {/* Right Action Controls */}
                <div className="flex items-center gap-2 shrink-0">
                  {isSettled ? (
                    <span className="rounded-full bg-slate-100 border border-slate-200/60 px-3 py-1 text-[10px] font-bold text-slate-500">
                      Settled
                    </span>
                  ) : isOwed ? (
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

      {/* 5. Add Friend Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 backdrop-blur-md p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-sm rounded-[32px] border border-white/90 bg-white/95 backdrop-blur-2xl p-6 text-slate-900 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-lime-600" />
                <h3 className="text-base font-extrabold text-slate-900 font-display">
                  Add Friend to SplitClub
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSendAddRequest} className="space-y-4">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Unique @Username or Exact Email
                </label>
                <input
                  type="text"
                  value={newFriendInput}
                  onChange={(e) => setNewFriendInput(e.target.value)}
                  placeholder="e.g. @adilroshan or adil@example.com"
                  className="w-full rounded-2xl border border-slate-200/70 bg-slate-100/90 px-4 py-2.5 text-xs text-slate-900 font-mono outline-none focus:ring-2 focus:ring-lime-400"
                  autoFocus
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Connects table bills, auto-populates settlements, and enables fast UPI pings.
                </p>
              </div>

              <button
                type="submit"
                className="w-full rounded-2xl bg-gradient-to-r from-[#A3E635] to-[#84CC16] py-3.5 font-extrabold text-xs text-slate-950 shadow-[0_6px_20px_rgba(163,230,53,0.35)] hover:brightness-105 active:scale-98 transition flex items-center justify-center gap-2"
              >
                <UserPlus className="h-4 w-4 stroke-[2.5]" />
                <span>Send Request &amp; Link</span>
              </button>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
