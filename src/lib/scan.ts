import { Capacitor } from "@capacitor/core";
import { BarcodeFormat, BarcodeScanner } from "@capacitor-mlkit/barcode-scanning";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { TextRecognition } from "@capacitor-mlkit/text-recognition";
import { askQr } from "@/components/qr-camera";
import { parseReceipt, paymentShot, rowsFromBoxes, type Box, type ReadBill } from "./receipt";

/** The Android app uses Google’s scanners; the website needs a browser that gives it a camera. */
export const canScan = () =>
  Capacitor.isNativePlatform() ||
  (typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia));

/** Scan one QR code. Null if the user backs out. */
export async function scanQr(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return askQr();
  const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
  if (!available) {
    // First use on a phone: Google Play downloads the scanner in the background.
    await BarcodeScanner.installGoogleBarcodeScannerModule();
    throw new Error("Getting the scanner ready. Try again in a few seconds.");
  }
  try {
    const { barcodes } = await BarcodeScanner.scan({ formats: [BarcodeFormat.QrCode] });
    return barcodes[0]?.rawValue ?? null;
  } catch (e) {
    // Some phones report Back as "Failed to scan code."
    if (/cancel|failed to scan/i.test(String(e))) return null;
    throw e;
  }
}

/** The website’s reader. A fresh worker each time: it takes a lot of memory for an iPhone. */
async function readInBrowser(jpegDataUrl: string, onSetup: (on: boolean) => void) {
  const photo = await createImageBitmap(await (await fetch(jpegDataUrl)).blob());
  const worker = new Worker(new URL("./reader.worker.ts", import.meta.url), { type: "module" });
  try {
    return await new Promise<Box[]>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent) => {
        if ("setup" in data) onSetup(data.setup);
        else if (data.boxes) resolve(data.boxes);
        else reject(new Error(data.error));
      };
      worker.onerror = () =>
        reject(new Error("This browser couldn’t read the photo. Type the items instead."));
      worker.postMessage(photo, [photo]);
    });
  } finally {
    worker.terminate();
  }
}

/** The Android app’s reader: Google’s, on the phone. */
async function readInApp(jpegDataUrl: string): Promise<Box[]> {
  // The reader only opens files, so the photo is written to the app’s cache first.
  const { uri: path } = await Filesystem.writeFile({
    path: "bill.jpg",
    data: jpegDataUrl.slice(jpegDataUrl.indexOf(",") + 1),
    directory: Directory.Cache,
  });
  const { blocks } = await TextRecognition.processImage({ path });
  return blocks.flatMap((b) =>
    b.lines.flatMap((l) => {
      const r = l.boundingBox;
      if (!r) return [];
      // Corners run top-left, top-right, …: their slope tells how tilted the photo is.
      const [p0, p1] = l.cornerPoints ?? [];
      const angle = p0 && p1 && p1.x !== p0.x ? Math.atan2(p1.y - p0.y, p1.x - p0.x) : undefined;
      return [{ text: l.text, top: r.top, bottom: r.bottom, left: r.left, right: r.right, angle }];
    }),
  );
}

/**
 * Read a photo of a bill: its lines, and where each one sits on the photo. A payment
 * screenshot has no lines, but says who was paid and how much. `onSetup` says when the
 * website is fetching its reader, the first time.
 */
export async function scanBill(
  jpegDataUrl: string,
  onSetup: (on: boolean) => void = () => {},
): Promise<{
  bill: ReadBill;
  boxes: Box[];
  payment: ReturnType<typeof paymentShot>;
}> {
  const boxes = Capacitor.isNativePlatform()
    ? await readInApp(jpegDataUrl)
    : await readInBrowser(jpegDataUrl, onSetup);
  const rows = rowsFromBoxes(boxes);
  const bill = parseReceipt(rows);
  return { bill, boxes, payment: paymentShot(rows, bill) };
}
