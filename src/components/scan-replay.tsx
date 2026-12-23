import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { openSheets } from "@/hooks/use-android-back";
import type { Box } from "@/lib/receipt";
import { cn } from "@/lib/utils";

const REPLAY_MS = 1500;

/**
 * The photo just taken. While it is read a line sweeps down it; once the text is in, each piece
 * the phone really read lights up, top to bottom. A tap skips to the receipt.
 */
export function ScanReplay({
  photo,
  boxes,
  setup = false,
  onDone,
}: {
  photo: string;
  /** Null while the text is still being read. */
  boxes: Box[] | null;
  /** The website is fetching its reader: once, and it can take a while. */
  setup?: boolean | undefined;
  onDone: () => void;
}) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [shown, setShown] = useState(0);
  const [leaving, setLeaving] = useState(false);
  // The photo couldn’t be shown, so there is nothing to replay on.
  const [broken, setBroken] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;

  // Android back skips the replay, and waits while the bill is still being read.
  useEffect(() => {
    const back = () => {
      if (boxes) done.current();
    };
    openSheets.push(back);
    return () => void openSheets.splice(openSheets.lastIndexOf(back), 1);
  }, [boxes]);

  useEffect(() => {
    if (!boxes) return;
    if (broken || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return done.current();
    if (!size) return;
    let frame = 0;
    let timer = 0;
    let start: number | undefined;
    const tick = (now: number) => {
      start ??= now;
      const p = Math.min(1, (now - start) / REPLAY_MS);
      setShown(Math.round(p * boxes.length));
      if (p < 1) frame = requestAnimationFrame(tick);
      else
        timer = window.setTimeout(() => {
          setLeaving(true);
          timer = window.setTimeout(() => done.current(), 250);
        }, 350);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [boxes, size, broken]);

  const read = boxes ? [...boxes].sort((a, b) => a.top - b.top).slice(0, shown) : [];
  const last = read.at(-1);

  // On the body, so the page’s rise animation can’t trap the full-screen layer.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-background p-8 animate-in fade-in duration-200"
      onClick={() => boxes && done.current()}
    >
      <div
        className={cn(
          "relative transition-[translate,scale,opacity] duration-250",
          leaving && "-translate-y-1/4 scale-50 opacity-0",
        )}
        // Exactly the photo’s shape, so boxes placed in % land on its text.
        style={
          size
            ? {
                width: `min(100%, ${(65 * size.w) / size.h}vh)`,
                aspectRatio: `${size.w}/${size.h}`,
              }
            : undefined
        }
      >
        <img
          src={photo}
          alt=""
          className={cn("rounded-[16px]", size ? "h-full w-full" : "max-h-[65vh]")}
          onLoad={(e) =>
            setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })
          }
          onError={() => setBroken(true)}
        />
        {size &&
          read.map((b, i) => (
            <span
              key={i}
              aria-hidden
              className="absolute rounded-[3px] border border-primary bg-primary/25 animate-in fade-in zoom-in-110 duration-200"
              style={{
                left: `${(b.left / size.w) * 100}%`,
                top: `${(b.top / size.h) * 100}%`,
                width: `${((b.right - b.left) / size.w) * 100}%`,
                height: `${((b.bottom - b.top) / size.h) * 100}%`,
              }}
            />
          ))}
        <span
          aria-hidden
          className={cn(
            "absolute inset-x-0 h-0.5 bg-primary shadow-[0_0_24px_6px_var(--primary)] motion-reduce:hidden",
            !boxes && "scan-line",
          )}
          style={boxes && size && last ? { top: `${(last.bottom / size.h) * 100}%` } : undefined}
        />
        {[
          "-left-2 -top-2 border-l-2 border-t-2",
          "-right-2 -top-2 border-r-2 border-t-2",
          "-bottom-2 -left-2 border-b-2 border-l-2",
          "-bottom-2 -right-2 border-b-2 border-r-2",
        ].map((corner) => (
          <span key={corner} className={cn("absolute h-7 w-7 !border-primary", corner)} />
        ))}
      </div>
      <div className="text-center">
        <p role="status" className="font-medium">
          {boxes ? "Found your bill" : setup ? "Getting the bill reader…" : "Reading the bill…"}
        </p>
        {setup && !boxes && (
          <p className="text-sm text-muted-foreground">Only the first time, about 14 MB.</p>
        )}
        {boxes && (
          <>
            <p className="num text-sm text-muted-foreground">
              {shown} of {boxes.length} read
            </p>
            <button type="button" className="min-h-12 text-sm font-semibold underline">
              Skip
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
