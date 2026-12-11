import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

const KEY = "splitclub-welcomed";

// One colour and one seal pose per slide. `live` poses have a
// second file, <seal>-live.webp, with the blink or wave baked in.
const SLIDES = [
  {
    colour: "#c6a6ff",
    seal: "hi",
    live: true,
    title: "Say hello to SplitClub",
    body: "Split bills with your friends, without doing the maths.",
  },
  {
    colour: "#8fa3ff",
    seal: "goal",
    live: true,
    title: "Put the bill in",
    body: "Scan it in the app, or type the items yourself.",
  },
  {
    colour: "#ff7ac8",
    seal: "love",
    title: "Pay only for yours",
    body: "Friends join with a code and tap what they had.",
  },
  {
    colour: "#d3f564",
    seal: "mine",
    title: "Get paid on UPI",
    body: "See who has paid and who hasn't.",
  },
  {
    colour: "#ffbd59",
    seal: "happy",
    title: "Watch your money",
    body: "Set a monthly budget and see where it went.",
  },
];

/** Shown once per device, before the first sign-in. */
export function hasSeenWelcome(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return true; // storage blocked: don't trap people in the walkthrough
  }
}

function markSeen() {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // Storage blocked: it shows again next time.
  }
}

/**
 * Moves a slide's piece in or out. The page itself never travels: the lines sweep across,
 * then the next picture and words fade up into place, one after another.
 */
function fade(on: boolean, side: number, delay: number): CSSProperties {
  return {
    opacity: on ? 1 : 0,
    transform: on ? "none" : `translateX(${side * 28}px)`,
    transition: on
      ? `opacity 600ms ease ${delay}ms, transform 700ms cubic-bezier(0.2, 0.7, 0.2, 1) ${delay}ms`
      : "opacity 180ms ease, transform 260ms ease",
  };
}

