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
};

export type Member = {
  name: string;
  joinedAt: number;
  /** Set by the host once the member has paid. */
  paid?: boolean;
  /** itemId → number of portions claimed. */
  claims?: Record<string, number>;
  /** Added by the host for someone without a phone at the table. */
  offline?: boolean;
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
  items: Item[];
  members: Record<string, Member>;
  memberIds: string[];
};

export type Profile = {
  displayName: string;
  upi: string;
  monthlyBudget: number;
  /** Small JPEG data URL (≈15 KB). Firebase Storage needs a paid plan, so it lives on the doc. */
  avatar?: string;
};

export type Expense = {
  id: string;
  amount: number;
  note: string;
  createdAt: number;
};
