import { Capacitor } from "@capacitor/core";
import { BarcodeFormat, BarcodeScanner } from "@capacitor-mlkit/barcode-scanning";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { TextRecognition } from "@capacitor-mlkit/text-recognition";
import { parseReceipt, paymentShot, rowsFromBoxes, type Box, type ReadBill } from "./receipt";

/** QR scanning uses Google’s on-phone scanner, so it’s only in the Android app. */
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
    // Some phones report Back as "Failed to scan code."
    if (/cancel|failed to scan/i.test(String(e))) return null;
    throw e;
  }
}

/**
 * Read a photo of a bill: its lines, and where each one sits on the photo. A payment
 * screenshot has no lines, but says who was paid and how much.
 */
export async function scanBill(jpegDataUrl: string): Promise<{
  bill: ReadBill;
  boxes: Box[];
  payment: ReturnType<typeof paymentShot>;
}> {
  // The reader only opens files, so the photo is written to the app’s cache first.
  const { uri: path } = await Filesystem.writeFile({
    path: "bill.jpg",
    data: jpegDataUrl.slice(jpegDataUrl.indexOf(",") + 1),
    directory: Directory.Cache,
  });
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
  const rows = rowsFromBoxes(boxes);
  const bill = parseReceipt(rows);
  return { bill, boxes, payment: paymentShot(rows, bill) };
}