/** Five slides on full colour, changed by the button or a sideways swipe. */
export function Welcome({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [ready, setReady] = useState(false);
  const from = useRef<number | null>(null);
  const last = i === SLIDES.length - 1;

  // One frame hidden first, so the opening slide fades in like the others.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const done = () => {
    markSeen();
    onDone();
  };
  const go = (n: number) => setI(Math.min(SLIDES.length - 1, Math.max(0, n)));

  return (
    <main
      className="fixed inset-0 z-[46] flex touch-pan-y flex-col overflow-hidden text-[#101014] transition-colors duration-700"
      style={{ backgroundColor: SLIDES[i]!.colour }}
      onPointerDown={(e) => (from.current = e.clientX)}
      onPointerUp={(e) => {
        const moved = from.current === null ? 0 : e.clientX - from.current;
        from.current = null;
        if (Math.abs(moved) > 40) go(moved < 0 ? i + 1 : i - 1);
      }}
      onPointerCancel={() => (from.current = null)}
    >
      {/* One wave across all five slides, so swiping travels along it. */}
      <svg
        aria-hidden
        viewBox="0 0 500 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute left-0 top-[22%] h-[34%] transition-transform duration-[900ms] ease-[cubic-bezier(0.65,0,0.2,1)]"
        style={{
          width: `${SLIDES.length * 100}%`,
          transform: `translateX(${(-i * 100) / SLIDES.length}%)`,
        }}
      >
        <path
          d="M0 62 C40 20 70 20 100 48 S160 92 200 58 S260 8 300 40 S360 92 400 62 S460 14 500 36"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.55"
          strokeWidth="26"
          strokeLinecap="round"
        />
      </svg>

      {/* Two thin lines draw themselves in from the side on every slide. */}
      <svg
        key={i}
        aria-hidden
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 top-[18%] h-[44%] w-full"
      >
        {["M104 30 C78 6 62 62 40 52 S10 22 -4 44", "M104 78 C80 96 58 50 36 68 S8 92 -4 70"].map(
          (d, k) => (
            <path
              key={d}
              d={d}
              pathLength={100}
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.85"
              strokeWidth="2.5"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              className="draw-line"
              style={{ animationDelay: `${k * 140}ms` }}
            />
          ),
        )}
      </svg>

      <div className="relative flex justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <span className="flex min-h-11 items-center px-1 font-bold">SplitClub</span>
        <button
          type="button"
          onClick={done}
          className={cn(
            "min-h-12 rounded-full bg-white/60 px-4 text-sm font-semibold transition-opacity",
            last && "pointer-events-none opacity-0",
          )}
        >
          Skip
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        {SLIDES.map((s, n) => {
          const on = ready && n === i;
          const side = n < i ? -1 : 1;
          return (
            <section
              key={s.seal}
              aria-hidden={!on}
              className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-7 text-center"
            >
              <div
                className="relative flex aspect-square w-full max-w-[min(20rem,44vh)] items-end justify-center"
                style={fade(on, side, 380)}
              >
                <span aria-hidden className="absolute inset-[9%] rounded-full bg-white/50" />
                {["left-[6%] top-[16%]", "right-[4%] top-[44%]", "left-[14%] bottom-[16%]"].map(
                  (spot, k) => (
                    <span
                      key={spot}
                      aria-hidden
                      className={cn("twinkle absolute h-3 w-3 rounded-[3px] bg-white", spot)}
                      style={{ animationDelay: `${k * 0.45}s` }}
                    />
                  ),
                )}
                {/* The shadow shrinks as the seal floats up. */}
                <span
                  aria-hidden
                  className="shadow-float absolute bottom-[5%] h-[6%] w-[58%] rounded-[50%] bg-[#101014]/20"
                />
                <picture className="relative mb-[7%] w-[90%]">
                  {s.live && (
                    <source
                      media="(prefers-reduced-motion: no-preference)"
                      srcSet={`/seal/${s.seal}-live.webp`}
                    />
                  )}
                  <img
                    src={`/seal/${s.seal}.webp`}
                    alt=""
                    className="seal-float max-h-[40vh] w-full select-none object-contain"
                    draggable={false}
                  />
                </picture>
              </div>
              <h1
                className="mt-5 text-[30px] font-bold leading-tight [text-wrap:balance]"
                style={fade(on, side, 520)}
              >
                {s.title}
              </h1>
              <p className="mt-2 max-w-xs text-[15px]" style={fade(on, side, 620)}>
                {s.body}
              </p>
            </section>
          );
        })}
      </div>

      <div className="relative flex items-center justify-between gap-4 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3">
        <div className="flex gap-1.5" aria-label={`Step ${i + 1} of ${SLIDES.length}`}>
          {SLIDES.map((s, n) => (
            <span
              key={s.seal}
              className={cn(
                "h-2 rounded-full bg-[#101014] transition-all duration-300",
                n === i ? "w-7" : "w-2 opacity-30",
              )}
            />
          ))}
        </div>
        {/* The ring fills as the slides pass; on the last one the button says what it does. */}
        <button
          type="button"
          onClick={() => (last ? done() : go(i + 1))}
          aria-label={last ? "Get started" : "Next"}
          className={cn(
            "press relative flex h-[76px] items-center justify-center transition-[width] duration-500",
            last ? "w-44" : "w-[76px]",
          )}
        >
          {!last && (
            <svg viewBox="0 0 76 76" className="absolute inset-0 -rotate-90" aria-hidden>
              <circle
                cx="38"
                cy="38"
                r="35"
                fill="none"
                stroke="#fff"
                strokeOpacity="0.7"
                strokeWidth="5"
              />
              <circle
                cx="38"
                cy="38"
                r="35"
                fill="none"
                stroke="#101014"
                strokeWidth="5"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={`${((i + 1) / SLIDES.length) * 100} 100`}
                className="transition-[stroke-dasharray] duration-500"
              />
            </svg>
          )}
          <span
            className={cn(
              "flex h-14 items-center justify-center gap-2 rounded-full bg-[#101014] font-semibold text-white",
              last ? "w-full" : "w-14",
            )}
          >
            {last && "Get started"}
            <ArrowRight className="h-5 w-5" />
          </span>
        </button>
      </div>
    </main>
  );
}
