import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Camera, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { authErrorMessage } from "@/context/AuthContext";
import { canScan, scanQr } from "@/lib/scan";
import { Button, PageHeader } from "@/components/kit";
import { isRoomCode } from "@/lib/split";

export const Route = createFileRoute("/join")({
  head: () => ({ meta: [{ title: "Join a table — SplitClub" }] }),
  component: Join,
});

function Join() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRoomCode(code)) {
      setError("Room codes have 6 letters and numbers, like EMP789.");
      return;
    }
    void navigate({ to: "/bill/$code", params: { code } });
  };

  return (
    <main className="mx-auto w-full max-w-sm px-4 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <PageHeader title="Join a table" back="/" />
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="code">
            Room code
          </label>
          <input
            id="code"
            autoFocus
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
            className="field num h-14 text-center font-mono text-2xl tracking-[0.35em]"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "code-error" : undefined}
          />
          {error && (
            <p id="code-error" className="mt-2 text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <Button type="submit" block disabled={code.length !== 6}>
          Join
        </Button>
      </form>
      {canScan() ? (
        <Button
          variant="secondary"
          block
          className="mt-3"
          onClick={() => {
            // The host's QR holds the bill link: …/bill/ABC123.
            void scanQr()
              .then((text) => {
                if (text === null) return;
                const found = /\/bill\/([A-Z0-9]{6})/i.exec(text)?.[1]?.toUpperCase();
                if (found) void navigate({ to: "/bill/$code", params: { code: found } });
                else toast.error("That QR isn't a SplitClub table code.");
              })
              .catch((e: unknown) => toast.error(authErrorMessage(e)));
          }}
        >
          <ScanLine className="h-4 w-4" /> Scan the table's QR
        </Button>
      ) : (
        <div className="mt-8 flex gap-3 rounded-[14px] bg-secondary p-4 text-sm text-muted-foreground">
          <Camera className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Got a QR code at the table? Point your phone camera at it — it opens the bill directly.
          </p>
        </div>
      )}
    </main>
  );
}
