import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronUp,
  Clock,
  Crown,
  Lock,
  MessageCircle,
  QrCode,
  Radio,
  Receipt,
  RotateCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  UserMinus,
  UserPlus,
  UserRound,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  calculateTableBreakdown,
  fractionSymbol,
  getGuestName,
  guestTotals,
  inr,
  loadBill,
  participants,
  saveBill,
  setGuestName,
  type Bill,
} from "@/lib/splitclub";
import { usePartySync } from "@/hooks/use-party-sync";
import { fetchBillFromSupabase, togglePaidStatusInSupabase, deleteBillFromSupabase, saveBillToSupabase } from "@/lib/db";
import { fireConfetti } from "@/lib/confetti";
import { useAuth } from "@/context/AuthContext";
import { TopNav } from "@/components/top-nav";

export const Route = createFileRoute("/bill/$code")({
  validateSearch: (search: Record<string, unknown>) => ({
    host: search["host"] === 1 || search["host"] === "1" ? 1 : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Your share — SplitClub" },
      {
        name: "description",
        content: "Claim your dishes, see your GST share, and pay the host over UPI.",
      },
      { property: "og:title", content: "Your share — SplitClub" },
      {
        property: "og:description",
        content: "Tap the portions you ate and pay only your part of the bill.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BillView,
});

function BillView() {
  const navigate = useNavigate();
  const { code } = Route.useParams();
  const { host } = Route.useSearch();
  const [bill, setBill] = useState<Bill | null>(null);
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState("");
  const [nameDraft, setNameDraft] = useState("");
  const [copied, setCopied] = useState(false);
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    await deleteBillFromSupabase(code);
    setDeleting(false);
    toast.success(`Bill room ${code} deleted.`);
    navigate({ to: "/" });
  };

  const { profile: authProfile } = useAuth();

  useEffect(() => {
    const local = loadBill(code);
    setBill(local);
    const existingGuest = getGuestName(code);
    const nameToUse = existingGuest || authProfile?.displayName || "";
    if (nameToUse) {
      setMe(nameToUse);
      if (!existingGuest) setGuestName(code, nameToUse);
    }
    setReady(true);

    fetchBillFromSupabase(code).then((remoteBill) => {
      if (remoteBill) setBill(remoteBill);
    });
  }, [code]);

  const {
    presenceUsers,
    isDeleted,
    isClosed,
    toggleClaimItem,
    toggleLock: syncToggleLock,
    broadcastFullBill,
  } = usePartySync(code, bill, setBill, me, (msg) => toast.info(msg, { duration: 3000 }));

  const handleCloseRoom = async () => {
    if (!bill) return;
    const updated: Bill = { ...bill, status: "closed" };
    setBill(updated);
    saveBill(updated);
    await saveBillToSupabase(updated);
    broadcastFullBill(updated);
    toast.success("Split session closed. Bill retained in your finance history.");
  };

  // Confetti celebration when guest payment status is marked paid
  const prevPaidRef = useState<{ [key: string]: boolean }>({})[0];

  useEffect(() => {
    if (!me || !bill?.paidStatus) return;
    const isPaid = Boolean(bill.paidStatus[me]);
    if (isPaid && !prevPaidRef[me]) {
      fireConfetti();
      toast.success("Settled Up! Your payment has been marked as received.");
    }
    prevPaidRef[me] = isPaid;
  }, [bill?.paidStatus, me]);

  const commitName = () => {
    const value = nameDraft.trim();
    if (!value) return;
    setGuestName(code, value);
    setMe(value);
    toast.success(`Joined room ${code} as ${value}`);
  };

  const handleShareWhatsApp = () => {
    if (!bill) return;
    const breakdown = calculateTableBreakdown(bill);
    const roomUrl = typeof window !== "undefined" ? `${window.location.origin}/bill/${code}` : "";
    const lines = [
      `[Bill] *${bill.restaurant || "Restaurant Bill"}* — Total: ${inr(breakdown.roundedGrandTotal)}`,
      `━━━━━━━━━━━━━━━━━━`,
    ];

    breakdown.participants.forEach((p) => {
      const isHostName = bill.hostName && p.name.toLowerCase() === bill.hostName.toLowerCase();
      const statusText = p.isPaid ? "Paid" : "Pending";
      if (isHostName) {
        lines.push(`• Host (${p.name}): ${inr(p.total)}`);
      } else {
        lines.push(`• ${p.name}: ${inr(p.total)} (${statusText})`);
      }
    });

    lines.push(`━━━━━━━━━━━━━━━━━━`);
    if (bill.upi) {
      lines.push(`Pay Host via UPI: ${bill.upi}`);
    }
    lines.push(`View & Claim: ${roomUrl}`);

    const text = lines.join("\n");
    navigator.clipboard?.writeText(text);
    toast.success("Breakdown text copied to clipboard!");
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };

  const handleToggleLock = () => {
    if (!bill) return;
    syncToggleLock();
  };

  const handleToggleItemLock = async (itemId: string) => {
    if (!bill) return;
    const updatedItems = bill.items.map((item) =>
      item.id === itemId ? { ...item, lockedByHost: !item.lockedByHost } : item
    );
    const updatedBill: Bill = { ...bill, items: updatedItems };
    setBill(updatedBill);
    saveBill(updatedBill);
    await saveBillToSupabase(updatedBill);
    broadcastFullBill(updatedBill);
    const target = updatedItems.find((i) => i.id === itemId);
    toast.success(target?.lockedByHost ? "Item locked as Host Solo." : "Item unlocked for claims.");
  };

  const handleTogglePaid = async (guestName: string, currentPaid: boolean) => {
    if (!bill) return;
    const updated = await togglePaidStatusInSupabase(bill, guestName, !currentPaid);
    setBill(updated);
    broadcastFullBill(updated);
    toast.success(`${guestName} marked as ${!currentPaid ? "Paid" : "Unpaid"}`);
  };

  const copyCode = () => {
    navigator.clipboard?.writeText(code);
    setCopied(true);
    toast.success("Room code copied to clipboard!");
    setTimeout(() => setCopied(false), 2000);
  };

  const cleanCode = code.trim().toUpperCase();
  const [retrying, setRetrying] = useState(false);

  const retrySync = async () => {
    setRetrying(true);
    toast.info(`Retrying sync for room ${cleanCode}…`);
    const remoteBill = await fetchBillFromSupabase(cleanCode);
    setRetrying(false);
    if (remoteBill) {
      setBill(remoteBill);
      toast.success("Room synced successfully!");
    } else {
      toast.error("Could not find room in cloud. Ensure host has room open.");
    }
  };

  if (!ready) return <div className="min-h-screen bg-background" />;

  if (!bill) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-5 px-6 text-center max-w-md mx-auto">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl border border-neon/40 bg-neon/10 text-neon shadow-neon">
          <RotateCw className={`h-8 w-8 ${retrying ? "animate-spin text-neon" : "animate-pulse"}`} />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold">Connecting to Room <span className="font-mono text-neon tracking-widest">{cleanCode}</span></h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Waiting for real-time table sync. If the room was created on another phone, make sure the Host has their room open.
          </p>
        </div>

        <div className="flex flex-col w-full gap-3">
          <button
            onClick={retrySync}
            disabled={retrying}
            className="flex items-center justify-center gap-2 rounded-xl bg-neon py-3.5 font-semibold text-neon-foreground shadow-neon transition hover:brightness-110 disabled:opacity-60"
          >
            <RotateCw className={`h-4 w-4 ${retrying ? "animate-spin" : ""}`} /> {retrying ? "Syncing with Cloud…" : "Retry Syncing Room"}
          </button>
          <Link
            to="/"
            className="rounded-xl border border-border bg-card py-3 text-xs font-semibold transition hover:border-neon/50"
          >
            Back Home
          </Link>
        </div>
      </main>
    );
  }

  const isHost =
    host === 1 ||
    Boolean(bill.hostName && me && me.toLowerCase() === bill.hostName.toLowerCase());

  const breakdown = calculateTableBreakdown(bill);
  const totals = me ? guestTotals(bill, me) : { subtotal: 0, extraCharges: 0, total: 0, rawTotal: 0, isPaid: false };
  const tableLocked = !!bill.locked;
  const headCount = Math.max(participants(bill).length, 1);
  const upiLink = `upi://pay?pa=${encodeURIComponent(bill.upi)}&am=${totals.total.toFixed(2)}&cu=INR`;

  return (
    <main className="w-full max-w-md mx-auto min-h-screen bg-[#F8F9FA] px-4 pt-4 pb-28 overflow-x-hidden relative font-sans text-slate-900 antialiased selection:bg-lime-200 box-border">
      {/* Diffuse Ambient Background Glows */}
      <div className="pointer-events-none absolute -top-16 -left-16 h-80 w-80 rounded-full bg-[#D9F99D]/40 blur-[80px] z-0" />
      <div className="pointer-events-none absolute top-36 -right-20 h-80 w-80 rounded-full bg-[#E0E7FF]/50 blur-[90px] z-0" />

      <div className="relative z-10 space-y-4 max-w-full">
        {/* Top Back Button */}
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 transition"
          >
            ← Back to Dashboard
          </Link>
        </div>

        {/* Responsive Header Bar */}
        <header className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">{bill.restaurant}</h1>
            <div className="flex items-center gap-2">
              {isHost && (
                <div className="flex items-center gap-1.5">
                  {bill.status !== "closed" && (
                    <button
                      type="button"
                      onClick={handleCloseRoom}
                      className="flex items-center gap-1 rounded-full border border-slate-200 bg-white/80 px-2.5 py-1 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
                      title="Close Split Session (Keeps Finance History)"
                    >
                      <Lock className="h-3 w-3 text-slate-500" /> Close Room
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowDeleteModal(true)}
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 transition"
                    aria-label="Delete Room"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs px-2.5 py-1 rounded-full font-medium">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              Table Online
            </span>
            <span className="inline-flex items-center gap-1 bg-slate-100 border border-slate-200 text-slate-700 text-xs px-2.5 py-1 rounded-full font-medium">
              <ShieldCheck className="h-3.5 w-3.5 text-slate-700" /> {bill.hostName || "Adil Roshan"}
            </span>
          </div>

          <p className="text-xs text-slate-400 truncate max-w-full block pt-0.5">
            Room {code} • pays to {bill.upi}
          </p>
        </header>

        {/* Live Presence Bar */}
        <section className="bg-white/80 backdrop-blur-xl border border-white/90 rounded-2xl p-3.5 px-4 text-xs flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
            </span>
            <span className="font-bold text-slate-800">Active Participants</span>
          </div>
          <div className="flex items-center gap-2">
            <Users className="h-3.5 w-3.5 text-slate-500" />
            <span className="text-slate-600 font-semibold">
              {presenceUsers.length > 0
                ? presenceUsers.map((u) => u.name || "Guest").join(", ")
                : `${headCount} participant${headCount === 1 ? "" : "s"}`}
            </span>
          </div>
        </section>

        {/* Host Collection Dashboard Card */}
        {isHost && (
          <section className="bg-white/90 backdrop-blur-xl border border-white/90 rounded-3xl p-5 shadow-[0_12px_36px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Receipt className="h-4 w-4 text-lime-600" /> Host Collection Dashboard
                </h2>
                <p className="text-xs text-slate-400">
                  Track table collection &amp; tax shares
                </p>
              </div>

              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
              >
                <MessageCircle className="h-3.5 w-3.5 text-emerald-600" /> WhatsApp
              </button>
            </div>

            {/* 3-Column Financial Metrics Strip */}
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-2xl border border-slate-200/70 bg-slate-50/80 p-2.5">
                <span className="text-slate-400 block text-[10px] font-bold tracking-wider uppercase">TOTAL BILL</span>
                <span className="font-bold text-slate-900 text-xs sm:text-sm">{inr(breakdown.roundedGrandTotal)}</span>
              </div>
              <div className="rounded-2xl border border-slate-200/70 bg-slate-50/80 p-2.5">
                <span className="text-slate-400 block text-[10px] font-bold tracking-wider uppercase">YOUR SHARE</span>
                <span className="font-bold text-slate-900 text-xs sm:text-sm">{inr(breakdown.participants[0]?.total || 0)}</span>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-2.5">
                <span className="text-emerald-700 block text-[10px] font-bold tracking-wider uppercase">TO COLLECT</span>
                <span className="font-bold text-emerald-600 text-xs sm:text-sm">{inr(breakdown.totalToCollect)}</span>
              </div>
            </div>

            {/* Collection Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-slate-400">Collection Progress</span>
                <span className="text-slate-900 font-bold">
                  {breakdown.totalToCollect > 0
                    ? Math.round((breakdown.totalCollected / breakdown.totalToCollect) * 100)
                    : 100}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-gradient-to-r from-lime-300 to-lime-400 transition-all duration-300"
                  style={{
                    width: `${
                      breakdown.totalToCollect > 0
                        ? Math.min(100, Math.round((breakdown.totalCollected / breakdown.totalToCollect) * 100))
                        : 100
                    }%`,
                  }}
                />
              </div>
            </div>

            {/* Member Settlement Items List */}
            <div className="space-y-2 pt-1">
              <span className="text-[11px] font-bold tracking-wider uppercase text-slate-400 block">
                Friends Payment Status ({breakdown.participants.slice(1).length})
              </span>
              {breakdown.participants.slice(1).length === 0 ? (
                <p className="py-2 text-center text-xs text-slate-400">
                  No friends have claimed dishes yet. Share room code <span className="font-mono font-bold text-slate-700">{code}</span>!
                </p>
              ) : (
                breakdown.participants.slice(1).map((person) => (
                  <div
                    key={person.name}
                    className={`flex items-center justify-between gap-2 rounded-2xl border p-3 text-xs transition ${
                      person.isPaid
                        ? "border-emerald-200 bg-emerald-50/50"
                        : "border-slate-200/80 bg-white"
                    }`}
                  >
                    <div>
                      <span className="font-bold text-slate-900 text-xs">{person.name}</span>
                      <p className="text-[10px] text-slate-400 font-medium">
                        Food: {inr(person.subtotal)} + Tax Share: {inr(person.extraCharges)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{inr(person.total)}</span>
                      <button
                        type="button"
                        onClick={() => handleTogglePaid(person.name, person.isPaid)}
                        className={`flex items-center gap-1 bg-amber-50 border border-amber-200/80 text-amber-700 text-xs font-bold px-2.5 py-1 rounded-full transition ${
                          person.isPaid
                            ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                            : ""
                        }`}
                      >
                        {person.isPaid ? <Check className="h-3 w-3" /> : <Clock className="h-3.5 w-3.5" />}
                        {person.isPaid ? "Paid" : "Pending"}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* Table QR Live Card */}
        {host === 1 && (
          <section className="bg-white/80 border border-white/90 rounded-2xl p-4 shadow-sm flex items-center gap-4">
            <div className="w-24 h-24 p-2 bg-white rounded-xl shadow-sm border border-slate-100 flex items-center justify-center shrink-0">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=2&bgcolor=FFFFFF&color=0F172A&data=${encodeURIComponent(
                  typeof window !== "undefined"
                    ? window.location.origin + `/bill/${code}`
                    : `/bill/${code}`,
                )}`}
                alt={`QR code for room ${code}`}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-900">Table QR Live</p>
              <p className="text-xs text-slate-400">
                Let friends scan to claim items or join
              </p>
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex items-center gap-1 text-xs font-semibold text-lime-700 hover:text-lime-800 transition pt-0.5"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Share2 className="h-3.5 w-3.5" />}
                {copied ? "Copied!" : "Copy Room Code"}
              </button>
            </div>
          </section>
        )}

        {/* Lock Table Controls */}
        {host === 1 && (
          <button
            type="button"
            onClick={handleToggleLock}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl border py-3 text-xs font-bold transition ${
              tableLocked
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
            }`}
          >
            {tableLocked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            {tableLocked ? "Unlock table & reopen claims" : "Lock Table & Finalize Claims"}
          </button>
        )}

        {tableLocked && (
          <p className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
            <Lock className="h-4 w-4" /> Claims are locked by the host. Time to pay.
          </p>
        )}

        {/* Scanned Receipt Dish Cards Section */}
        <section className="space-y-3 pt-1">
          {bill.items.length === 0 && (
            <p className="bg-white/85 border border-white/90 rounded-2xl p-6 text-center text-xs font-bold text-slate-400 shadow-sm">
              The host hasn't added any dishes yet.
            </p>
          )}

          {bill.items.map((item) => {
            if (item.wholeTable) {
              return (
                <article
                  key={item.id}
                  className="bg-white/85 border border-white/90 rounded-2xl p-4 shadow-sm mb-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">{item.name}</h2>
                    <p className="text-xs text-slate-400">
                      Shared by whole table • {headCount} {headCount === 1 ? "person" : "people"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-extrabold text-slate-900">{inr(item.price / headCount)}</p>
                    <p className="text-[10px] text-slate-400">your share of {inr(item.price)}</p>
                  </div>
                </article>
              );
            }

            const claimants = item.claims.filter((c): c is string => Boolean(c));
            const claimCount = claimants.length;
            const isMine = me ? claimants.includes(me) : false;
            const costPerPerson = claimCount > 0 ? item.price / claimCount : item.price;
            const fractionText = fractionSymbol(claimCount);
            const isItemLocked = Boolean(item.lockedByHost);

            return (
              <article key={item.id} className="bg-white/85 border border-white/90 rounded-2xl p-4 shadow-sm mb-3 space-y-3 transition">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">{item.name}</h2>
                      {isItemLocked && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          <Lock className="h-3 w-3 text-slate-500" /> Locked / Solo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400">
                      {inr(item.price)} total
                      {claimCount > 0 ? (
                        <span> • {fractionText} split</span>
                      ) : (
                        " • unclaimed"
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => handleToggleItemLock(item.id)}
                        className={`p-1.5 rounded-full border transition ${
                          isItemLocked
                            ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                            : "border-slate-200 bg-white text-slate-500 hover:text-slate-800"
                        }`}
                        title={isItemLocked ? "Unlock item for guests" : "Lock item as Host Solo"}
                      >
                        {isItemLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                      </button>
                    )}

                    {isMine && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-lime-100 border border-lime-300 px-2.5 py-0.5 text-xs font-bold text-lime-900">
                        <Sparkles className="h-3 w-3" />
                        {inr(costPerPerson)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Claimed Avatars */}
                {claimCount > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {claimants.map((person) => {
                      const isPersonMe = person === me;
                      return (
                        <span
                          key={person}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition ${
                            isPersonMe
                              ? "border-lime-400 bg-lime-100 text-lime-900"
                              : "border-slate-200 bg-slate-100 text-slate-700"
                          }`}
                        >
                          <UserRound className="h-3 w-3 text-slate-400" />
                          <span>{person} ({fractionText})</span>
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Action Button */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">
                    {isItemLocked
                      ? "Host Private Item"
                      : claimCount === 0
                      ? "Unclaimed dish"
                      : `${claimCount} ${claimCount === 1 ? "person" : "people"} sharing`}
                  </span>

                  {isItemLocked && !isHost ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-full">
                      <Lock className="h-3 w-3" /> Host Private Item
                    </span>
                  ) : isMine ? (
                    <button
                      type="button"
                      disabled={tableLocked}
                      onClick={() => toggleClaimItem(item.id, me)}
                      className="bg-lime-300 text-slate-950 font-bold text-xs px-3 py-1.5 rounded-full shadow-[0_2px_8px_rgba(163,230,53,0.4)] active:scale-95 transition disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      <Check className="h-3.5 w-3.5" /> Claimed ({inr(costPerPerson)})
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={tableLocked || !me}
                      onClick={() => {
                        if (isItemLocked && !isHost) {
                          toast.error("Host Private Item: This item is locked by the host.");
                          return;
                        }
                        toggleClaimItem(item.id, me);
                      }}
                      className="border border-slate-200 bg-white/90 text-slate-700 text-xs font-semibold px-3 py-1.5 rounded-full shadow-sm hover:border-lime-400 active:scale-95 transition disabled:opacity-50"
                    >
                      + Join Split
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      </div>

      {/* Sticky Bottom Settlement Action Bar */}
      <div className="fixed inset-x-4 bottom-4 z-40 max-w-md mx-auto rounded-3xl bg-white/90 backdrop-blur-2xl border border-white/90 p-4 shadow-2xl flex items-center justify-between">
        <div className="space-y-0.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {isHost ? "Host Dashboard" : `${me || "Guest"}'s Share`}
          </p>
          <p className="text-lg font-black text-slate-900">
            Your Share: {inr(isHost ? (breakdown.participants[0]?.total || 0) : totals.total)}
          </p>
        </div>

        <div>
          {isHost ? (
            <button
              type="button"
              onClick={() => setBreakdownOpen(true)}
              className="bg-gradient-to-r from-lime-300 to-lime-400 text-slate-950 font-bold px-5 py-2.5 rounded-2xl shadow-[0_4px_16px_rgba(163,230,53,0.35)] active:scale-95 transition flex items-center gap-1.5 text-xs"
            >
              Finalize &amp; Settle
            </button>
          ) : totals.isPaid ? (
            <div className="flex items-center gap-1.5 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-bold text-emerald-700">
              <Check className="h-4 w-4" /> Paid to Host
            </div>
          ) : (
            <a
              href={upiLink}
              className={`bg-gradient-to-r from-lime-300 to-lime-400 text-slate-950 font-bold px-5 py-2.5 rounded-2xl shadow-[0_4px_16px_rgba(163,230,53,0.35)] active:scale-95 transition flex items-center gap-1.5 text-xs ${
                totals.total > 0 ? "" : "pointer-events-none opacity-50"
              }`}
            >
              <Wallet className="h-4 w-4" /> Pay via UPI
            </a>
          )}
        </div>
      </div>

      {/* Table Settlement Breakdown Modal */}
      {breakdownOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/30 backdrop-blur-sm p-0 sm:p-4">
          <div className="relative w-full max-w-md max-h-[85vh] overflow-y-auto space-y-4 rounded-t-[32px] sm:rounded-[32px] bg-white/95 backdrop-blur-2xl border border-white/90 p-6 shadow-2xl text-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Receipt className="h-4 w-4 text-lime-600" /> Table Settlement Breakdown
              </h2>
              <button
                type="button"
                onClick={() => setBreakdownOpen(false)}
                className="text-slate-400 hover:text-slate-600 rounded-full p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Proportional tax &amp; charges distribution rounded to whole rupees (₹).
            </p>

            <div className="space-y-3">
              {breakdown.participants.map((person) => {
                const isMe = person.name === me;
                const isPersonHost = person.name.toLowerCase() === breakdown.hostName.toLowerCase();
                const personUpi = `upi://pay?pa=${encodeURIComponent(bill.upi)}&am=${person.total.toFixed(2)}&cu=INR`;

                return (
                  <div
                    key={person.name}
                    className={`p-4 space-y-2 rounded-2xl border transition ${
                      isMe ? "border-lime-300 bg-lime-50/50" : "border-slate-200/80 bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-sm text-slate-900">
                        {person.name} {isMe ? "(You)" : isPersonHost ? "(Host)" : ""}
                      </p>
                      <div className="flex items-center gap-2">
                        {person.isPaid && (
                          <span className="flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            <Check className="h-3 w-3" /> Paid
                          </span>
                        )}
                        <span className="text-base font-bold text-slate-900">{inr(person.total)}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>
                        Items: {inr(person.subtotal)} + Tax: {inr(person.extraCharges)}
                      </span>
                      {isHost && !isPersonHost ? (
                        <button
                          type="button"
                          onClick={() => handleTogglePaid(person.name, person.isPaid)}
                          className="text-lime-700 font-bold hover:underline"
                        >
                          {person.isPaid ? "Mark Unpaid" : "Mark Paid"}
                        </button>
                      ) : (
                        person.total > 0 && !isMe && !person.isPaid && (
                          <a
                            href={personUpi}
                            className="text-lime-700 font-bold hover:underline"
                          >
                            Pay UPI {inr(person.total)}
                          </a>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {!me && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/30 backdrop-blur-sm p-0 sm:p-4">
          <div className="relative w-full max-w-sm space-y-4 rounded-t-[32px] sm:rounded-[32px] bg-white/95 backdrop-blur-2xl border border-white/90 p-6 text-slate-900 shadow-2xl">
            <h2 className="text-xl font-bold">Enter your name to join {bill.restaurant}</h2>
            <p className="text-xs text-slate-500">
              It shows on the portions you claim in real time.
            </p>
            <input
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && commitName()}
              placeholder="Your name"
              className="w-full rounded-2xl border border-slate-200/70 bg-slate-100/90 px-4 py-3 text-sm text-slate-900 font-bold outline-none focus:ring-2 focus:ring-lime-400"
            />
            <button
              type="button"
              onClick={commitName}
              className="w-full rounded-2xl bg-gradient-to-r from-lime-300 to-lime-400 text-slate-950 font-bold py-3.5 shadow-md active:scale-98 transition"
            >
              Join the table
            </button>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm space-y-4 rounded-3xl border border-rose-200 bg-white/95 p-6 text-center text-slate-900 shadow-2xl backdrop-blur-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <Trash2 className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold">Delete this bill?</h2>
              <p className="text-xs text-slate-500">
                This will permanently delete room <span className="font-mono font-bold text-slate-900">{code}</span>.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 rounded-2xl border border-slate-200 bg-slate-100 py-3 text-xs font-bold text-slate-700 hover:bg-slate-200 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 rounded-2xl bg-rose-500 py-3 text-xs font-bold text-white shadow-sm hover:bg-rose-600 disabled:opacity-60 transition"
              >
                {deleting ? "Deleting…" : "Delete Bill"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Session Closed Overlay Modal */}
      {(isClosed || isDeleted) && (!isHost || isDeleted) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-md">
          <div className="w-full max-w-sm space-y-4 rounded-3xl border border-white/90 bg-white/95 p-6 text-center shadow-2xl text-slate-900 backdrop-blur-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-lime-100 text-lime-800">
              <Lock className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-slate-900">The host has closed this split session</h2>
              <p className="text-xs text-slate-500">
                This table bill session has ended. You can view your settled breakdown or return home.
              </p>
            </div>
            <Link
              to="/"
              className="block w-full rounded-2xl bg-gradient-to-r from-lime-300 to-lime-400 text-slate-950 font-bold py-3.5 text-xs shadow-md transition text-center"
            >
              Return to Home
            </Link>
          </div>
        </div>
      )}
    </main>
  );
}
