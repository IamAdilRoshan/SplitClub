import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Hash, ScanLine } from "lucide-react";
import { toast } from "sonner";
import receiptArt from "@/assets/3d/receipt.webp";
import { authErrorMessage } from "@/context/AuthContext";
import { canScan, scanQr } from "@/lib/scan";
import { Button, PageHeader } from "@/components/kit";
import { isRoomCode } from "@/lib/split";

export const Route = createFileRoute("/join")({
  head: () => ({ meta: [{ title: "Join a bill — SplitClub" }] }),
  component: Join,
});

function Join() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRoomCode(code)) {
      setError("Bill codes have 6 letters and numbers, like EMP789.");
      return;
    }
    void navigate({ to: "/bill/$code", params: { code } });
  };

  const scan = () => {
    // The bill's QR holds its link: …/bill/ABC123.
    void scanQr()
      .then((text) => {
        if (text === null) return;
        const found = /\/bill\/([A-Z0-9]{6})/i.exec(text)?.[1]?.toUpperCase();
        if (found) void navigate({ to: "/bill/$code", params: { code: found } });
        else toast.error("That QR isn't a SplitClub bill.");
      })
      .catch((e: unknown) => toast.error(authErrorMessage(e)));
  };

  return (
    <main className="mx-auto w-full max-w-sm px-4 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <PageHeader title="Join a bill" back="/" />
      {/* The app can scan too; a browser can only type. */}
      {canScan() && (
        <div className="mb-3 mt-2 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => document.getElementById("code")?.focus()}
            className="pop pop-blue press flex min-h-28 flex-col items-center justify-center gap-2"
          >
            <Hash className="h-7 w-7" />
            <span className="font-bold">6 letter code</span>
          </button>
          <button
            type="button"
            onClick={scan}
            className="pop pop-lime press flex min-h-28 flex-col items-center justify-center gap-2"
          >
            <ScanLine className="h-7 w-7" />
            <span className="font-bold">Scan QR</span>
          </button>
        </div>
      )}
      <form onSubmit={submit} className="space-y-4">
        <div className="pop pop-blue relative mt-6 px-4 pb-5 pt-6">
          <img
            src={receiptArt}
            alt=""
            aria-hidden
            className="float pointer-events-none absolute -right-3 -top-10 h-24 w-24 rotate-12 max-[359px]:-top-14 max-[359px]:h-16 max-[359px]:w-16"
          />
          <label className="block text-center text-sm" htmlFor="code">
            Type the 6 letter bill code
          </label>
          <input
            id="code"
            autoFocus={!canScan()}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            inputMode="text"
            maxLength={6}
            placeholder="EMP789"
            value={code}
            onChange={(e) => {
              setCode(
                e.target.value
                  .replace(/[^a-z0-9]/gi, "")
                  .toUpperCase()
                  .slice(0, 6),
              );
              setError("");
            }}
            className="big-amount mt-2 tracking-[0.25em]"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "code-error" : undefined}
          />
          {error && (
            <p id="code-error" className="mt-2 text-center text-sm font-semibold">
              {error}
            </p>
          )}
        </div>
        <Button type="submit" block disabled={code.length !== 6}>
          Join
        </Button>
      </form>
    </main>
  );
}
