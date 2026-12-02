import { useRef, useState } from "react";
import { Button } from "./kit";
import { cn } from "@/lib/utils";

const KEY = "splitclub-welcomed";

const SLIDES = [
  {
    img: "/seal/hi.webp",
    title: "Split by what you ate",
    body: "No more dividing the whole bill equally. Everyone pays for their own plate.",
  },
  {
    img: "/seal/happy.webp",
    title: "Share a code, tick your dishes",
    body: "Friends join from their phone with a room code and pick what they had.",
  },
  {
    img: "/seal/rich.webp",
    title: "Get paid straight to UPI",
    body: "Each person pays you their exact share, and you can see who still owes.",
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
    // ignore
  }
}

/** Three swipeable slides with the seal. Native scroll-snap does the swiping. */
export function Welcome({ onDone }: { onDone: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const last = i === SLIDES.length - 1;

  const done = () => {
    markSeen();
    onDone();
  };
  const go = (n: number) =>
    track.current?.scrollTo({ left: n * track.current.clientWidth, behavior: "smooth" });

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
      <div className="flex justify-end px-5">
        <button
          type="button"
          onClick={done}
          className={cn(
            "h-9 rounded-full px-3 text-sm text-muted-foreground transition-opacity hover:text-foreground",
            last && "pointer-events-none opacity-0",
          )}
        >
          Skip
        </button>
      </div>

      <div
        ref={track}
        onScroll={(e) => {
          const el = e.currentTarget;
          setI(Math.round(el.scrollLeft / el.clientWidth));
        }}
        className="no-scrollbar flex flex-1 snap-x snap-mandatory overflow-x-auto"
      >
        {SLIDES.map((s, n) => (
          <section
            key={s.img}
            aria-hidden={n !== i}
            className="flex w-full shrink-0 snap-center flex-col items-center justify-center px-8 text-center"
          >
            <div className="relative isolate">
              {/* Soft sage halo behind the seal. */}
              <div
                aria-hidden
                className="absolute inset-0 -z-10 scale-125 rounded-full bg-[radial-gradient(closest-side,rgb(var(--glow)/0.22),transparent)]"
              />
              <img
                src={s.img}
                alt=""
                width={440}
                height={400}
                className="float h-auto w-60 select-none"
                draggable={false}
              />
            </div>
            <h1 className="mt-10 text-[26px] font-semibold leading-tight [text-wrap:balance]">
              {s.title}
            </h1>
            <p className="mt-3 max-w-xs text-muted-foreground">{s.body}</p>
          </section>
        ))}
      </div>

      <div className="px-5">
        <div className="mb-6 flex justify-center gap-1.5" aria-label={`Step ${i + 1} of 3`}>
          {SLIDES.map((s, n) => (
            <span
              key={s.img}
              className={cn(
                "h-1.5 rounded-full transition-all duration-300",
                n === i ? "w-6 bg-primary" : "w-1.5 bg-input",
              )}
            />
          ))}
        </div>
        <Button block onClick={() => (last ? done() : go(i + 1))}>
          {last ? "Get started" : "Next"}
        </Button>
      </div>
    </main>
  );
}
