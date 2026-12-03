import { useRef, type ReactNode } from "react";

/**
 * A round picture with two sides. Swipe across it (or tap) and only the circle turns over in
 * 3D, following the direction of the swipe. `turns` counts half turns.
 */
export function FaceFlip({
  front,
  back,
  turns,
  onTurn,
  size = 128,
  label,
}: {
  front: ReactNode;
  back: ReactNode;
  turns: number;
  onTurn: (turns: number) => void;
  size?: number;
  label: string;
}) {
  const from = useRef<number | null>(null);
  const side = "absolute inset-0 overflow-hidden rounded-full bg-white ring-4 ring-[#101014]";
  return (
    <button
      type="button"
      aria-label={label}
      className="shrink-0 touch-pan-y select-none rounded-full [perspective:700px]"
      style={{ width: size, height: size }}
      onPointerDown={(e) => {
        from.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerUp={(e) => {
        const moved = from.current === null ? 0 : e.clientX - from.current;
        from.current = null;
        onTurn(turns + (moved < -24 ? -1 : 1));
      }}
      onPointerCancel={() => (from.current = null)}
      // Keyboard "click" has no pointer.
      onClick={(e) => e.detail === 0 && onTurn(turns + 1)}
    >
      <span
        className="relative block h-full w-full transition-transform duration-700 ease-[cubic-bezier(0.3,1.2,0.4,1)] [transform-style:preserve-3d]"
        style={{ transform: `rotateY(${turns * 180}deg)` }}
      >
        <span className={`${side} [backface-visibility:hidden]`}>{front}</span>
        <span className={`${side} [backface-visibility:hidden] [transform:rotateY(180deg)]`}>
          {back}
        </span>
      </span>
    </button>
  );
}
