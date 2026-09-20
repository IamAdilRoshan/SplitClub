export type Dish = {
  id: string;
  name: string;
  price: number;
  portions: number;
  claims: (string | null)[];
  wholeTable?: boolean | undefined;
};

export type Bill = {
  code: string;
  restaurant: string;
  upi: string;
  hostName?: string | undefined;
  items: Dish[];
  createdAt: number;
  locked?: boolean | undefined;
};

export type Profile = {
  name: string;
  monthlyCap: number;
  upi?: string | undefined;
};

export const GST_RATE = 0.05;

const billKey = (code: string) => `splitclub:bill:${(code || "").trim().toUpperCase()}`;
const nameKey = (code: string) => `splitclub:name:${(code || "").trim().toUpperCase()}`;
const PROFILE_KEY = "splitclub:profile";

export function makeRoomCode() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const numbers = "23456789";
  let prefix = "";
  let suffix = "";
  for (let i = 0; i < 3; i++) {
    prefix += letters.charAt(Math.floor(Math.random() * letters.length));
    suffix += numbers.charAt(Math.floor(Math.random() * numbers.length));
  }
  return `${prefix}${suffix}`;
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

export function listBills(): Bill[] {
  if (typeof window === "undefined") return [];
  return Object.keys(localStorage)
    .filter((k) => k.startsWith("splitclub:bill:"))
    .map((k) => {
      try {
        return JSON.parse(localStorage.getItem(k) as string) as Bill;
      } catch {
        return null;
      }
    })
    .filter((b): b is Bill => !!b)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function getGuestName(code: string) {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(nameKey(code));
}

export function setGuestName(code: string, name: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(nameKey(code), name);
}

export function getProfile(): Profile {
  if (typeof window === "undefined") return { name: "", monthlyCap: 6000 };
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw)
      return { monthlyCap: 6000, name: "", ...(JSON.parse(raw) as Partial<Profile>) } as Profile;
  } catch {
    /* ignore */
  }
  return { name: "", monthlyCap: 6000 };
}

export function saveProfile(profile: Profile) {
  if (typeof window === "undefined") return;
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

/** Everyone seen on a bill: the host plus anyone who claimed a portion. */
export function participants(bill: Bill): string[] {
  const set = new Set<string>();
  if (bill.hostName) set.add(bill.hostName);
  for (const item of bill.items) {
    for (const claim of item.claims) if (claim) set.add(claim);
  }
  return [...set];
}

export function guestTotals(bill: Bill, name: string) {
  const people = participants(bill);
  const headCount = Math.max(people.length, 1);
  let subtotal = 0;
  for (const item of bill.items) {
    if (item.wholeTable) {
      if (people.includes(name)) subtotal += item.price / headCount;
      continue;
    }
    const slots = item.claims.length || 1;
    const mine = item.claims.filter((c) => c === name).length;
    subtotal += (item.price / slots) * mine;
  }
  const gst = subtotal * GST_RATE;
  return { subtotal, gst, total: subtotal + gst };
}

export type LedgerEntry = { person: string; amount: number; restaurant: string; code: string };

export function buildLedger(me: string) {
  const owedToMe: LedgerEntry[] = [];
  const iOwe: LedgerEntry[] = [];
  let monthSpend = 0;
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  if (!me) return { owedToMe, iOwe, monthSpend };

  for (const bill of listBills()) {
    const people = participants(bill);
    if (!people.includes(me)) continue;
    const mine = guestTotals(bill, me).total;
    if (bill.createdAt >= monthStart.getTime()) monthSpend += mine;

    if (bill.hostName === me) {
      for (const person of people) {
        if (person === me) continue;
        const amount = guestTotals(bill, person).total;
        if (amount > 0)
          owedToMe.push({ person, amount, restaurant: bill.restaurant, code: bill.code });
      }
    } else if (mine > 0) {
      iOwe.push({
        person: bill.hostName || "Host",
        amount: mine,
        restaurant: bill.restaurant,
        code: bill.code,
      });
    }
  }

  return { owedToMe, iOwe, monthSpend };
}

export const inr = (n: number) =>
  `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
