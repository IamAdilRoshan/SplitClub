import type { CategoryId } from "./categories";

export type Item = {
  id: string;
  name: string;
  price: number;
  /** 1 = shared equally by whoever claims it; >1 = that many slots (e.g. 4 quarters). */
  portions: number;
  /** Split across everyone at the table (water, starters for all…). */
  wholeTable?: boolean;
  /** Host pays for it alone. */
  hostOnly?: boolean;
  /** This item’s own GST %, when the bill prints a different rate for it (e.g. 18%). */
  taxRate?: number;
};

export type Member = {
  name: string;
  joinedAt: number;
  /** Set by the host once the member has paid. */
  paid?: boolean;
  /** What they paid, frozen when marked paid so later changes don’t move it. */
  paidAmount?: number;
  /** The amount the member says they paid, waiting for the host to confirm. */
  saidPaid?: number;
  /** itemId → number of portions claimed. */
  claims?: Record<string, number>;
  /** Added by the host for someone without a phone at the table. */
  offline?: boolean;
  /** Where to pay them, when they paid at the counter. The host’s own is `Bill.upi`. */
  upi?: string;
  /** Money they confirm they received: who sent it → rupees. */
  got?: Record<string, number>;
  /** Money they say they sent, awaiting "Got it": who to → rupees. */
  sent?: Record<string, number>;
};

export type BillStatus = "open" | "locked" | "closed";

export type Bill = {
  code: string;
  restaurant: string;
  upi: string;
  hostId: string;
  hostName: string;
  createdAt: number;
  status: BillStatus;
  taxAmount: number;
  serviceCharge: number;
  tip: number;
  /** Delivery, packaging and platform fees, split equally between everyone. */
  equalFees?: number;
  /** Rupees taken off the whole bill, shared in proportion to what each person owes. */
  discount?: number;
  /** When the person who added a trip expense last changed it. */
  editedAt?: number;
  items: Item[];
  members: Record<string, Member>;
  memberIds: string[];
  /** The one person who paid the bill, when it wasn’t the host. */
  paidBy?: string;
  /** What each of two or more people paid at the counter, in whole rupees. Replaces `paidBy`. */
  payments?: Record<string, number>;
  /** Code of the trip it belongs to. Its money is then netted with the rest of the trip. */
  trip?: string;
};

export type TripMember = {
  name: string;
  joinedAt: number;
  /** The friend who put them on the trip, when they didn’t join by themselves. */
  addedBy?: string;
  upi?: string;
  /** Trip money they confirm they received: who sent it → rupees, in total. */
  got?: Record<string, number>;
  /** Trip money they say they’ve sent, in total: who to → rupees. Above `got` means waiting. */
  sent?: Record<string, number>;
};

export type Trip = {
  code: string;
  name: string;
  hostId: string;
  createdAt: number;
  members: Record<string, TripMember>;
  memberIds: string[];
};

/** A trip with every bill filed under it, including ones I’m not part of. */
export type TripView = { trip: Trip; bills: Bill[] };

export type Profile = {
  displayName: string;
  upi: string;
  monthlyBudget: number;
  /** Unique handle, lowercase a–z 0–9 _, 3–20 chars. Missing until account setup is done. */
  username?: string;
  /** Month of the last username change (UTC, 202612) and how many were made in it. */
  handleMonth?: number;
  handleCount?: number;
  /** My private labels for friends, keyed by FriendBalance.key. Only I see these. */
  nicknames?: Record<string, string>;
  /** Trips I hid from my list, by code (see isHiddenTrip). */
  hiddenTrips?: Record<string, true>;
  /** Friends I added myself, keyed like FriendBalance.key (account id, or `n_<name>`). */
  friends?: Record<string, { name: string; uid?: string }>;
  /** Small JPEG data URL (≈15 KB). Firebase Storage needs a paid plan, so it lives on the doc. */
  avatar?: string;
};

export type Expense = {
  id: string;
  amount: number;
  note: string;
  createdAt: number;
  /** Picked by hand on the Money screen; without it the category is guessed from the note. */
  category?: CategoryId;
};
