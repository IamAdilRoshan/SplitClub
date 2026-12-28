import { useEffect, useRef, type RefObject } from "react";
import { haptic } from "@/lib/haptics";
import { finishes, tracker } from "@/lib/swipe";

/** Can a pull that starts here move the sheet? Not from scrolled content or its own gesture. */
function canPull(target: EventTarget | null, sheet: HTMLElement) {
  for (let el = target as HTMLElement | null; el; el = el.parentElement) {
    if (el.scrollTop > 0 || getComputedStyle(el).touchAction === "none") return false;
    if (el === sheet) return true;
  }
  return false;
}

/** Pull a bottom sheet down to close it: it follows the finger, then closes or springs back. */
export function useSheetDrag(
  open: boolean,
  box: RefObject<HTMLElement | null>,
  onClose: () => void,
) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    // Reopened while still sliding out from a pull.
    el.style.transform = "";
    let start: { x: number; y: number } | null = null;
    let pulled = -1; // −1 until the pull has begun
    let track = tracker();
    let timer = 0;

    const settle = () => {
      el.style.transition = "transform 250ms cubic-bezier(0.32, 0.72, 0, 1)";
      el.style.transform = "";
    };
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0]!;
      if (e.touches.length > 1) return void (pulled < 0 && (start = null));
      start = canPull(e.target, el) ? { x: t.clientX, y: t.clientY } : null;
      pulled = -1;
      track = tracker();
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const t = e.touches[0]!;
      const down = t.clientY - start.y;
      if (pulled < 0) {
        // Upwards is a scroll, sideways is something else’s.
        if (down <= 0 || Math.abs(t.clientX - start.x) >= down || !e.cancelable) {
          start = null;
          return;
        }
        el.getAnimations().forEach((a) => a.cancel());
        el.style.transition = "none";
      }
      e.preventDefault();
      pulled = Math.max(0, down);
      track.add(down, e.timeStamp);
      el.style.transform = `translateY(${pulled}px)`;
    };
    const onEnd = (e: TouchEvent) => {
      if (!start || pulled < 0) return;
      const far = Math.min(140, el.offsetHeight * 0.35);
      const done = e.type === "touchend" && finishes(pulled, track.velocity(e.timeStamp), far);
      start = null;
      pulled = -1;
      if (!done) return settle();
      haptic("tick");
      close.current();
      // Still open: the sheet refused to close. When it does close, this is cleared below.
      timer = window.setTimeout(settle, 80);
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    // Not passive: stopping the scroll is what lets the sheet follow the finger.
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    return () => {
      clearTimeout(timer);
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [open, box]);
}
