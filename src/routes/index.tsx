import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { QrCode, Receipt, Users, X, Camera, ArrowRight, Sparkles } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SplitClub — Split the feast, not the friendship" },
      {
        name: "description",
        content:
          "Scan the table QR, claim your dishes down to the quarter plate, and pay your exact share over UPI.",
      },
      { property: "og:title", content: "SplitClub — Split the feast, not the friendship" },
      {
        property: "og:description",
        content: "Zero-friction restaurant bill splitting with fractional dish claims and UPI payouts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function Landing() {
  const navigate = useNavigate();
  const [joinOpen, setJoinOpen] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);

  const join = (value: string) => {
    if (!/^\d{6}$/.test(value)) {
      setError("Room codes are exactly 6 digits.");
      return;
    }
    navigate({ to: "/bill/$code", params: { code: value }, search: { host: undefined } });
  };

  const simulateScan = () => {
    setScanning(true);
    setError("");
    setTimeout(() => {
      const found = Object.keys(localStorage)
        .filter((k) => k.startsWith("splitclub:bill:"))
        .map((k) => k.replace("splitclub:bill:", ""))
        .pop();
      setScanning(false);
      if (found) {
        setCode(found);
        join(found);
      } else {
        setError("No table QR detected. Type the room code instead.");
      }
    }, 1400);
  };

  return (
    <main className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-neon/20 blur-[120px]" />
      <div className="pointer-events-none absolute bottom-0 right-0 h-80 w-80 rounded-full bg-danger/10 blur-[120px]" />

      <section className="relative mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center gap-10 px-6 py-16">
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs uppercase tracking-[0.2em] text-neon">
          <Sparkles className="h-3.5 w-3.5" /> zero friction
        </div>

        <header className="space-y-5">
          <h1 className="text-5xl leading-[1.05] font-bold sm:text-6xl">
            Split<span className="text-neon">Club</span>
          </h1>
          <p className="text-xl text-muted-foreground">Split the feast, not the friendship.</p>
          <p className="text-sm text-muted-foreground/80">
            Claim what you ate — even a quarter of the mandi — and pay your exact share over UPI.
          </p>
        </header>

        <div className="space-y-3">
          <button
            onClick={() => navigate({ to: "/create" })}
            className="group flex w-full items-center justify-between rounded-2xl bg-neon px-5 py-4 text-left font-semibold text-neon-foreground shadow-neon transition hover:brightness-110"
          >
            <span className="flex items-center gap-3">
              <Receipt className="h-5 w-5" /> Create New Bill (Host)
            </span>
            <ArrowRight className="h-5 w-5 transition group-hover:translate-x-1" />
          </button>

          <button
            onClick={() => setJoinOpen(true)}
            className="group flex w-full items-center justify-between rounded-2xl border border-border bg-card px-5 py-4 text-left font-semibold text-foreground transition hover:border-neon/50"
          >
            <span className="flex items-center gap-3">
              <Users className="h-5 w-5 text-neon" /> Join Bill (Guest)
            </span>
            <ArrowRight className="h-5 w-5 text-muted-foreground transition group-hover:translate-x-1" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center text-xs text-muted-foreground">
          {["Quarter-plate claims", "Auto GST share", "One-tap UPI"].map((f) => (
            <div key={f} className="glass-card px-3 py-4">
              {f}
            </div>
          ))}
        </div>
      </section>

      {joinOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 p-4 backdrop-blur-sm sm:items-center">
          <div className="glass-card w-full max-w-sm space-y-5 p-6">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-semibold">Join a table</h2>
                <p className="text-sm text-muted-foreground">Ask the host for the room code.</p>
              </div>
              <button
                onClick={() => setJoinOpen(false)}
                className="rounded-lg border border-border p-1.5 text-muted-foreground hover:text-foreground"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <input
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                setError("");
              }}
              inputMode="numeric"
              placeholder="Enter 6-digit Room Code"
              className="w-full rounded-xl border border-input bg-background px-4 py-3 text-center text-2xl tracking-[0.4em] outline-none focus:border-neon"
            />

            {error && <p className="text-sm text-danger">{error}</p>}

            <button
              onClick={() => join(code)}
              className="w-full rounded-xl bg-neon py-3 font-semibold text-neon-foreground shadow-neon transition hover:brightness-110"
            >
              Join Bill
            </button>

            <button
              onClick={simulateScan}
              disabled={scanning}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-background py-3 text-sm font-medium transition hover:border-neon/50 disabled:opacity-60"
            >
              {scanning ? (
                <>
                  <Camera className="h-4 w-4 animate-pulse text-neon" /> Scanning table QR…
                </>
              ) : (
                <>
                  <QrCode className="h-4 w-4 text-neon" /> Scan Table QR
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
