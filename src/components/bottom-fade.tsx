/**
 * Backdrop for floating bottom bars; put it first inside the fixed wrapper. A short, light
 * fade: only enough that text passing under the bar doesn’t fight with it.
 */
export function BottomFade() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[calc(100%+1.25rem)]"
    >
      <div
        className="absolute inset-0 backdrop-blur-[3px]"
        style={{ maskImage: "linear-gradient(to top, #000 55%, transparent)" }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(to top, var(--background) 8%, color-mix(in srgb, var(--background) 70%, transparent) 55%, transparent)",
        }}
      />
    </div>
  );
}
