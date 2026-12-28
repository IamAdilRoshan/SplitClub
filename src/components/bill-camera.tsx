import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Images, X, Zap, ZapOff } from "lucide-react";
import { toast } from "sonner";
import { openSheets } from "@/hooks/use-android-back";
import { useModalFocus } from "@/hooks/use-modal-focus";
import { cn } from "@/lib/utils";

/** Longest side of a chosen picture handed to the reader, to keep it light on memory. */
const MAX = 3200;

/** A frame or picture as a JPEG data URL. */
export function jpeg(source: HTMLVideoElement | ImageBitmap, w: number, h: number) {
  const scale = Math.min(1, MAX / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.92);
}

const round =
  "press flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/12 text-white";

/**
 * The app’s own bill camera. Always starts on the back camera, which the phone’s camera app
 * doesn’t promise. A photo from the gallery works too, and is the way on if the camera fails.
 */
export function BillCamera({
  onPhoto,
  onClose,
}: {
  onPhoto: (jpegDataUrl: string) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useModalFocus(true, box, onClose);
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [torch, setTorch] = useState(false);
  // Android takes the camera away in the background; this reopens it on return.
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    openSheets.push(onClose);
    return () => void openSheets.splice(openSheets.lastIndexOf(onClose), 1);
  }, [onClose]);

  useEffect(() => {
    const change = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
  }, []);

  useEffect(() => {
    if (!visible) return;
    let gone = false;
    let stream: MediaStream | undefined;
    setFailed(false);
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            // Small print needs all the pixels the camera will give.
            width: { ideal: 3840 },
            height: { ideal: 2160 },
          },
        });
        if (gone) return stream.getTracks().forEach((t) => t.stop());
        track.current = stream.getVideoTracks()[0] ?? null;
        const caps = track.current?.getCapabilities?.() as { torch?: boolean } | undefined;
        setHasTorch(Boolean(caps?.torch));
        video.current!.srcObject = stream;
      } catch {
        if (!gone) setFailed(true);
      }
    })();
    return () => {
      gone = true;
      stream?.getTracks().forEach((t) => t.stop());
      track.current = null;
      setReady(false);
      setTorch(false);
    };
  }, [visible]);

  const toggleTorch = () => {
    const on = !torch;
    track.current
      ?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] })
      .then(() => setTorch(on))
      .catch(() => setHasTorch(false));
  };

  const [busy, setBusy] = useState(false);
  const shoot = async () => {
    setBusy(true);
    video.current!.pause(); // holds the picture taken on screen
    try {
      // A real still (full sensor, refocused) reads faded print better than a video frame.
      const still = await createImageBitmap(await new ImageCapture(track.current!).takePhoto());
      onPhoto(jpeg(still, still.width, still.height));
    } catch {
      // Not every phone’s web view can take stills.
      const v = video.current!;
      onPhoto(jpeg(v, v.videoWidth, v.videoHeight));
    }
  };

  const fromGallery = async (file: File | undefined) => {
    if (!file) return;
    try {
      const picture = await createImageBitmap(file);
      onPhoto(jpeg(picture, picture.width, picture.height));
    } catch {
      toast.error("Couldn’t open that picture. Try another one.");
    }
  };

  const Torch = torch ? Zap : ZapOff;

  return createPortal(
    <div
      ref={box}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col outline-none bg-black text-white animate-in fade-in duration-200"
      role="dialog"
      aria-modal
      aria-label="Bill camera"
    >
      <div className="flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <button type="button" aria-label="Close camera" className={round} onClick={onClose}>
          <X className="h-5 w-5" />
        </button>
        <p role="status" className="text-sm font-semibold">
          {failed ? "Camera is off" : ready ? "Fit the whole bill in" : "Opening camera…"}
        </p>
        {hasTorch ? (
          <button
            type="button"
            aria-label="Flash light"
            aria-pressed={torch}
            className={cn(round, torch && "bg-white text-black")}
            onClick={toggleTorch}
          >
            <Torch className="h-5 w-5" />
          </button>
        ) : (
          <span className="w-12" />
        )}
      </div>

      <div className="relative min-h-0 flex-1">
        {failed ? (
          <p className="flex h-full items-center justify-center px-10 text-center text-sm">
            Allow the camera for SplitClub, or choose a photo of the bill.
          </p>
        ) : (
          // The whole frame shows, so what you see is what gets read.
          <video
            ref={video}
            autoPlay
            muted
            playsInline
            onLoadedMetadata={() => setReady(true)}
            className="h-full w-full object-contain"
          />
        )}
        {busy && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-white opacity-80 animate-out fade-out duration-150 fill-mode-forwards"
          />
        )}
        {!failed &&
          [
            "left-4 top-4 border-l-2 border-t-2",
            "right-4 top-4 border-r-2 border-t-2",
            "bottom-4 left-4 border-b-2 border-l-2",
            "bottom-4 right-4 border-b-2 border-r-2",
          ].map((corner) => (
            <span
              key={corner}
              aria-hidden
              className={cn("pointer-events-none absolute h-7 w-7 !border-[#b79bef]", corner)}
            />
          ))}
      </div>

      <div className="grid grid-cols-3 items-center px-6 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <label
          className={cn(round, "justify-self-start focus-within:ring-2 focus-within:ring-white")}
        >
          <Images className="h-5 w-5" />
          <input
            type="file"
            accept="image/*"
            aria-label="Choose a photo of the bill"
            className="sr-only"
            onChange={(e) => void fromGallery(e.target.files?.[0])}
          />
        </label>
        <button
          type="button"
          aria-label="Take photo"
          data-haptic="tap"
          disabled={!ready || failed || busy}
          onClick={() => void shoot()}
          className="group h-20 w-20 justify-self-center rounded-full border-4 border-white p-1 disabled:opacity-40"
        >
          {/* Like a real shutter: the ring stays, the button inside gives. */}
          <span className="block h-full w-full rounded-full bg-white transition-transform duration-[420ms] ease-[var(--spring)] group-active:scale-[0.86] group-active:duration-100" />
        </button>
      </div>
    </div>,
    document.body,
  );
}
