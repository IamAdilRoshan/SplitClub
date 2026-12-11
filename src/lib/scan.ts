import { Capacitor } from "@capacitor/core";
import { BarcodeFormat, BarcodeScanner } from "@capacitor-mlkit/barcode-scanning";
import { Camera } from "@capacitor/camera";
import { TextRecognition } from "@capacitor-mlkit/text-recognition";
import { parseReceipt, rowsFromBoxes, type Box, type ReadBill } from "./receipt";

/** QR scanning uses Google's on-phone scanner, so it's only in the Android app. */
export const canScan = () => Capacitor.isNativePlatform();

/** Scan one QR code. Null if the user backs out. */
export async function scanQr(): Promise<string | null> {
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
    if (/cancel/i.test(String(e))) return null;
    throw e;
  }
}

/**
 * Take a photo of a printed bill and read its lines, with where each one sits on the photo.
 * Null if the user backs out.
 */
export async function scanBill(
  onPhoto?: (src: string) => void,
): Promise<{ bill: ReadBill; boxes: Box[] } | null> {
  let uri: string | undefined;
  try {
    ({ uri } = await Camera.takePhoto({ quality: 90, correctOrientation: true }));
  } catch (e) {
    if (/cancel/i.test(String(e))) return null;
    throw e;
  }
  if (!uri) return null;
  // The camera returns a bare file path; the reader only opens file:// or content:// links.
  const path = /^[a-z]+:\/\//i.test(uri) ? uri : `file://${uri}`;
  onPhoto?.(Capacitor.convertFileSrc(path));
  const { blocks } = await TextRecognition.processImage({ path });
  const boxes = blocks.flatMap((b) =>
    b.lines.flatMap((l) => {
      const r = l.boundingBox;
      if (!r) return [];
      // Corners run top-left, top-right, …: their slope tells how tilted the photo is.
      const [p0, p1] = l.cornerPoints ?? [];
      const angle = p0 && p1 && p1.x !== p0.x ? Math.atan2(p1.y - p0.y, p1.x - p0.x) : undefined;
      return [{ text: l.text, top: r.top, bottom: r.bottom, left: r.left, right: r.right, angle }];
    }),
  );
  return { bill: parseReceipt(rowsFromBoxes(boxes)), boxes };
}
