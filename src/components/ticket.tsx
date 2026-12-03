import type { ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";

/**
 * A bill as a paper receipt: a body, a perforated stub and a torn bottom edge. The notches
 * and teeth are cut with masks, so whatever is behind shows through in both themes.
 */
export function Ticket({
  tone = "pop-blue",
  children,
  stub,
  stubRef,
  torn,
  className,
  art,
  name,
}: {
  tone?: string;
  children: ReactNode;
  stub: ReactNode;
  stubRef?: Ref<HTMLDivElement>;
  /** The stub has been ripped off: the body shows its torn edge. */
  torn?: boolean;
  className?: string;
  /** Artwork breaking out of the card; kept outside the masks, which would clip it. */
  art?: ReactNode;
  /** View-transition name, so the card that was tapped grows into this one. */
  name?: string;
}) {
  return (
    <div
      className={cn("relative drop-shadow-[var(--lift-drop,0_0_0_transparent)]", className)}
      style={name ? { viewTransitionName: name } : undefined}
    >
      {art}
      <div className={cn("pop ticket-top !rounded-b-none !shadow-none", tone)}>{children}</div>
      {torn && <div className={cn("pop ticket-teeth !rounded-none !shadow-none", tone)} />}
      {/* Overlapped by a pixel, so no seam shows along the perforation. */}
      <div ref={stubRef} className="-mt-px">
        <div className={cn("pop ticket-stub relative !rounded-none !shadow-none", tone)}>
          <span
            aria-hidden
            className="absolute inset-x-5 top-0 border-t-2 border-dashed border-[#101014]/35"
          />
          {stub}
        </div>
        <div
          aria-hidden
          className={cn("pop ticket-teeth -mt-px !rounded-none !shadow-none", tone)}
        />
      </div>
    </div>
  );
}

/** Rip the stub off and let it fall. Resolves quickly even if the screen isn't being painted. */
export async function tear(stub: HTMLElement | null): Promise<void> {
  if (!stub || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const fall = stub.animate(
    [
      { transform: "none", opacity: 1 },
      { transform: "translate(4px, 16px) rotate(1.5deg)", opacity: 1, offset: 0.35 },
      { transform: "translate(56px, 55vh) rotate(17deg)", opacity: 0 },
    ],
    { duration: 600, easing: "cubic-bezier(0.55, 0, 0.8, 0.45)", fill: "forwards" },
  );
  await Promise.race([fall.finished, new Promise((r) => setTimeout(r, 800))]);
}
