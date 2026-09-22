export type Dish = {
  id: string;
  name: string;
  price: number;
  portions: number;
  claims: (string | null)[];
  wholeTable?: boolean | undefined;
  lockedByHost?: boolean | undefined;
};

export type Bill = {
  code: string;
  restaurant: string;
  upi: string;
  hostName?: string | undefined;
  items: Dish[];
  createdAt: number;
  locked?: boolean | undefined;
  status?: "active" | "closed" | undefined;
  taxAmount?: number | undefined;
  taxRate?: number | undefined;
  serviceCharge?: number | undefined;
  tip?: number | undefined;
  paidStatus?: Record<string, boolean> | undefined;
};

export type Profile = {
  name: string;
  monthlyCap: number;
  upi?: string | undefined;
  avatarUrl?: string | undefined;
  defaultTipPercent?: number | undefined;
  roundingEnabled?: boolean | undefined;
  defaultSplitMode?: "itemized" | "equal" | undefined;
};

export const GST_RATE = 0;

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

export function deleteBill(code: string) {
  if (typeof window === "undefined") return;
  localStorage.removeItem(billKey(code));
  localStorage.removeItem(nameKey(code));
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

export function fractionSymbol(count: number): string {
  if (count <= 1) return "1/1";
  if (count === 2) return "½";
  if (count === 3) return "⅓";
  if (count === 4) return "¼";
  if (count === 5) return "⅕";
  return `1/${count}`;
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

export type ParticipantBreakdown = {
  name: string;
  subtotal: number;
  extraCharges: number;
  rawTotal: number;
  total: number; // rounded whole rupee final amount
  isPaid: boolean;
};

export type TableBreakdown = {
  foodSubtotal: number;
  taxAmount: number;
  serviceCharge: number;
  tip: number;
  totalExtra: number;
  grandTotal: number;
  roundedGrandTotal: number;
  participants: ParticipantBreakdown[];
  hostName: string;
  totalToCollect: number;
  totalCollected: number;
};

export function calculateTableBreakdown(bill: Bill): TableBreakdown {
  const people = participants(bill);
  const headCount = Math.max(people.length, 1);
  const host = bill.hostName || people[0] || "Host";

  // 1. Food Subtotal per person
  let foodSubtotal = 0;
  const subtotals: Record<string, number> = {};
  people.forEach((p) => (subtotals[p] = 0));

  for (const item of bill.items) {
    foodSubtotal += item.price;
    if (item.wholeTable) {
      const share = item.price / headCount;
      people.forEach((p) => {
        subtotals[p] = (subtotals[p] || 0) + share;
      });
      continue;
    }
    const claimants = item.claims.filter((c): c is string => Boolean(c));
    if (claimants.length > 0) {
      const pricePerClaimant = item.price / claimants.length;
      for (const claim of claimants) {
        subtotals[claim] = (subtotals[claim] || 0) + pricePerClaimant;
      }
    }
  }

  // 2. Extra Charges (Tax, Service Charge, Tip)
  let taxAmount = 0;
  if (bill.taxAmount !== undefined && bill.taxAmount !== null) {
    taxAmount = bill.taxAmount;
  } else if (bill.taxRate !== undefined && bill.taxRate !== null && bill.taxRate > 0) {
    taxAmount = foodSubtotal * (bill.taxRate / 100);
  } else {
    taxAmount = 0;
  }

  const serviceCharge = bill.serviceCharge || 0;
  const tip = bill.tip || 0;
  const totalExtra = taxAmount + serviceCharge + tip;
  const grandTotal = foodSubtotal + totalExtra;
  const roundedGrandTotal = Math.round(grandTotal);

  // Equal Tax / Extra Charges Share per active table member
  const equalExtraShare = headCount > 0 ? totalExtra / headCount : 0;

  // 3. Proportional Distribution with Equal Tax Share
  const nonHostBreakdowns: ParticipantBreakdown[] = [];
  let nonHostRoundedSum = 0;

  people.forEach((person) => {
    const isHost = person.toLowerCase() === host.toLowerCase();
    if (isHost) return;

    const sub = subtotals[person] || 0;
    const extra = equalExtraShare;
    const rawTotal = sub + extra;
    const isPaid = Boolean(bill.paidStatus?.[person]);
    const rounded = Math.round(rawTotal);

    nonHostRoundedSum += rounded;
    nonHostBreakdowns.push({
      name: person,
      subtotal: sub,
      extraCharges: extra,
      rawTotal,
      total: rounded,
      isPaid,
    });
  });

  // 4. Host gets remaining balance so exact table sum equals roundedGrandTotal
  const hostSub = subtotals[host] || 0;
  const hostExtra = equalExtraShare;
  const hostRawTotal = hostSub + hostExtra;
  const hostTotal = Math.max(0, roundedGrandTotal - nonHostRoundedSum);

  const hostBreakdown: ParticipantBreakdown = {
    name: host,
    subtotal: hostSub,
    extraCharges: hostExtra,
    rawTotal: hostRawTotal,
    total: hostTotal,
    isPaid: true,
  };

  const allBreakdowns = [hostBreakdown, ...nonHostBreakdowns];
  const totalToCollect = nonHostBreakdowns.reduce((sum, b) => sum + b.total, 0);
  const totalCollected = nonHostBreakdowns
    .filter((b) => b.isPaid)
    .reduce((sum, b) => sum + b.total, 0);

  return {
    foodSubtotal,
    taxAmount,
    serviceCharge,
    tip,
    totalExtra,
    grandTotal,
    roundedGrandTotal,
    participants: allBreakdowns,
    hostName: host,
    totalToCollect,
    totalCollected,
  };
}

export function guestTotals(bill: Bill, name: string) {
  const breakdown = calculateTableBreakdown(bill);
  const p = breakdown.participants.find((item) => item.name.toLowerCase() === name.toLowerCase());
  if (p) {
    return {
      subtotal: p.subtotal,
      extraCharges: p.extraCharges,
      gst: p.extraCharges,
      total: p.total,
      rawTotal: p.rawTotal,
      isPaid: p.isPaid,
    };
  }
  return { subtotal: 0, extraCharges: 0, gst: 0, total: 0, rawTotal: 0, isPaid: false };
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
