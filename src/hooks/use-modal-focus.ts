import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Keyboard focus for an overlay: it moves in, Tab stays in, Escape closes, and it goes back
 * to where it was. Not a <dialog>: that would sit above the toasts that report errors.
 */
export function useModalFocus(
  open: boolean,
  box: RefObject<HTMLElement | null>,
  onClose: () => void,
) {
  const close = useRef(onClose);
  close.current = onClose;
  // Read while rendering: an autoFocus field inside has taken focus by the time effects run.
  const opener = useRef<HTMLElement | null>(null);
  const was = useRef(false);
  if (open && !was.current && typeof document !== "undefined")
    opener.current = document.activeElement as HTMLElement | null;
  was.current = open;
  useEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    const back = opener.current;
    // A field inside may already have taken focus.
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close.current();
      if (e.key !== "Tab") return;
      const all = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const at = all.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? (at <= 0 ? all.length - 1 : -1) : at === all.length - 1 ? 0 : -1;
      if (next < 0 && at >= 0) return;
      e.preventDefault();
      all.at(at < 0 ? 0 : next)?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (back?.isConnected) back.focus({ preventScroll: true });
    };
  }, [open, box]);
}
