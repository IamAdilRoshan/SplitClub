import { Capacitor } from "@capacitor/core";
import { BarcodeFormat, BarcodeScanner } from "@capacitor-mlkit/barcode-scanning";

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
