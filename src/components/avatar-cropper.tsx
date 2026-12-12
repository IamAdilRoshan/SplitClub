import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "./kit";

const VIEW = 260; // px, the round window on screen
const OUT = 256; // px, saved photo size

/**
 * Round crop for a profile photo: drag to move, pinch (or the slider) to zoom. What’s inside
 * the circle is exactly what’s saved.
 */
export function AvatarCropper({
  src,
  onCancel,
  onSave,
  saving,
}: {
  src: string;
  onCancel: () => void;
  onSave: (dataUrl: string) => void;
  saving: boolean;
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);

  useEffect(() => {
    const el = new Image();
    el.onload = () => {
      setImg(el);
      // Start centred, just covering the circle.
      const base = VIEW / Math.min(el.width, el.height);
      setPos({ x: (VIEW - el.width * base) / 2, y: (VIEW - el.height * base) / 2 });
    };
    el.onerror = () => setError(true);
    el.src = src;
  }, [src]);

  if (error)
    return <p className="text-sm text-destructive">Couldn’t open that photo. Try another one.</p>;
  if (!img)
    return <div className="mx-auto h-[260px] w-[260px] animate-pulse rounded-full bg-secondary" />;

  const base = VIEW / Math.min(img.width, img.height);
  const w = img.width * base * zoom;
  const h = img.height * base * zoom;
  // Keep the photo covering the whole circle.
  const clamp = (p: { x: number; y: number }, ww = w, hh = h) => ({
    x: Math.min(0, Math.max(VIEW - ww, p.x)),
    y: Math.min(0, Math.max(VIEW - hh, p.y)),
  });
  const zoomTo = (z: number) => {
    const nz = Math.min(4, Math.max(1, z));
    // Zoom around the centre of the circle.
    const cx = (VIEW / 2 - pos.x) / zoom;
    const cy = (VIEW / 2 - pos.y) / zoom;
    setZoom(nz);
    setPos(
      clamp(
        { x: VIEW / 2 - cx * nz, y: VIEW / 2 - cy * nz },
        img.width * base * nz,
        img.height * base * nz,
      ),
    );
  };

  const down = (e: PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    if (pts.length === 2)
      pinch.current = { dist: Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y), zoom };
  };
  const move = (e: PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    if (pts.length === 2 && pinch.current) {
      const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
      zoomTo((pinch.current.zoom * dist) / pinch.current.dist);
    } else if (pts.length === 1) {
      setPos((p) => clamp({ x: p.x + e.clientX - prev.x, y: p.y + e.clientY - prev.y }));
    }
  };
  const up = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };

  const save = () => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = OUT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const s = base * zoom; // screen px per image px
    ctx.drawImage(img, -pos.x / s, -pos.y / s, VIEW / s, VIEW / s, 0, 0, OUT, OUT);
    onSave(canvas.toDataURL("image/jpeg", 0.85));
  };

  return (
    <div className="space-y-5">
      <div
        className="relative mx-auto touch-none select-none overflow-hidden rounded-full bg-secondary"
        style={{ width: VIEW, height: VIEW }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <img
          src={src}
          alt=""
          draggable={false}
          className="pointer-events-none absolute max-w-none"
          style={{ left: pos.x, top: pos.y, width: w, height: h }}
        />
      </div>
      <label className="block">
        <span className="sr-only">Zoom</span>
        <input
          type="range"
          min={1}
          max={4}
          step={0.01}
          value={zoom}
          onChange={(e) => zoomTo(Number(e.target.value))}
          className="w-full accent-[var(--primary)]"
          aria-label="Zoom"
        />
      </label>
      <p className="text-center text-sm text-muted-foreground">
        Drag to move, pinch or slide to zoom.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={save} loading={saving}>
          Use photo
        </Button>
      </div>
    </div>
  );
}
