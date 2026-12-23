import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { COVERED, END, frame, STOPS, WORDS, type View } from "@/lib/seal-scene";
import { showLayers } from "@/lib/svg-layers";
import { cn } from "@/lib/utils";
import { Button } from "./kit";

const SCENES = [
  { title: "SplitClub", body: "Split the bill, not the friendship." }, // the title is drawn
  { title: "Put the bill in", body: "Scan it in the app, or type the items yourself." },
  { title: "Pay only for yours", body: "Friends join with a code and tap what they had." },
  { title: "Get paid on UPI", body: "See who has paid and who hasn’t." },
  { title: "Watch your money", body: "Set a monthly budget and see where it went." },
];
const LAST = SCENES.length - 1;
const HURRY = 3.5; // times faster, when someone taps on before a scene is over
const WIPE = 0.9; // seconds for the wave that takes you back a scene

const CALM = 15; // seconds of waiting after which everything rests

/** The drawing is 375 wide on a phone; shorter or wider screens see more to the sides. */
function viewOf(w: number, h: number): View {
  const unit = Math.max(375 / w, 780 / h);
  return { x: 187.5 - (w * unit) / 2, y: 805 - h * unit, w: w * unit, h: h * unit };
}

/**
 * The first thing anyone sees: five scenes that run into each other, each waiting for a tap.
 * After the last, lime covers the screen (`onCovered`: put the next screen in behind it),
 * falls away and is gone (`onDone`).
 */
