import { useState, useRef, useEffect } from "react";
import { Check, Loader2, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";

const APERTURE_SIZE = 240;

const createImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", (error) => reject(error));
    image.setAttribute("crossOrigin", "anonymous");
    image.src = url;
  });

export function AvatarCropModal({
  imageSrc,
  onCropSave,
  onClose,
}: {
  imageSrc: string;
  onCropSave: (blob: Blob) => Promise<void>;
  onClose: () => void;
}) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [saving, setSaving] = useState(false);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);

  const imageRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Reset pan when image changes
  useEffect(() => {
    setPan({ x: 0, y: 0 });
    setZoom(1);
    setNaturalSize(null);
  }, [imageSrc]);

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    if (e.currentTarget) {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    setIsDragging(false);
    if (e.currentTarget && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const baseScale = naturalSize
    ? Math.max(APERTURE_SIZE / naturalSize.width, APERTURE_SIZE / naturalSize.height)
    : 1;

  const handleApply = async () => {
    setSaving(true);
    try {
      const img = await createImage(imageSrc);

      const canvas = document.createElement("canvas");
      canvas.width = 400;
      canvas.height = 400;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        throw new Error("Could not initialize 2D canvas context.");
      }

      // Ensure white background to prevent black rendering artifacts
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 400, 400);

      // Crop calculation based on aperture viewport (240x240)
      const curBaseScale = Math.max(
        APERTURE_SIZE / img.naturalWidth,
        APERTURE_SIZE / img.naturalHeight
      );
      const effectiveScale = curBaseScale * zoom;

      const cropWidthInSource = APERTURE_SIZE / effectiveScale;
      const cropHeightInSource = APERTURE_SIZE / effectiveScale;
      const centerX = img.naturalWidth / 2 - pan.x / effectiveScale;
      const centerY = img.naturalHeight / 2 - pan.y / effectiveScale;

      let sx = Math.round(centerX - cropWidthInSource / 2);
      let sy = Math.round(centerY - cropHeightInSource / 2);
      let sw = Math.round(cropWidthInSource);
      let sh = Math.round(cropHeightInSource);

      // Clamp coordinates strictly within source image dimensions
      sx = Math.max(0, Math.min(sx, img.naturalWidth - 1));
      sy = Math.max(0, Math.min(sy, img.naturalHeight - 1));
      sw = Math.min(sw, img.naturalWidth - sx);
      sh = Math.min(sh, img.naturalHeight - sy);

      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 400, 400);

      // Convert to compressed JPEG blob (400x400, quality 0.88)
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => {
            if (b) resolve(b);
            else reject(new Error("Canvas blob conversion failed."));
          },
          "image/jpeg",
          0.88
        );
      });

      await onCropSave(blob);
    } catch (err) {
      console.error("Crop error:", err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md animate-in fade-in duration-200">
      <div className="glass-card relative w-full max-w-md space-y-5 rounded-2xl border border-neon/40 p-6 shadow-2xl animate-in zoom-in-95 duration-200">
        <header className="flex items-center justify-between border-b border-border/60 pb-3">
          <h2 className="text-lg font-bold text-foreground">Adjust Profile Photo</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-card hover:text-foreground disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        {/* Circular Mask Crop Viewport */}
        <div className="flex flex-col items-center space-y-4">
          <div
            ref={containerRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative h-64 w-64 overflow-hidden rounded-full border-4 border-neon/60 bg-neutral-900 shadow-neon cursor-grab active:cursor-grabbing touch-none select-none flex items-center justify-center"
          >
            <img
              ref={imageRef}
              src={imageSrc}
              alt="Crop target"
              draggable={false}
              crossOrigin="anonymous"
              onLoad={(e) => {
                const img = e.currentTarget;
                setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
              }}
              className="max-h-none max-w-none transition-transform duration-75 pointer-events-none"
              style={{
                width: naturalSize ? `${naturalSize.width * baseScale}px` : "auto",
                height: naturalSize ? `${naturalSize.height * baseScale}px` : "auto",
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              }}
            />

            {/* Subtle Overlay Guide Grid */}
            <div className="pointer-events-none absolute inset-0 rounded-full border border-white/20" />
          </div>

          <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
            <span>Drag photo to reposition inside circular mask</span>
          </p>
        </div>

        {/* Zoom Controls Slider */}
        <div className="space-y-2 rounded-xl border border-border p-3 bg-background/50">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
            <span className="flex items-center gap-1">
              <ZoomOut className="h-3.5 w-3.5 text-neon" /> Zoom
            </span>
            <span className="font-mono text-neon font-bold">{zoom.toFixed(1)}x</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, z - 0.2))}
              className="text-muted-foreground hover:text-neon"
              title="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>

            <input
              type="range"
              min="1"
              max="3"
              step="0.05"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer rounded-lg bg-muted accent-[var(--neon)]"
            />

            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, z + 0.2))}
              className="text-muted-foreground hover:text-neon"
              title="Zoom in"
            >
              <ZoomIn className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="text-muted-foreground hover:text-foreground text-xs ml-1"
              title="Reset position"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-xl border border-border bg-card py-3 text-xs font-semibold transition hover:border-neon/50 disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleApply}
            disabled={saving}
            className="flex items-center justify-center gap-2 rounded-xl bg-neon py-3 text-xs font-semibold text-neon-foreground shadow-neon transition hover:brightness-110 disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Compress &amp; Save…
              </>
            ) : (
              <>
                <Check className="h-4 w-4" /> Save &amp; Apply
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

