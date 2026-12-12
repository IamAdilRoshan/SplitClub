import { Capacitor, registerPlugin } from "@capacitor/core";

/** A scanned UPI QR: `upi://pay?pa=shop@bank&pn=Shop&am=240.00…`. */
export type UpiTarget = {
  /** Payee UPI ID. */
  pa: string;
  /** Payee name, if the QR has one. */
  pn: string;
  /** Fixed amount printed in the QR, if any. Such QRs must be paid as they are. */
  am: number | null;
  params: URLSearchParams;
  /** The QR text exactly as scanned. */
  raw: string;
};

export type PayStatus = "success" | "failure" | "submitted" | "unknown";

/** Null if the text isn’t a UPI payment QR. */
export function parseUpiQr(text: string): UpiTarget | null {
  const s = text.trim();
  if (!/^upi:\/\/pay\?/i.test(s)) return null;
  const params = new URLSearchParams(s.slice(s.indexOf("?") + 1));
  const pa = params.get("pa")?.trim() ?? "";
  if (!/^[\w.-]{2,}@[\w.-]{2,}$/.test(pa)) return null;
  const am = parseFloat(params.get("am") ?? "");
  return { pa, pn: params.get("pn")?.trim() || pa, am: am > 0 ? am : null, params, raw: s };
}

/**
 * The link to pay. A QR with its own amount is passed on untouched (shop QRs can be signed, and
 * editing them breaks the payment); otherwise our amount is added.
 */
export function payLink(t: UpiTarget, amount: number, note: string): string {
  // Re-encoding could change the signed text, so a fixed-amount QR goes out byte for byte.
  if (t.am !== null) return t.raw;
  const p = new URLSearchParams(t.params);
  p.set("am", amount.toFixed(2));
  p.set("cu", "INR");
  if (!p.get("tn")) p.set("tn", note.slice(0, 50));
  return `upi://pay?${p.toString()}`;
}

/** "txnId=1&responseCode=00&Status=SUCCESS" → status and transaction id. Keys vary in case. */
export function readReceipt(response: string): { status: PayStatus; txnId: string } {
  const fields = new Map<string, string>();
  for (const part of response.split("&")) {
    const [k, ...v] = part.split("=");
    if (k) fields.set(k.trim().toLowerCase(), decodeURIComponent(v.join("=")).trim());
  }
  const raw = (fields.get("status") ?? "").toUpperCase();
  const status: PayStatus =
    raw === "SUCCESS"
      ? "success"
      : raw === "FAILURE" || raw === "FAILED"
        ? "failure"
        : raw === "SUBMITTED" || raw === "PENDING"
          ? "submitted"
          : "unknown";
  return { status, txnId: fields.get("txnid") ?? fields.get("txnref") ?? "" };
}

/** A payment started and not yet sorted out, kept so it’s asked about rather than repeated. */
export type PendingPay = { raw: string; amount: string; step: "confirm" | "paid" };
export const payKey = (uid: string | undefined) => `pay:${uid}`;

export type UpiApp = { id: string; name: string };

const Upi = registerPlugin<{
  pay(o: { uri: string }): Promise<{ response: string }>;
  apps(): Promise<{ apps: UpiApp[] }>;
  open(o: { id: string }): Promise<void>;
}>("Upi");

/**
 * A person’s UPI ID rather than a shop’s. Google Pay often refuses payments to these when
 * another app starts them ("exceeded the bank limit", even for ₹1), so we offer paying inside
 * the UPI app instead. Shops carry a merchant code (mc) other than 0000.
 */
export const isPersonal = (t: UpiTarget) => {
  const mc = t.params.get("mc") ?? "";
  return !mc || /^0+$/.test(mc);
};

/** UPI apps installed on the phone. Empty on the website. */
export async function upiApps(): Promise<UpiApp[]> {
  if (!Capacitor.isNativePlatform()) return [];
  return (await Upi.apps()).apps;
}

export const openUpiApp = (id: string) => Upi.open({ id });

/**
 * Open the UPI app picker. In the Android app the payment app’s receipt comes back; on the
 * website we can’t hear back, so the status is "unknown" and the user confirms it.
 */
export async function payUpi(uri: string): Promise<{ status: PayStatus; txnId: string }> {
  if (!Capacitor.isNativePlatform()) {
    window.location.href = uri;
    return { status: "unknown", txnId: "" };
  }
  const { response } = await Upi.pay({ uri });
  return readReceipt(response);
}
