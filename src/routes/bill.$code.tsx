import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronUp,
  Lock,
  MessageCircle,
  QrCode,
  Radio,
  Receipt,
  RotateCw,
  Share2,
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
      toast.success("Settled Up! 🎉 Your payment has been marked as received.");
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
      `🧾 *${bill.restaurant || "Restaurant Bill"}* — Total: ${inr(breakdown.roundedGrandTotal)}`,
      `━━━━━━━━━━━━━━━━━━`,
    ];

    breakdown.participants.forEach((p) => {
      const isHostName = bill.hostName && p.name.toLowerCase() === bill.hostName.toLowerCase();
      const statusText = p.isPaid ? "Paid ✓" : "Pending ⏳";
      if (isHostName) {
        lines.push(`• Host (${p.name}): ${inr(p.total)}`);
      } else {
        lines.push(`• ${p.name}: ${inr(p.total)} (${statusText})`);
      }
    });

    lines.push(`━━━━━━━━━━━━━━━━━━`);
    if (bill.upi) {
      lines.push(`💳 Pay Host via UPI: ${bill.upi}`);
    }
    lines.push(`🔗 View & Claim: ${roomUrl}`);

    const text = lines.join("\n");
    navigator.clipboard?.writeText(text);
    toast.success("Breakdown text copied to clipboard!");
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };

  const handleToggleLock = () => {
    if (!bill) return;
    syncToggleLock();
  };

  const handleTogglePaid = async (guestName: string, currentPaid: boolean) => {
    if (!bill) return;
    const updated = await togglePaidStatusInSupabase(bill, guestName, !currentPaid);
    setBill(updated);
    broadcastFullBill(updated);
    toast.success(`${guestName} marked as ${!currentPaid ? "Paid ✓" : "Unpaid"}`);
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
    <main className="mx-auto w-full max-w-xl px-5 py-6 pb-40">
      <TopNav />
      <div className="mt-3">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-neon transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
        </Link>
      </div>

      <header className="mt-4 space-y-1">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">{bill.restaurant}</h1>
          <div className="flex items-center gap-2">
            {isHost && (
              <div className="flex items-center gap-1.5">
                {bill.status !== "closed" && (
                  <button
                    type="button"
                    onClick={handleCloseRoom}
                    className="flex items-center gap-1.5 rounded-lg border border-neon/40 bg-neon/10 px-2.5 py-1 text-xs font-semibold text-neon hover:bg-neon/20 transition"
                    title="Close Split Session (Keeps Finance History)"
                  >
                    <Lock className="h-3.5 w-3.5" /> Close Room
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(true)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-danger/40 bg-danger/10 text-danger hover:bg-danger/20 transition"
                  title="Delete from History"
                  aria-label="Delete from History"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-neon/40 bg-neon/10 px-3 py-1 text-xs font-semibold text-neon">
              <Radio className="h-3 w-3 animate-pulse" /> {bill.status === "closed" ? "Closed Room" : "Realtime Party"}
            </span>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          Room <span className="font-mono tracking-[0.3em] text-neon">{code}</span> · pays to{" "}
          {bill.upi}
        </p>
      </header>

      {/* Live Presence Bar */}
      <section className="glass-card mt-4 flex items-center justify-between p-3.5 px-4 text-xs">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-neon opacity-75"></span>
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-neon"></span>
          </span>
          <span className="font-semibold text-foreground">Table Online</span>
        </div>
        <div className="flex items-center gap-2">
          <Users className="h-3.5 w-3.5 text-neon" />
          <span className="text-muted-foreground">
            {presenceUsers.length > 0 ? (
              <span className="font-medium text-foreground">
                {presenceUsers.map((u) => u.name || "Guest").join(", ")}
              </span>
            ) : (
              <span>
                {headCount} participant{headCount === 1 ? "" : "s"}
              </span>
            )}
          </span>
        </div>
      </section>

      {/* Host Collection Dashboard (Prominent view for Host) */}
      {isHost && (
        <section className="glass-card mt-4 space-y-4 p-5 border-neon/30 bg-neon/5">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-foreground">
                <Receipt className="h-5 w-5 text-neon" /> Host Collection Dashboard
              </h2>
              <p className="text-xs text-muted-foreground">
                Track payments from friends &amp; table collection status
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="flex items-center gap-1.5 rounded-xl border border-neon/40 bg-neon/10 px-3 py-1.5 text-xs font-semibold text-neon hover:bg-neon/20 transition shadow-sm"
              >
                <MessageCircle className="h-3.5 w-3.5 text-neon" /> Share Breakdown
              </button>

              <span className="rounded-full bg-neon/15 px-3 py-1 text-xs font-semibold text-neon shadow-neon">
                {breakdown.totalToCollect > 0 && breakdown.totalCollected >= breakdown.totalToCollect
                  ? "All Collected ✓"
                  : `${inr(breakdown.totalCollected)} / ${inr(breakdown.totalToCollect)}`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl border border-border bg-background/60 p-2.5">
              <span className="text-muted-foreground block text-[10px]">TOTAL BILL</span>
              <span className="font-bold text-sm text-foreground">{inr(breakdown.roundedGrandTotal)}</span>
            </div>
            <div className="rounded-xl border border-neon/40 bg-neon/10 p-2.5">
              <span className="text-muted-foreground block text-[10px]">YOUR SHARE</span>
              <span className="font-bold text-sm text-neon">{inr(breakdown.participants[0]?.total || 0)}</span>
            </div>
            <div className="rounded-xl border border-border bg-background/60 p-2.5">
              <span className="text-muted-foreground block text-[10px]">TO COLLECT</span>
              <span className="font-bold text-sm text-foreground">{inr(breakdown.totalToCollect)}</span>
            </div>
          </div>

          {/* Collection Progress Bar */}
          {breakdown.totalToCollect > 0 && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium">
                <span className="text-muted-foreground">Friends Collection Progress</span>
                <span className="text-neon font-semibold">
                  {Math.round((breakdown.totalCollected / breakdown.totalToCollect) * 100)}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-border">
                <div
                  className="h-full bg-neon transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.round((breakdown.totalCollected / breakdown.totalToCollect) * 100))}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Friends List with Interactive Toggle */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Friends Payment Status ({breakdown.participants.slice(1).length})
            </h3>
            {breakdown.participants.slice(1).length === 0 ? (
              <p className="py-2 text-center text-xs text-muted-foreground">
                No friends have joined or claimed dishes yet. Share room code <span className="font-mono text-neon">{code}</span>!
              </p>
            ) : (
              breakdown.participants.slice(1).map((person) => (
                <div
                  key={person.name}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-xs transition ${
                    person.isPaid
                      ? "border-emerald-500/40 bg-emerald-500/10"
                      : "border-border bg-card hover:border-border/80"
                  }`}
                >
                  <div>
                    <span className="font-semibold text-foreground text-sm">{person.name}</span>
                    <p className="text-[11px] text-muted-foreground">
                      Food: {inr(person.subtotal)} + Tax/Charges: {inr(person.extraCharges)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-base text-neon">{inr(person.total)}</span>
                    <button
                      type="button"
                      onClick={() => handleTogglePaid(person.name, person.isPaid)}
                      className={`flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold text-xs transition shadow-sm ${
                        person.isPaid
                          ? "bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 hover:brightness-110"
                          : "bg-amber-500/10 border border-amber-500/40 text-amber-400 hover:bg-amber-500/20"
                      }`}
                    >
                      {person.isPaid ? <Check className="h-3.5 w-3.5" /> : null}
                      {person.isPaid ? "Received / Paid ✓" : "Pending ⏳"}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {host === 1 && (
        <section className="glass-card mt-4 flex items-center gap-4 p-5">
          <img
            src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&bgcolor=12161F&color=00F5D4&data=${encodeURIComponent(
              typeof window !== "undefined"
                ? window.location.origin + `/bill/${code}`
                : `/bill/${code}`,
            )}`}
            alt={`QR code for room ${code}`}
            className="h-28 w-28 rounded-xl border border-border"
          />
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <QrCode className="h-4 w-4 text-neon" /> Table QR live
            </p>
            <p className="text-xs text-muted-foreground">
              Let guests scan this or share the room code.
            </p>
            <button
              onClick={copyCode}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-xs transition hover:border-neon/50"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-neon" />
              ) : (
                <Share2 className="h-3.5 w-3.5 text-neon" />
              )}
              {copied ? "Copied!" : "Copy room code"}
            </button>
          </div>
        </section>
      )}

      {host === 1 && (
        <button
          onClick={handleToggleLock}
          className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl border py-3 text-sm font-semibold transition ${
            tableLocked
              ? "border-danger/60 bg-danger/10 text-danger"
              : "border-border text-foreground hover:border-neon/50"
          }`}
        >
          {tableLocked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
          {tableLocked ? "Unlock table & reopen claims" : "Lock Table & Finalize Claims"}
        </button>
      )}

      {tableLocked && (
        <p className="mt-4 flex items-center gap-2 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          <Lock className="h-4 w-4" /> Claims are locked by the host. Time to pay.
        </p>
      )}

      <section className="mt-6 space-y-4">
        {bill.items.length === 0 && (
          <p className="glass-card p-6 text-center text-sm text-muted-foreground">
            The host hasn't added any dishes yet.
          </p>
        )}

        {bill.items.map((item) => {
          const mine = item.claims.filter((c) => c === me).length;
          if (item.wholeTable) {
            return (
              <article
                key={item.id}
                className="glass-card flex items-center justify-between gap-3 p-5"
              >
                <div>
                  <h2 className="text-lg font-semibold">{item.name}</h2>
                  <p className="text-xs text-muted-foreground">
                    Shared by whole table · {headCount} {headCount === 1 ? "person" : "people"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-neon">{inr(item.price / headCount)}</p>
                  <p className="text-xs text-muted-foreground">your share of {inr(item.price)}</p>
                </div>
              </article>
            );
          }

          const claimants = item.claims.filter((c): c is string => Boolean(c));
          const claimCount = claimants.length;
          const isMine = me ? claimants.includes(me) : false;
          const costPerPerson = claimCount > 0 ? item.price / claimCount : item.price;
          const fractionText = fractionSymbol(claimCount);

          return (
            <article key={item.id} className="glass-card space-y-3.5 p-5 transition-all">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-foreground">{item.name}</h2>
                  <p className="text-xs text-muted-foreground font-medium">
                    {inr(item.price)} total
                    {claimCount > 0 ? (
                      <span className="text-neon font-semibold">
                        {" "}• {inr(costPerPerson)}/person ({fractionText} split)
                      </span>
                    ) : (
                      " • unclaimed"
                    )}
                  </p>
                </div>

                {isMine && (
                  <span className="flex items-center gap-1 rounded-full bg-neon/15 border border-neon/40 px-3 py-1 text-xs font-semibold text-neon shadow-neon">
                    <Sparkles className="h-3 w-3" />
                    Your Share: {inr(costPerPerson)} ({fractionText})
                  </span>
                )}
              </div>

              {/* Claimants Badge Chips Row */}
              {claimCount > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mr-1">
                    Claimed by:
                  </span>
                  {claimants.map((person) => {
                    const isPersonMe = person === me;
                    const personDietary = isPersonMe && authProfile?.dietaryTag ? authProfile.dietaryTag : null;
                    const personAvatar = isPersonMe && authProfile?.avatarUrl ? authProfile.avatarUrl : null;

                    return (
                      <span
                        key={person}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition ${
                          isPersonMe
                            ? "border-neon/60 bg-neon/20 text-neon shadow-neon"
                            : "border-border bg-card/80 text-foreground"
                        }`}
                      >
                        {personAvatar ? (
                          personAvatar.length <= 4 ? (
                            <span className="text-xs">{personAvatar}</span>
                          ) : (
                            <img src={personAvatar} alt={person} className="h-3.5 w-3.5 rounded-full object-cover" />
                          )
                        ) : isPersonMe ? (
                          <Check className="h-3 w-3 text-neon" />
                        ) : (
                          <UserRound className="h-3 w-3 text-muted-foreground" />
                        )}
                        <span>{person}</span>
                        {personDietary && (
                          <span className="text-[10px] text-neon font-bold">
                            {personDietary.split(" ")[1] || personDietary}
                          </span>
                        )}
                        <span className="text-[11px] opacity-70">({fractionText})</span>
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Action Button: Join Split vs Leave Split */}
              <div className="pt-2 border-t border-border/60 flex items-center justify-between">
                <span className="text-xs text-muted-foreground">
                  {claimCount === 0
                    ? "Nobody has claimed this dish yet"
                    : `${claimCount} ${claimCount === 1 ? "person" : "people"} sharing this dish`}
                </span>

                {isMine ? (
                  <button
                    type="button"
                    disabled={tableLocked}
                    onClick={() => toggleClaimItem(item.id, me)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-danger/40 bg-danger/10 px-4 py-2 text-xs font-semibold text-danger hover:bg-danger/20 disabled:opacity-50 transition"
                  >
                    <UserMinus className="h-3.5 w-3.5" /> Leave Split ({fractionText})
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={tableLocked || !me}
                    onClick={() => toggleClaimItem(item.id, me)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-neon/40 bg-neon/15 px-4 py-2 text-xs font-semibold text-neon shadow-neon hover:bg-neon/25 disabled:opacity-50 transition"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> + Join Split
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </section>

      {/* Fixed Bottom Bar: Differentiated for Host vs Guest */}
      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background/95 px-5 py-4 backdrop-blur z-30">
        <div className="mx-auto max-w-xl space-y-2">
          <button
            onClick={() => setBreakdownOpen(true)}
            className="flex w-full items-center justify-between text-xs text-muted-foreground hover:text-neon transition"
          >
            <span className="flex items-center gap-1.5 font-medium">
              <Receipt className="h-3.5 w-3.5 text-neon" /> View All ({breakdown.participants.length})
              Table Settlement Breakdown
            </span>
            <ChevronUp className="h-4 w-4 text-neon" />
          </button>

          <div className="flex items-center gap-4">
            <div className="flex-1 text-sm">
              <p className="text-muted-foreground text-xs">
                {isHost ? (
                  <span>
                    Host Dashboard · Collected {inr(breakdown.totalCollected)} / {inr(breakdown.totalToCollect)}
                  </span>
                ) : (
                  <span>
                    {me || "Guest"} · Items: {inr(totals.subtotal)} + Tax/Extra: {inr(totals.extraCharges)}
                  </span>
                )}
              </p>
              <p className="text-2xl font-bold text-neon">
                {isHost ? inr(breakdown.participants[0]?.total || 0) : inr(totals.total)}
                {isHost && <span className="text-xs font-normal text-muted-foreground ml-1.5">(Your Share)</span>}
              </p>
            </div>

            {isHost ? (
              <button
                onClick={() => setBreakdownOpen(true)}
                className="flex items-center gap-2 rounded-xl bg-neon py-3.5 px-5 font-semibold text-neon-foreground shadow-neon transition hover:brightness-110"
              >
                <Receipt className="h-5 w-5" /> Host Dashboard
              </button>
            ) : totals.isPaid ? (
              <div className="flex items-center gap-2 rounded-xl border border-neon/40 bg-neon/15 px-5 py-3.5 font-semibold text-neon shadow-neon">
                <Check className="h-5 w-5 text-neon" /> Paid to Host
              </div>
            ) : (
              <a
                href={upiLink}
                className={`flex items-center gap-2 rounded-xl px-5 py-3.5 font-semibold transition ${
                  totals.total > 0
                    ? "bg-neon text-neon-foreground shadow-neon hover:brightness-110"
                    : "pointer-events-none bg-muted text-muted-foreground"
                }`}
              >
                <Wallet className="h-5 w-5" /> Pay via UPI
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Table Settlement Breakdown Modal */}
      {breakdownOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 backdrop-blur-sm sm:items-center sm:p-5">
          <div className="glass-card relative w-full max-w-md max-h-[85vh] overflow-y-auto space-y-4 rounded-b-none p-6 sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="flex items-center gap-2 text-xl font-bold">
                <Receipt className="h-5 w-5 text-neon" /> Table Settlement Breakdown
              </h2>
              <button
                onClick={() => setBreakdownOpen(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-muted-foreground">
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
                    className={`glass-card p-4 space-y-2 border transition ${
                      isMe ? "border-neon/50 bg-neon/5" : "border-border"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-foreground">
                        {person.name} {isMe ? "(You)" : isPersonHost ? "(Host)" : ""}
                      </p>
                      <div className="flex items-center gap-2">
                        {person.isPaid && (
                          <span className="flex items-center gap-1 rounded-full bg-neon/15 px-2.5 py-0.5 text-[10px] font-semibold text-neon">
                            <Check className="h-3 w-3" /> Paid
                          </span>
                        )}
                        <span className="text-base font-bold text-neon">{inr(person.total)}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        Items: {inr(person.subtotal)} + Tax/Extra: {inr(person.extraCharges)}
                      </span>
                      {isHost && !isPersonHost ? (
                        <button
                          onClick={() => handleTogglePaid(person.name, person.isPaid)}
                          className="text-neon underline underline-offset-2 hover:brightness-110 font-medium"
                        >
                          {person.isPaid ? "Mark Unpaid" : "Mark Paid"}
                        </button>
                      ) : (
                        person.total > 0 && !isMe && !person.isPaid && (
                          <a
                            href={personUpi}
                            className="text-neon underline underline-offset-2 hover:brightness-110 font-medium"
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
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/85 backdrop-blur sm:items-center sm:p-5">
          <div className="glass-card w-full max-w-sm space-y-4 rounded-b-none p-6 sm:rounded-b-2xl">
            <div className="mx-auto h-1 w-10 rounded-full bg-border sm:hidden" />
            <h2 className="text-xl font-semibold">Enter your name to join {bill.restaurant}</h2>
            <p className="text-sm text-muted-foreground">
              It shows on the portions you claim in real time, and we'll remember you on this
              device.
            </p>
            <input
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && commitName()}
              placeholder="Your name"
              className="input-base"
            />
            <button
              onClick={commitName}
              className="w-full rounded-xl bg-neon py-3 font-semibold text-neon-foreground shadow-neon transition hover:brightness-110"
            >
              Join the table
            </button>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
          <div className="glass-card max-w-sm space-y-4 rounded-2xl border border-danger/40 p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger/10 text-danger border border-danger/30">
              <Trash2 className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold">Delete this bill?</h2>
              <p className="text-xs text-muted-foreground">
                This will permanently delete room <span className="font-mono text-neon">{code}</span> and remove all item claims for everyone. This cannot be undone.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 rounded-xl border border-border py-2.5 text-xs font-semibold hover:bg-muted transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 rounded-xl bg-danger py-2.5 text-xs font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-60 transition"
              >
                {deleting ? "Deleting…" : "Delete Bill"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Realtime Deletion / Session Closed Overlay Modal */}
      {(isClosed || isDeleted) && (!isHost || isDeleted) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-4 backdrop-blur-md">
          <div className="glass-card max-w-sm space-y-4 rounded-2xl border border-neon/40 p-6 text-center shadow-2xl animate-in fade-in zoom-in-95">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-neon/10 text-neon border border-neon/30">
              <Lock className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-foreground">The host has closed this split session</h2>
              <p className="text-xs text-muted-foreground">
                This table bill session has ended. You can view your settled breakdown or return home.
              </p>
            </div>
            <Link
              to="/"
              className="block w-full rounded-xl bg-neon py-3 font-semibold text-xs text-neon-foreground shadow-neon transition hover:brightness-110 text-center"
            >
              Return to Home
            </Link>
          </div>
        </div>
      )}
    </main>
  );
}
