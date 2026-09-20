import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Lock, QrCode, Share2, Unlock, UserRound, Wallet } from "lucide-react";
import {
  GST_RATE,
  getGuestName,
  guestTotals,
  inr,
  loadBill,
  participants,
  saveBill,
  setGuestName,
  type Bill,
} from "@/lib/splitclub";

export const Route = createFileRoute("/bill/$code")({
  validateSearch: (search: Record<string, unknown>) => ({
    host: search["host"] === 1 || search["host"] === "1" ? 1 : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Your share — SplitClub" },
      { name: "description", content: "Claim your dishes, see your GST share, and pay the host over UPI." },
      { property: "og:title", content: "Your share — SplitClub" },
      { property: "og:description", content: "Tap the portions you ate and pay only your part of the bill." },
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

  useEffect(() => {
    setBill(loadBill(code));
    setMe(getGuestName(code) ?? "");
    setReady(true);
  }, [code]);

  const commitName = () => {
    const value = nameDraft.trim();
    if (!value) return;
    setGuestName(code, value);
    setMe(value);
  };

  const toggleLock = () => {
    if (!bill) return;
    const next: Bill = { ...bill, locked: !bill.locked };
    setBill(next);
    saveBill(next);
  };

  const toggleSlot = (itemId: string, slot: number) => {
    if (!bill || bill.locked) return;
    const next: Bill = {
      ...bill,
      items: bill.items.map((item) => {
        if (item.id !== itemId) return item;
        const claims = [...item.claims];
        const current = claims[slot];
        if (current && current !== me) return item;
        claims[slot] = current === me ? null : me;
        return { ...item, claims };
      }),
    };
    setBill(next);
    saveBill(next);
  };

  if (!ready) return <div className="min-h-screen" />;

  if (!bill) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-5xl font-bold text-danger">404</p>
        <h1 className="text-xl font-semibold">No bill found for room {code}</h1>
        <p className="text-sm text-muted-foreground">Double-check the code with your host.</p>
        <Link to="/" className="rounded-xl bg-neon px-5 py-3 font-semibold text-neon-foreground shadow-neon">
          Back home
        </Link>
      </main>
    );
  }

  const totals = me ? guestTotals(bill, me) : { subtotal: 0, gst: 0, total: 0 };
  const tableLocked = !!bill.locked;
  const headCount = Math.max(participants(bill).length, 1);
  const upiLink = `upi://pay?pa=${encodeURIComponent(bill.upi)}&am=${totals.total.toFixed(2)}&cu=INR`;

  return (
    <main className="mx-auto w-full max-w-xl px-5 py-8 pb-40">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-neon">
        <ArrowLeft className="h-4 w-4" /> Home
      </Link>

      <header className="mt-4 space-y-1">
        <h1 className="text-3xl font-bold">{bill.restaurant}</h1>
        <p className="text-sm text-muted-foreground">
          Room <span className="font-mono tracking-[0.3em] text-neon">{code}</span> · pays to {bill.upi}
        </p>
      </header>

      {host === 1 && (
        <section className="glass-card mt-5 flex items-center gap-4 p-5">
          <img
            src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&bgcolor=12161F&color=00F5D4&data=${encodeURIComponent(
              typeof window !== "undefined" ? window.location.origin + `/bill/${code}` : `/bill/${code}`,
            )}`}
            alt={`QR code for room ${code}`}
            className="h-28 w-28 rounded-xl border border-border"
          />
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <QrCode className="h-4 w-4 text-neon" /> Table QR live
            </p>
            <p className="text-xs text-muted-foreground">Let guests scan this or share the room code.</p>
            <button
              onClick={() => navigator.clipboard?.writeText(code)}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-xs transition hover:border-neon/50"
            >
              <Share2 className="h-3.5 w-3.5 text-neon" /> Copy code
            </button>
          </div>
        </section>
      )}

      {host === 1 && (
        <button
          onClick={toggleLock}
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
              <article key={item.id} className="glass-card flex items-center justify-between gap-3 p-5">
                <div>
                  <h2 className="text-lg font-semibold">{item.name}</h2>
                  <p className="text-xs text-muted-foreground">
                    Shared by the whole table · {headCount} {headCount === 1 ? "person" : "people"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-neon">{inr(item.price / headCount)}</p>
                  <p className="text-xs text-muted-foreground">your share of {inr(item.price)}</p>
                </div>
              </article>
            );
          }
          return (
            <article key={item.id} className="glass-card space-y-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">{item.name}</h2>
                  <p className="text-xs text-muted-foreground">
                    {inr(item.price)} · {item.claims.length} portion{item.claims.length > 1 ? "s" : ""}
                  </p>
                </div>
                {mine > 0 && (
                  <span className="rounded-full bg-neon/15 px-3 py-1 text-xs font-semibold text-neon">
                    {mine}/{item.claims.length} yours
                  </span>
                )}
              </div>

              <div
                className="grid gap-2"
                style={{ gridTemplateColumns: `repeat(${Math.min(item.claims.length, 4)}, minmax(0, 1fr))` }}
              >
                {item.claims.map((claim, slot) => {
                  const isMine = claim === me && !!me;
                  const takenByOther = !!claim && !isMine;
                  const locked = takenByOther || tableLocked;
                  return (
                    <button
                      key={slot}
                      disabled={!me || locked}
                      onClick={() => toggleSlot(item.id, slot)}
                      className={`flex h-20 flex-col items-center justify-center gap-1 rounded-xl border text-xs transition ${
                        isMine
                          ? "border-neon bg-neon/15 text-neon shadow-neon"
                          : takenByOther
                            ? "border-danger/50 bg-danger/10 text-danger"
                            : tableLocked
                              ? "border-border/60 text-muted-foreground/60"
                              : "border-dashed border-border text-muted-foreground hover:border-neon/50"
                      }`}
                    >
                      {locked ? <Lock className="h-4 w-4" /> : <UserRound className="h-4 w-4" />}
                      <span className="max-w-full truncate px-1">{claim ?? "Free"}</span>
                      <span className="opacity-70">{inr(item.price / item.claims.length)}</span>
                    </button>
                  );
                })}
              </div>
            </article>
          );
        })}
      </section>

      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background/95 px-5 py-4 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-4">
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

      {!me && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/85 backdrop-blur sm:items-center sm:p-5">
          <div className="glass-card w-full max-w-sm space-y-4 rounded-b-none p-6 sm:rounded-b-2xl">
            <div className="mx-auto h-1 w-10 rounded-full bg-border sm:hidden" />
            <h2 className="text-xl font-semibold">Enter your name to join {bill.restaurant}</h2>
            <p className="text-sm text-muted-foreground">
              It shows on the portions you claim, and we'll remember you on this device.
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
