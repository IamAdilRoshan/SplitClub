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

  // Lock background scrolling on body while modal is open
  useEffect(() => {
    const originalStyle = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalStyle;
    };
  }, []);

  // Reset pan & zoom when image source changes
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

  // Base scale fits the full image into the aperture (objectFit="contain" behavior)
  const baseScale = naturalSize
    ? Math.min(APERTURE_SIZE / naturalSize.width, APERTURE_SIZE / naturalSize.height)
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

      // Dark tactile background fill matching app canvas
      ctx.fillStyle = "#18191D";
      ctx.fillRect(0, 0, 400, 400);

      const curBaseScale = Math.min(
        APERTURE_SIZE / img.naturalWidth,
        APERTURE_SIZE / img.naturalHeight
      );
      const effectiveScale = curBaseScale * zoom;

      // Draw centered image on 400x400 output canvas based on scale and pan offsets
      const scaledWidth = img.naturalWidth * effectiveScale * (400 / APERTURE_SIZE);
      const scaledHeight = img.naturalHeight * effectiveScale * (400 / APERTURE_SIZE);

      const drawX = 200 - scaledWidth / 2 + pan.x * (400 / APERTURE_SIZE);
      const drawY = 200 - scaledHeight / 2 + pan.y * (400 / APERTURE_SIZE);

      ctx.drawImage(img, drawX, drawY, scaledWidth, scaledHeight);

      // Export as compressed WebP/JPEG blob (400x400)
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => {
            if (b) resolve(b);
            else reject(new Error("Canvas blob conversion failed."));
          },
          "image/jpeg",
          0.92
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
    <div className="fixed inset-0 z-50 h-[100dvh] overflow-hidden flex items-center justify-center bg-black/85 p-4 backdrop-blur-md animate-in fade-in duration-150">
      <div className="bento-card relative w-full max-w-md space-y-5 rounded-[28px] border border-white/10 bg-[#18191D] p-6 text-white shadow-2xl animate-in zoom-in-95 duration-150">
        <header className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <h2 className="text-lg font-bold text-white font-display">Frame &amp; Zoom Photo</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white disabled:opacity-50"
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
            className="relative h-64 w-64 overflow-hidden rounded-full border-4 border-[#CCFF00] bg-[#121316] shadow-lg shadow-[#CCFF00]/10 cursor-grab active:cursor-grabbing touch-none select-none flex items-center justify-center"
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

            {/* Subtle Overlay Guide Ring */}
            <div className="pointer-events-none absolute inset-0 rounded-full border border-white/20" />
          </div>

          <p className="text-[11px] text-zinc-400 font-medium text-center">
            Drag photo &amp; zoom down to 0.1x to fit full head &amp; shoulders in circle
          </p>
        </div>

        {/* Zoom Controls Slider */}
        <div className="space-y-2 rounded-2xl border border-zinc-800/80 p-3.5 bg-zinc-900/60">
          <div className="flex items-center justify-between text-xs text-zinc-400 font-medium">
            <span className="flex items-center gap-1.5">
              <ZoomOut className="h-3.5 w-3.5 text-[#CCFF00]" /> Zoom Level
            </span>
            <span className="font-mono text-[#CCFF00] font-bold">{zoom.toFixed(2)}x</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.1, Number((z - 0.1).toFixed(2))))}
              className="text-zinc-400 hover:text-[#CCFF00] p-1"
              title="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>

            <input
              type="range"
              min="0.1"
              max="3"
              step="0.02"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer rounded-lg bg-zinc-800 accent-[#CCFF00]"
            />

            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, Number((z + 0.1).toFixed(2))))}
              className="text-zinc-400 hover:text-[#CCFF00] p-1"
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
              className="text-zinc-400 hover:text-white text-xs ml-1"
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
            className="rounded-2xl border border-zinc-700 bg-zinc-800 py-3 text-xs font-bold text-zinc-300 hover:bg-zinc-700 transition disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleApply}
            disabled={saving}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#CCFF00] py-3 text-xs font-bold text-zinc-950 shadow-lg shadow-[#CCFF00]/15 hover:bg-[#b8e600] transition disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Saving Photo…
              </>
            ) : (
              <>
                <Check className="h-4 w-4 stroke-[2.5]" /> Save Photo
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
