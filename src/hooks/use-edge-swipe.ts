import { useEffect, useRef, useState, type CSSProperties, type TouchEvent } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { haptic } from "@/lib/haptics";
import { finishes, tracker } from "@/lib/swipe";

const EDGE = 28; // px from the left edge where a back swipe may start
const COMMIT = 90; // px of travel that counts as "go back"

/**
 * iOS-style back gesture: start a touch at the left edge, drag right, and the page follows
 * your finger; flick, or let go past COMMIT, and it goes back; otherwise it slides home.
 * `fallback` is used when there’s no history (e.g. the page was opened from a link). Pass
 * undefined to switch it off.
 */
export function useEdgeSwipeBack(fallback: string | undefined) {
  const router = useRouter();
  const navigate = useNavigate();
  const start = useRef<{ x: number; y: number } | null>(null);
  const track = useRef(tracker());
  const timer = useRef(0);
  const barShift = useRef(0);
  const [dx, setDx] = useState(0);
  const [phase, setPhase] = useState<"still" | "drag" | "release">("still");
  useEffect(() => () => clearTimeout(timer.current), []);

  if (!fallback) return { handlers: {}, style: undefined };

  const goBack = () => {
    if (router.history.canGoBack()) router.history.back();
    else void navigate({ to: fallback });
  };

  const release = (e: TouchEvent) => {
    if (!start.current) return;
    start.current = null;
    if (phase !== "drag") return;
    setPhase("release");
    if (e.type === "touchend" && finishes(dx, track.current.velocity(e.timeStamp), COMMIT)) {
      haptic("tick");
      setDx(window.innerWidth);
      timer.current = window.setTimeout(goBack, 180);
    } else {
      setDx(0);
      timer.current = window.setTimeout(() => setPhase("still"), 220);
    }
  };

  const handlers = {
    onTouchStart: (e: TouchEvent<HTMLElement>) => {
      const t = e.touches[0]!;
      if (phase !== "still" || e.touches.length > 1) return;
      start.current = t.clientX <= EDGE ? { x: t.clientX, y: t.clientY } : null;
      track.current = tracker();
      const page = e.currentTarget.querySelector("main")?.getBoundingClientRect();
      barShift.current = page ? page.bottom - window.innerHeight : 0;
    },
    onTouchMove: (e: TouchEvent) => {
      if (!start.current) return;
      const t = e.touches[0]!;
      const x = t.clientX - start.current.x;
      // A mostly vertical move is a scroll, not a back swipe.
      if (phase === "still" && Math.abs(t.clientY - start.current.y) > Math.abs(x)) {
        start.current = null;
        return;
      }
      track.current.add(x, e.timeStamp);
      setPhase("drag");
      setDx(Math.max(0, x));
    },
    onTouchEnd: release,
    onTouchCancel: release,
  };

  const style =
    phase === "still"
      ? undefined
      : ({
          transform: `translateX(${dx}px)`,
          opacity: 1 - Math.min(dx / window.innerWidth, 1) * 0.5,
          transition:
            phase === "drag"
              ? "none"
              : "transform 200ms cubic-bezier(0.32, 0.72, 0, 1), opacity 200ms",
          // A moved page becomes what its fixed bars are fixed to; this keeps them in place.
          "--bar-shift": `${barShift.current}px`,
        } as CSSProperties);

  return { handlers, style };
}
