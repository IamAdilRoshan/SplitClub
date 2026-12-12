import { useModalFocus } from "@/hooks/use-modal-focus";
import { useCallback, useEffect, useLayoutEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import { openSheets } from "@/hooks/use-android-back";
import { canScan } from "@/lib/scan";
import { cn } from "@/lib/utils";

const KEY = "splitclub-toured";

// The seal walks a new member round Home: one pose, one thing lit up, two sentences.
const STEPS = [
  {
    art: "hi-live",
    target: null,
    title: "You’re in!",
    body: "Give me half a minute and you’ll know your way around.",
  },
  {
    art: "planning",
    target: '[data-tour="budget"]',
    title: "Your month",
    body: "What you have spent and what is left. Tap it for the details.",
  },
  {
    art: "goal-live",
    target: '[data-tour="start"]',
    title: "Start a bill here",
    body: `${canScan() ? "Scan it or type it" : "Type in the items"}, or join a friend’s with its code.`,
  },
  {
    art: "love",
    target: '[data-tour="owed"]',
    title: "Who owes whom",
    body: "Tap here to see each friend, then pay them or remind them.",
  },
  {
    art: "mine",
    target: 'button[aria-label="Scan or add"]',
    title: "The small things",
    body: "Note what you spent or split a total quickly.",
  },
];

function seen(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return true; // storage blocked: never show it on every visit
  }
}

/** Shown once per device, on the first visit to Home. */
export function Tour() {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [box, setBox] = useState<DOMRect | null>(null);
  const step = STEPS[i]!;
  const last = i === STEPS.length - 1;

  const done = useCallback(() => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // Storage blocked: it shows again next time.
    }
    setOpen(false);
    window.scrollTo(0, 0);
  }, []);

  // A moment’s wait, so Home has finished arriving before anything points at it.
  useEffect(() => {
    if (seen()) return;
    const t = setTimeout(() => setOpen(true), 900);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!open) return;
    openSheets.push(done); // Android back ends the tour instead of leaving the app
    return () => {
      const at = openSheets.lastIndexOf(done);
      if (at >= 0) openSheets.splice(at, 1);
    };
  }, [open, done]);

  const dialog = useRef<HTMLDivElement>(null);
  useModalFocus(open, dialog, done);

  useLayoutEffect(() => {
    if (!open) return;
    const el = step.target ? document.querySelector(step.target) : null;
    el?.scrollIntoView({ block: "nearest" });
    const measure = () => setBox(el?.getBoundingClientRect() ?? null);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open, step]);

  if (!open) return null;
  // An animated picture ignores the CSS motion setting, so pick the still one here.
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const art = still ? step.art.replace("-live", "") : step.art;
  // The card takes whichever half of the screen the lit thing is not in.
  const cardOnTop = !!box && box.top + box.height / 2 > window.innerHeight / 2;

  return createPortal(
    <div
      ref={dialog}
      tabIndex={-1}
      role="dialog"
      aria-modal
      aria-label="A quick tour"
      className="fixed inset-0 z-[60] touch-none outline-none"
    >
      <span
        aria-hidden
        className="absolute rounded-[28px] shadow-[0_0_0_200vmax_rgb(8_8_12/0.78)] ring-[3px] ring-[var(--c-lime)] transition-[top,left,width,height] duration-500 ease-[cubic-bezier(0.65,0,0.2,1)]"
        style={
          box
            ? {
                top: box.top - 6,
                left: box.left - 6,
                width: box.width + 12,
                height: box.height + 12,
              }
            : { top: "50%", left: "50%", width: 0, height: 0, opacity: 0.999 }
        }
      />
      <div
        className={cn(
          "absolute inset-x-4 mx-auto max-w-sm",
          !box
            ? "top-1/2 -translate-y-1/3"
            : cardOnTop
              ? "top-[max(7rem,calc(env(safe-area-inset-top)+6.5rem))]"
              : "bottom-[max(1rem,env(safe-area-inset-bottom))]",
        )}
      >
        <div className="relative rounded-[28px] bg-[var(--c-lav)] px-5 pb-4 pt-5 text-ink">
          <img
            key={step.art}
            src={`/seal/${art}.webp`}
            alt=""
            className="rise-in pointer-events-none absolute -top-[6.25rem] right-3 h-28 w-auto select-none"
            draggable={false}
          />
          <div key={i} className="rise-in" aria-live="polite">
            <h2 className="text-xl font-bold leading-tight">{step.title}</h2>
            <p className="mt-1 text-sm">{step.body}</p>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <span className="flex flex-1 gap-1.5" aria-label={`Step ${i + 1} of ${STEPS.length}`}>
              {STEPS.map((s, n) => (
                <span
                  key={s.art}
                  className={cn(
                    "h-2 rounded-full bg-ink transition-[width,opacity] duration-300",
                    n === i ? "w-6" : "w-2 opacity-30",
                  )}
                />
              ))}
            </span>
            {!last && (
              <button type="button" onClick={done} className="min-h-12 px-2 text-sm font-semibold">
                Skip
              </button>
            )}
            <button
              type="button"
              autoFocus
              onClick={() => (last ? done() : setI(i + 1))}
              className="press min-h-12 rounded-full bg-ink px-6 text-sm font-semibold text-white"
            >
              {last ? "Let’s go" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
