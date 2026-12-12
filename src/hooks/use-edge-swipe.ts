import { useRef, useState, type CSSProperties, type TouchEvent } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";

const EDGE = 28; // px from the left edge where a back swipe may start
const COMMIT = 90; // px of travel that counts as "go back"

/**
 * iOS-style back gesture: start a touch at the left edge, drag right, and the page follows
 * your finger; let go past COMMIT and it goes back. `fallback` is used when there’s no
 * history (e.g. the page was opened from a link). Pass undefined to switch it off.
 */
export function useEdgeSwipeBack(fallback: string | undefined) {
  const router = useRouter();
  const navigate = useNavigate();
  const start = useRef<{ x: number; y: number } | null>(null);
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState(false);

  if (!fallback) return { handlers: {}, style: undefined };

  const goBack = () => {
    if (router.history.canGoBack()) router.history.back();
    else void navigate({ to: fallback });
  };

  const handlers = {
    onTouchStart: (e: TouchEvent) => {
      const t = e.touches[0]!;
      start.current = t.clientX <= EDGE ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchMove: (e: TouchEvent) => {
      if (!start.current) return;
      const t = e.touches[0]!;
      const x = t.clientX - start.current.x;
      // A mostly vertical move is a scroll, not a back swipe.
      if (dx === 0 && Math.abs(t.clientY - start.current.y) > Math.abs(x)) {
        start.current = null;
        return;
      }
      setDx(Math.max(0, x));
    },
    onTouchEnd: () => {
      if (!start.current) return;
      start.current = null;
      if (dx > COMMIT) {
        setLeaving(true);
        setDx(window.innerWidth);
        setTimeout(goBack, 180);
      } else {
        setDx(0);
      }
    },
  };

  const style: CSSProperties | undefined =
    dx > 0
      ? {
          transform: `translateX(${dx}px)`,
          opacity: 1 - Math.min(dx / window.innerWidth, 1) * 0.5,
          transition:
            start.current && !leaving ? "none" : "transform 180ms ease-out, opacity 180ms",
        }
      : undefined;

  return { handlers, style };
}