export default function SealIntro({
  onSkip,
  onCovered,
  onDone,
}: {
  onSkip: () => void;
  onCovered: () => void;
  onDone: () => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const camera = useRef<SVGGElement>(null);
  // Moved by the taps, read by the loop below.
  const play = useRef({ story: 0, goal: 0, back: false });
  const [scene, setScene] = useState(0);
  const [words, setWords] = useState(-1);
  const calls = useRef({ onCovered, onDone });
  calls.current = { onCovered, onDone };
  const redraw = useRef<() => void>(() => {});

  useEffect(() => {
    const el = svg.current!;
    const group = camera.current!;
    const at_ = play.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let view = viewOf(window.innerWidth, window.innerHeight);
    let was: string[] = [];
    let raf = 0;
    let last = 0;
    let clock = 0;
    let waited = 0;
    let wipe = 0;
    let covered = false;

    const draw = () => {
      const calm = Math.max(0, Math.min(1, CALM - waited));
      const { camera: move, layers } = frame(at_.story, clock, calm, view, wipe);
      group.setAttribute("transform", move);
      showLayers(group, was, layers);
      was = layers;
    };
    const tellWords = () =>
      setWords(WORDS.findIndex(([from, to]) => at_.story >= from && at_.story < to));
    const resize = () => {
      view = viewOf(window.innerWidth, window.innerHeight);
      el.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
      draw();
    };
    // Reduced motion: each scene is a still of its end.
    redraw.current = () => {
      if (!reduced) return;
      clock = at_.story = STOPS[at_.goal]!;
      draw();
      tellWords();
    };
    const step = (now: number) => {
      // A slow frame or a trip to another app must not skip the story.
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
      last = now;
      const stop = STOPS[at_.goal] ?? END;
      if (at_.back) {
        const before = wipe;
        wipe += dt / WIPE;
        if (before < 0.5 && wipe >= 0.5) {
          // Behind the wave.
          at_.goal--;
          at_.story = STOPS[at_.goal]!;
          waited = 0;
          setScene(at_.goal);
        }
        if (wipe >= 1) {
          wipe = 0;
          at_.back = false;
        }
      } else if (at_.story >= stop) waited += dt;
      else {
        waited = 0;
        const passed = STOPS[at_.goal - 1] ?? 0;
        at_.story = Math.min(stop, at_.story + dt * (at_.story < passed ? HURRY : 1));
      }
      tellWords();
      // Once it has waited a while everything rests, which also saves the battery.
      if (waited < CALM) {
        clock += dt;
        draw();
      }
      if (at_.story >= COVERED && !covered) {
        covered = true;
        calls.current.onCovered();
      }
      if (at_.story >= END) return calls.current.onDone();
      raf = requestAnimationFrame(step);
    };

    resize();
    redraw.current();
    window.addEventListener("resize", resize);
    // The title is spaced by its font’s own widths, so draw again once that has loaded.
    void document.fonts?.load("700 44px Poppins").then(() => el.isConnected && draw());
    void document.fonts?.load("700 16px Figures", "₹1"); // for the amounts, seconds from now
    if (!reduced) raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  const next = () => {
    const p = play.current;
    if (p.back || p.goal > LAST) return;
    p.goal++;
    if (p.goal <= LAST) {
      setScene(p.goal);
      return redraw.current();
    }
    setScene(p.goal);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onCovered();
      onDone();
    }
  };
  const back = () => {
    const p = play.current;
    if (p.back || p.goal === 0 || p.goal > LAST) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      p.goal--;
      setScene(p.goal);
      return redraw.current();
    }
    p.back = true;
  };

  const from = useRef<number | null>(null);
  const swiped = useRef(false);
  const going = scene > LAST;
  const round = "press flex min-h-12 items-center justify-center rounded-full font-semibold";
  return (
    <div
      className="fixed inset-0 z-[47] touch-pan-y select-none overflow-hidden text-ink"
      onPointerDown={(e) => {
        from.current = e.clientX;
        swiped.current = false;
      }}
      onPointerUp={(e) => {
        const moved = from.current === null ? 0 : e.clientX - from.current;
        from.current = null;
        if (Math.abs(moved) < 40) return;
        swiped.current = true;
        if (moved > 0) back();
        else if (play.current.story >= WORDS[0][0]) next();
      }}
      onPointerCancel={() => (from.current = null)}
      // In a hurry: a tap during the opening jumps to the coin landing, a second one to the end.
      onClick={() => {
        const p = play.current;
        if (!swiped.current && p.goal === 0 && p.story < WORDS[0][0])
          p.story = p.story < 6.3 ? 6.3 : WORDS[0][0];
      }}
    >
      <svg ref={svg} aria-hidden className="absolute inset-0 h-full w-full">
        <g ref={camera} />
      </svg>

      {/* Short screens get smaller words, so they stay clear of the picture. */}
      <div
        aria-live="polite"
        className="absolute inset-x-0 top-0 px-6 pt-[max(1.75rem,calc(env(safe-area-inset-top)+0.75rem))] text-center"
      >
        {words > 0 ? (
          <div key={words}>
            <h1 className="rise-in text-[min(1.875rem,4.4vh)] font-bold leading-tight">
              {SCENES[words]!.title}
            </h1>
            <p className="rise-in mx-auto mt-1 max-w-[17rem] text-[min(0.9375rem,2.3vh)] leading-snug [animation-delay:90ms]">
              {SCENES[words]!.body}
            </p>
          </div>
        ) : (
          words === 0 && <h1 className="sr-only">SplitClub</h1>
        )}
      </div>

      {scene === 0 && (
        <button
          type="button"
          onClick={onSkip}
          className={cn(
            round,
            "absolute right-4 top-[max(0.75rem,env(safe-area-inset-top))] bg-white/60 px-4 text-sm",
          )}
        >
          Skip
        </button>
      )}
      {scene === 0 && words === 0 && (
        <div className="absolute inset-x-0 bottom-0 mx-auto max-w-sm px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
          <p className="rise-in mb-3 text-body font-semibold">{SCENES[0]!.body}</p>
          <div className="rise-in [animation-delay:120ms]">
            <Button block className="!min-h-14 !bg-ink !text-white" onClick={next}>
              Get started
            </Button>
          </div>
        </div>
      )}
      {scene > 0 && !going && (
        <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-sm items-center justify-between px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] animate-in fade-in duration-300">
          <button
            type="button"
            onClick={onSkip}
            className={cn(round, "min-w-24 text-sm", scene === LAST && "invisible")}
          >
            Skip
          </button>
          <div className="flex gap-1.5" role="img" aria-label={`Step ${scene} of ${LAST}`}>
            {SCENES.slice(1).map((s, n) => (
              <span
                key={s.title}
                className={cn(
                  "h-2 rounded-full bg-ink transition-[width,opacity] duration-300",
                  n === scene - 1 ? "w-7" : "w-2 opacity-30",
                )}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={next}
            aria-label={scene === LAST ? undefined : "Next"}
            className={cn(round, "h-14 min-w-24 gap-2 bg-ink px-5 text-white")}
          >
            {scene === LAST && "Start"}
            <ArrowRight className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}
