import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Images, X } from "lucide-react";
import { toast } from "sonner";
import { openSheets } from "@/hooks/use-android-back";
import { useModalFocus } from "@/hooks/use-modal-focus";

const round =
  "press flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/12 text-white";

let ask: ((answer: (text: string | null) => void) => void) | null = null;

/** Opens the website’s QR camera. Null if it is closed without a code. */
export const askQr = () =>
  new Promise<string | null>((resolve) => (ask ? ask(resolve) : resolve(null)));

/** The website’s QR scanner; the Android app has Google’s. Mounted once, at the root. */
export function QrCamera() {
  const answer = useRef<((text: string | null) => void) | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    ask = (resolve) => {
      answer.current?.(null);
      answer.current = resolve;
      setOpen(true);
    };
    return () => void (ask = null);
  }, []);
  const finish = useCallback((text: string | null) => {
    setOpen(false);
    answer.current?.(text);
    answer.current = null;
  }, []);
  return open ? <Scanner onDone={finish} /> : null;
}

function Scanner({ onDone }: { onDone: (text: string | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"opening" | "ready" | "failed">("opening");
  const close = useCallback(() => onDone(null), [onDone]);
  useModalFocus(true, box, close);

  useEffect(() => {
    openSheets.push(close);
    // The browser’s own Back leaves the page, and the camera must go with it.
    window.addEventListener("popstate", close);
    return () => {
      openSheets.splice(openSheets.lastIndexOf(close), 1);
      window.removeEventListener("popstate", close);
    };
  }, [close]);

  useEffect(() => {
    let gone = false;
    let stop = () => {};
    void (async () => {
      try {
        const { default: QrScanner } = await import("qr-scanner");
        if (gone) return;
        const scanner = new QrScanner(video.current!, ({ data }) => data && onDone(data), {
          preferredCamera: "environment",
          returnDetailedScanResult: true,
        });
        stop = () => scanner.destroy();
        await scanner.start();
        if (!gone) setState("ready");
      } catch {
        if (!gone) setState("failed");
      }
    })();
    return () => {
      gone = true;
      stop();
    };
  }, [onDone]);

  const fromPicture = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { default: QrScanner } = await import("qr-scanner");
      onDone((await QrScanner.scanImage(file, { returnDetailedScanResult: true })).data);
    } catch {
      toast.error("No QR code in that picture. Try another one.");
    }
  };

  return createPortal(
    <div
      ref={box}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-black text-white outline-none animate-in fade-in duration-200"
      role="dialog"
      aria-modal
      aria-label="QR scanner"
    >
      <div className="relative z-10 flex items-center justify-between px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
        <button type="button" aria-label="Close camera" className={round} onClick={close}>
          <X className="h-5 w-5" />
        </button>
        <p role="status" className="text-sm font-semibold">
          {state === "failed"
            ? "Camera is off"
            : state === "ready"
              ? "Point at the QR code"
              : "Opening camera…"}
        </p>
        <label className={`${round} focus-within:ring-2 focus-within:ring-white`}>
          <Images className="h-5 w-5" />
          <input
            type="file"
            accept="image/*"
            aria-label="Choose a picture of the QR code"
            className="sr-only"
            onChange={(e) => void fromPicture(e.target.files?.[0])}
          />
        </label>
      </div>
      <div className="relative min-h-0 flex-1">
        {state === "failed" ? (
          <p className="flex h-full items-center justify-center px-10 text-center text-sm">
            Allow the camera for SplitClub in your browser, or choose a picture of the QR code.
          </p>
        ) : (
          <>
            <video ref={video} muted playsInline className="h-full w-full object-cover" />
            <span
              aria-hidden
              className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[min(70vw,18rem)] -translate-x-1/2 -translate-y-1/2 rounded-[32px] border-[3px] !border-[var(--c-lime)] shadow-[0_0_0_200vmax_rgb(0_0_0/0.45)]"
            />
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
