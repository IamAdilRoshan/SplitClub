import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronUp,
  Copy,
  Lock,
  QrCode,
  Radio,
  Receipt,
  RotateCw,
  Share2,
  Sparkles,
  Unlock,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import {
  GST_RATE,
  getGuestName,
  guestTotals,
  inr,
  loadBill,
  participants,
  setGuestName,
  type Bill,
} from "@/lib/splitclub";
import { usePartySync } from "@/hooks/use-party-sync";
import { fetchBillFromSupabase } from "@/lib/db";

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
  const { code } = Route.useParams();
  const { host } = Route.useSearch();
  const [bill, setBill] = useState<Bill | null>(null);
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState("");
  const [nameDraft, setNameDraft] = useState("");
  const [copied, setCopied] = useState(false);
  const [breakdownOpen, setBreakdownOpen] = useState(false);

  useEffect(() => {
    const local = loadBill(code);
    setBill(local);
    setMe(getGuestName(code) ?? "");
    setReady(true);

    fetchBillFromSupabase(code).then((remoteBill) => {
      if (remoteBill) setBill(remoteBill);
    });
  }, [code]);

  const {
    presenceUsers,
    claimSlot,
    toggleLock: syncToggleLock,
  } = usePartySync(code, bill, setBill, me, (msg) => toast.info(msg, { duration: 3000 }));

  const commitName = () => {
    const value = nameDraft.trim();
    if (!value) return;
    setGuestName(code, value);
    setMe(value);
    toast.success(`Joined room ${code} as ${value}`);
  };

  const handleToggleLock = () => {
    if (!bill) return;
    syncToggleLock();
  };

  const handleToggleSlot = (itemId: string, slot: number, currentClaim: string | null) => {
    if (!bill || bill.locked) return;
    if (currentClaim && currentClaim !== me) return;
    const nextClaim = currentClaim === me ? null : me;
    claimSlot(itemId, slot, nextClaim);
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

  const totals = me ? guestTotals(bill, me) : { subtotal: 0, gst: 0, total: 0 };
  const tableLocked = !!bill.locked;
  const headCount = Math.max(participants(bill).length, 1);
  const upiLink = `upi://pay?pa=${encodeURIComponent(bill.upi)}&am=${totals.total.toFixed(2)}&cu=INR`;

  return (
    <main className="mx-auto w-full max-w-xl px-5 py-8 pb-40">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-neon"
      >
        <ArrowLeft className="h-4 w-4" /> Home
      </Link>

      <header className="mt-4 space-y-1">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">{bill.restaurant}</h1>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-neon/40 bg-neon/10 px-3 py-1 text-xs font-semibold text-neon">
            <Radio className="h-3 w-3 animate-pulse" /> Realtime Party
          </span>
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

          return (
            <article key={item.id} className="glass-card space-y-4 p-5 transition-all">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">{item.name}</h2>
                  <p className="text-xs text-muted-foreground">
                    {inr(item.price)} · {item.claims.length} portion
                    {item.claims.length > 1 ? "s" : ""}
                  </p>
                </div>
                {mine > 0 && (
                  <span className="flex items-center gap-1 rounded-full bg-neon/15 px-3 py-1 text-xs font-semibold text-neon shadow-neon">
                    <Sparkles className="h-3 w-3" />
                    {mine}/{item.claims.length} yours
                  </span>
                )}
              </div>

              <div
                className="grid gap-2"
                style={{
                  gridTemplateColumns: `repeat(${Math.min(item.claims.length, 4)}, minmax(0, 1fr))`,
                }}
              >
                {item.claims.map((claim, slot) => {
                  const isMine = claim === me && !!me;
                  const takenByOther = !!claim && !isMine;
                  const slotLocked = takenByOther || tableLocked;
                  return (
                    <button
                      key={slot}
                      disabled={!me || slotLocked}
                      onClick={() => handleToggleSlot(item.id, slot, claim)}
                      className={`flex h-20 flex-col items-center justify-center gap-1 rounded-xl border text-xs transition-all duration-200 active:scale-95 ${
                        isMine
                          ? "border-neon bg-neon/20 text-neon shadow-neon ring-1 ring-neon/40"
                          : takenByOther
                            ? "border-danger/50 bg-danger/10 text-danger"
                            : tableLocked
                              ? "border-border/60 text-muted-foreground/60"
                              : "border-dashed border-border text-muted-foreground hover:border-neon/60 hover:text-foreground hover:bg-neon/5"
                      }`}
                    >
                      {slotLocked ? (
                        <Lock className="h-4 w-4" />
                      ) : (
                        <UserRound className="h-4 w-4" />
                      )}
                      <span className="max-w-full truncate px-1 font-medium">
                        {claim ?? "Free"}
                      </span>
                      <span className="opacity-75">{inr(item.price / item.claims.length)}</span>
                    </button>
                  );
                })}
              </div>
            </article>
          );
        })}
      </section>

      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background/95 px-5 py-4 backdrop-blur z-30">
        <div className="mx-auto max-w-xl space-y-2">
          <button
            onClick={() => setBreakdownOpen(true)}
            className="flex w-full items-center justify-between text-xs text-muted-foreground hover:text-neon transition"
          >
            <span className="flex items-center gap-1.5 font-medium">
              <Receipt className="h-3.5 w-3.5 text-neon" /> View All ({participants(bill).length})
              Table Settlement Totals
            </span>
            <ChevronUp className="h-4 w-4 text-neon" />
          </button>

          <div className="flex items-center gap-4">
            <div className="flex-1 text-sm">
              <p className="text-muted-foreground">
                {me || "Guest"} · food {inr(totals.subtotal)} + GST {inr(totals.gst)} (
                {Math.round(GST_RATE * 100)}%)
              </p>
              <p className="text-2xl font-bold text-neon">{inr(totals.total)}</p>
            </div>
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
          </div>
        </div>
      </div>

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
              Individual bill totals calculated with 5% GST split proportionally.
            </p>

            <div className="space-y-3">
              {participants(bill).map((person) => {
                const pt = guestTotals(bill, person);
                const isMe = person === me;
                const personUpi = `upi://pay?pa=${encodeURIComponent(bill.upi)}&am=${pt.total.toFixed(2)}&cu=INR`;

                return (
                  <div
                    key={person}
                    className={`glass-card p-4 space-y-2 border transition ${
                      isMe ? "border-neon/50 bg-neon/5" : "border-border"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-foreground">
                        {person} {isMe ? "(You)" : person === bill.hostName ? "(Host)" : ""}
                      </p>
                      <span className="text-base font-bold text-neon">{inr(pt.total)}</span>
                    </div>
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>
                        Food {inr(pt.subtotal)} + GST {inr(pt.gst)}
                      </span>
                      {pt.total > 0 && !isMe && (
                        <a
                          href={personUpi}
                          className="text-neon underline underline-offset-2 hover:brightness-110"
                        >
                          Pay UPI {inr(pt.total)}
                        </a>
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
    </main>
  );
}
