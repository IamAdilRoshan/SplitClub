export type Dish = {
  id: string;
  name: string;
  price: number;
  portions: number;
  claims: (string | null)[];
};

export type Bill = {
  code: string;
  restaurant: string;
  upi: string;
  hostName?: string | undefined;
  items: Dish[];
  createdAt: number;
};

export const GST_RATE = 0.05;

const billKey = (code: string) => `splitclub:bill:${code}`;
const nameKey = (code: string) => `splitclub:name:${code}`;

export function makeRoomCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function saveBill(bill: Bill) {
  if (typeof window === "undefined") return;
  localStorage.setItem(billKey(bill.code), JSON.stringify(bill));
}

export function loadBill(code: string): Bill | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(billKey(code));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Bill;
  } catch {
    return null;
  }
}

export function getGuestName(code: string) {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(nameKey(code));
}

export function setGuestName(code: string, name: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(nameKey(code), name);
}

export function guestTotals(bill: Bill, name: string) {
  let subtotal = 0;
  for (const item of bill.items) {
    const slots = item.claims.length || 1;
    const mine = item.claims.filter((c) => c === name).length;
    subtotal += (item.price / slots) * mine;
  }
  const gst = subtotal * GST_RATE;
  return { subtotal, gst, total: subtotal + gst };
}

export const inr = (n: number) =>
  `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
