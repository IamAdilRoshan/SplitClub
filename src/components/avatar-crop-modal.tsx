import { useState, useCallback, useEffect } from "react";
import Cropper, { type Area, type Point } from "react-easy-crop";
import { Check, Loader2, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";

export const createCroppedImageBlob = async (
  imageSrc: string,
  pixelCrop: { x: number; y: number; width: number; height: number }
): Promise<Blob> => {
  const image = new Image();
  image.crossOrigin = "anonymous";
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
    image.src = imageSrc;
  });

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2d context");

  // Set export dimensions to standard clean avatar size
  const targetSize = 400;
  canvas.width = targetSize;
  canvas.height = targetSize;

  ctx.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    targetSize,
    targetSize
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Canvas export failed"));
      },
      "image/jpeg",
      0.9
    );
  });
};

export function AvatarCropModal({
  imageSrc,
  onCropSave,
  onClose,
}: {
  imageSrc: string;
  onCropSave: (blob: Blob) => Promise<void>;
  onClose: () => void;
}) {
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [saving, setSaving] = useState(false);

  // Lock background scrolling on body while modal is open
  useEffect(() => {
    const originalStyle = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalStyle;
    };
  }, []);

  const onCropComplete = useCallback((_croppedArea: Area, croppedPixels: Area) => {
    setCroppedAreaPixels(croppedPixels);
  }, []);

  const handleApply = async () => {
    if (!croppedAreaPixels) return;
    setSaving(true);
    try {
      const blob = await createCroppedImageBlob(imageSrc, croppedAreaPixels);
      await onCropSave(blob);
    } catch (err) {
      console.error("Crop error:", err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md animate-in fade-in duration-150">
      <div className="bento-card relative w-full max-w-md space-y-4 rounded-[28px] border border-white/10 bg-[#18191D] p-6 text-white shadow-2xl animate-in zoom-in-95 duration-150">
        <header className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <h2 className="text-lg font-bold text-white font-display">Crop Profile Photo</h2>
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

        {/* Cropper Frame */}
        <div className="relative h-72 w-full overflow-hidden rounded-2xl bg-zinc-950 border border-white/10 shadow-inner">
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            aspect={1}
            cropShape="round"
            showGrid={false}
            minZoom={1}
            maxZoom={3}
            restrictPosition={true}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={onCropComplete}
          />
        </div>

        {/* Zoom Controls */}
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
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.1).toFixed(2))))}
              className="text-zinc-400 hover:text-[#CCFF00] p-1"
              title="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>

            <input
              type="range"
              min="1"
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
                setCrop({ x: 0, y: 0 });
              }}
              className="text-zinc-400 hover:text-white text-xs ml-1"
              title="Reset position"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="grid grid-cols-2 gap-3 pt-1">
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
            disabled={saving || !croppedAreaPixels}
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
