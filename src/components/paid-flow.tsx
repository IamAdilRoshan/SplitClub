import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { haptic } from "@/lib/haptics";
import { openSheets } from "@/hooks/use-android-back";

type Flow = { x: number; y: number; title: string; note: string };

const loadSeal = () => import("./seal-paid");
const SealPaid = lazy(loadSeal);

const FILL = 950; // ms for the lime to reach the top
const TICK = 600; // ms until the tick starts, while the last of it is still rising
const HOLD = 3600; // ms until it drains away by itself
const DRAIN = 420;

let start: ((f: Flow) => void) | null = null;

/** Lime pours out of the button that was tapped, fills the screen, and a tick draws itself. */
export function paidFlow(from: DOMRect, title: string, note: string) {
  start?.({ x: from.left + from.width / 2, y: from.top + from.height / 2, title, note });
}

const inOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);

/** One frame. `p` runs 0 to 1 as it fills, and back to 0 as it drains. */
function paint(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  from: Flow,
  p: number,
  ms: number,
  pouring: boolean,
) {
  c.clearRect(0, 0, w, h);
  const lime = getComputedStyle(c.canvas).color;
  const rough = Math.min(1, p * 6);
  const level = inOut(p) * (h + 70) - 30;
  // It wells up under the button first, then spreads to the sides.
  const swell = pouring ? Math.sin(Math.PI * Math.min(1, p * 1.15)) * h * 0.3 : 0;
  const spread = 50 + p * w * 0.9;
  const surface = (x: number, lead: number, shift: number) =>
    h -
    level -
    lead -
    swell * Math.exp(-(((x - from.x) / spread) ** 2)) -
    rough * (13 * Math.sin(x / 74 + ms / 170 + shift) + 7 * Math.sin(x / 37 - ms / 120 + shift));
  // A paler sheet runs a little ahead, so the edge has depth.
  for (const [lead, shift, alpha] of [
    [26 * rough, 1.8, 0.45],
    [0, 0, 1],
  ] as const) {
    c.globalAlpha = alpha;
    c.fillStyle = lime;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w + 8; x += 8) c.lineTo(x, surface(x, lead, shift));
    c.lineTo(w + 8, h);
    c.fill();
  }
  if (!pouring) return;
  const fall = Math.min(1, ms / 170) ** 2;
  c.beginPath();
  c.roundRect(from.x - 15, from.y - 15, 30, 30 + fall * (h - from.y), 15);
  c.fill();
}

/** Mounted once, at the root. */
export function PaidFlow() {
  const [flow, setFlow] = useState<Flow | null>(null);
  const [done, setDone] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const close = useCallback(() => setLeaving(true), []);

  useEffect(() => {
    start = (f) => {
      setDone(false);
      setLeaving(false);
      setFlow(f);
    };
    return () => void (start = null);
  }, []);

  useEffect(() => {
    if (!flow) return;
    void loadSeal().catch(() => {}); // while the lime is still rising
    openSheets.push(close);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    const timers = [
      setTimeout(() => {
        setDone(true);
        haptic("success"); // with the tick, on the same frame
      }, TICK),
      setTimeout(close, HOLD),
    ];
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener("keydown", onKey);
      const i = openSheets.lastIndexOf(close);
      if (i >= 0) openSheets.splice(i, 1);
    };
  }, [flow, close]);

  useEffect(() => {
    const el = canvas.current;
    const c = el?.getContext("2d");
    if (!flow || !el || !c) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Not tied to the frames below: it must go away even if nothing is being painted.
    const gone = leaving ? setTimeout(() => setFlow(null), reduced ? 0 : DRAIN) : undefined;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    el.width = w * dpr;
    el.height = h * dpr;
    c.scale(dpr, dpr);
    if (reduced) paint(c, w, h, flow, 1, 0, false);
    let frame = 0;
    const began = performance.now();
    const step = (now: number) => {
      const ms = Math.max(0, now - began);
      const p = Math.min(1, ms / (leaving ? DRAIN : FILL));
      paint(c, w, h, flow, leaving ? 1 - p : p, ms, !leaving);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    if (!reduced) frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(gone);
    };
  }, [flow, leaving]);

  if (!flow) return null;
  return (
    <div
      role="status"
      onClick={close}
      className="fixed inset-0 z-[70] touch-none select-none overflow-hidden text-ink"
    >
      <canvas
        ref={canvas}
        aria-hidden
        className="absolute inset-0 h-full w-full text-[var(--c-lime)]"
      />
      {done && (
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center px-6 pb-[36vh] text-center transition-opacity duration-150 ${leaving ? "opacity-0" : ""}`}
        >
          <span aria-hidden className="relative mb-7 h-32 w-32">
            <i className="flow-ring" />
            <i className="flow-ring [animation-delay:180ms]" />
            {Array.from({ length: 10 }, (_, i) => (
              <i key={i} className="flow-drop" style={{ rotate: `${i * 36}deg` }}>
                <b className={i % 2 ? "h-2.5 w-2.5" : "h-4 w-4"} />
              </i>
            ))}
            <svg viewBox="0 0 128 128" className="flow-disc relative h-full w-full">
              <circle cx="64" cy="64" r="64" fill="currentColor" />
              <path
                d="M38 66 L57 85 L92 46"
                pathLength="100"
                fill="none"
                stroke="var(--c-lime)"
                strokeWidth="12"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="flow-tick"
              />
            </svg>
          </span>
          <p className="rise-in max-w-full break-words text-4xl font-bold leading-tight [animation-delay:260ms]">
            {flow.title}
          </p>
          <p className="rise-in mt-1 max-w-full break-words text-body font-medium [animation-delay:340ms]">
            {flow.note}
          </p>
          <Suspense>
            <SealPaid />
          </Suspense>
        </div>
      )}
    </div>
  );
}
