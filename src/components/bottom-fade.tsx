// [blur px, fully on below %, gone above %] measured from the bottom of the strip.
const BLUR_LAYERS = [
  [2, 72, 100],
  [5, 72, 92],
  [10, 70, 84],
] as const;

/**
 * Backdrop for floating bottom bars; put it first inside the fixed wrapper.
 * Progressive blur: stacked layers, each blurring harder and reaching less high,
 * so content goes soft gradually toward the bottom edge, then fades into the page.
 */
export function BottomFade() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[calc(100%+4rem)]"
    >
      {BLUR_LAYERS.map(([px, solid, clear]) => (
        <div
          key={px}
          className="absolute inset-0"
          style={{
            backdropFilter: `blur(${px}px)`,
            WebkitBackdropFilter: `blur(${px}px)`,
            maskImage: `linear-gradient(to top, #000 ${solid}%, transparent ${clear}%)`,
          }}
        />
      ))}
      {/*
       * Solid up to ~71% of the strip, so nothing half-readable sits beside the floating
       * glass; above that, a short blur-and-fade.
       */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(to top, var(--background) 72%, color-mix(in srgb, var(--background) 60%, transparent) 86%, transparent)",
        }}
      />
    </div>
  );
}
