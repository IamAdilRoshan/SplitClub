import {
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  updateDoc,
  where,
} from "firebase/firestore";
import { firebase } from "./firebase";
import { breakdown, isSound, makeRoomCode, newId, payerOf, portionsLeft } from "./split";
import type { Bill, BillStatus, Item } from "./types";

const billRef = (code: string) => doc(firebase().db, "bills", code.trim().toUpperCase());

export type NewBill = {
  restaurant: string;
  upi: string;
  hostName: string;
  taxAmount: number;
  serviceCharge: number;
  tip: number;
  equalFees: number;
  /** File it under a trip I'm on. */
  trip?: string | undefined;
  /** Ids are made up here unless one is given (to refer to the item right after). */
  items: (Omit<Item, "id"> & { id?: string | undefined })[];
};

/** Create a bill under a fresh, unused room code. Returns the code. */
export async function createBill(hostId: string, input: NewBill): Promise<string> {
  const { db } = firebase();
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makeRoomCode();
    const ref = billRef(code);
    const created = await runTransaction(db, async (tx) => {
      if ((await tx.get(ref)).exists()) return false;
      const bill: Bill = {
        code,
        restaurant: input.restaurant,
        upi: input.upi,
        hostId,
        hostName: input.hostName,
        createdAt: Date.now(),
        status: "open",
        taxAmount: input.taxAmount,
        serviceCharge: input.serviceCharge,
        tip: input.tip,
        equalFees: input.equalFees,
        items: input.items.map((i) => ({ ...i, id: i.id ?? newId() })),
        members: { [hostId]: { name: input.hostName, joinedAt: Date.now(), claims: {} } },
        memberIds: [hostId],
        ...(input.trip ? { trip: input.trip } : {}),
      };
      tx.set(ref, bill);
      return true;
    });
    if (created) return code;
  }
  throw new Error("Couldn't create a bill code. Please try again.");
}

export async function billExists(code: string): Promise<boolean> {
  return (await getDoc(billRef(code))).exists();
}

/** Live bill. `cb(null)` means it doesn't exist (or was deleted). */
export function watchBill(
  code: string,
  cb: (bill: Bill | null) => void,
  onError: (e: Error) => void,
): () => void {
  return onSnapshot(
    billRef(code),
    (snap) => cb(snap.exists() && isSound(snap.data() as Bill) ? (snap.data() as Bill) : null),
    onError,
  );
}

/** Live list of every bill the user hosts or joined. */
export function watchMyBills(
  uid: string,
  cb: (bills: Bill[]) => void,
  onError: (e: Error) => void,
): () => void {
  const q = query(collection(firebase().db, "bills"), where("memberIds", "array-contains", uid));
  return onSnapshot(
    q,
    (snap) =>
      cb(
        snap.docs
          .map((d) => d.data() as Bill)
          .filter(isSound)
          .sort((a, b) => b.createdAt - a.createdAt),
      ),
    onError,
  );
}

export async function joinBill(code: string, uid: string, name: string): Promise<void> {
  await updateDoc(billRef(code), {
    [`members.${uid}`]: { name, joinedAt: Date.now(), claims: {} },
    memberIds: arrayUnion(uid),
  });
}

export async function renameMember(code: string, uid: string, name: string): Promise<void> {
  await updateDoc(billRef(code), { [`members.${uid}.name`]: name });
}

/**
 * Set how many portions `memberId` has of an item (0 removes the claim).
 * Runs in a transaction so two people can't grab the last quarter at once.
 */
export async function setClaim(
  code: string,
  memberId: string,
  itemId: string,
  portions: number,
): Promise<void> {
  const { db } = firebase();
  const ref = billRef(code);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("This bill no longer exists.");
    const bill = snap.data() as Bill;
    if (bill.status !== "open") throw new Error("The host has locked this bill.");
    const item = bill.items.find((i) => i.id === itemId);
    if (!item) throw new Error("That item was removed.");
    if (portions > portionsLeft(bill, item, memberId)) {
      throw new Error("Someone just took the last piece.");
    }
    tx.update(ref, {
      [`members.${memberId}.claims.${itemId}`]: portions > 0 ? portions : deleteField(),
    });
  });
}

/** A guest telling the host they've paid (null takes it back). Only the host can confirm it. */
export async function setSaidPaid(code: string, uid: string, amount: number | null): Promise<void> {
  await updateDoc(billRef(code), { [`members.${uid}.saidPaid`]: amount ?? deleteField() });
}

/**
 * Quick split: one amount you paid, shared equally with friends (canteen, chai). Saved as a
 * closed bill with one whole-table item, so balances, Friends and Mark paid all work as usual.
 * Friends with an account see it in their app; others are added like people without a phone.
 */
export async function createQuickSplit(
  hostId: string,
  input: {
    note: string;
    upi: string;
    hostName: string;
    amount: number;
    friends: { uid?: string | undefined; name: string }[];
    /** Index into `friends` of who paid; omitted means you did. */
    paidBy?: number | undefined;
  },
): Promise<string> {
  const code = await createBill(hostId, {
    restaurant: input.note,
    upi: input.upi,
    hostName: input.hostName,
    taxAmount: 0,
    serviceCharge: 0,
    tip: 0,
    equalFees: 0,
    items: [{ name: input.note, price: input.amount, portions: 1, wholeTable: true }],
  });
  // Rules only let a bill be created with the host alone, so the friends go in a second write.
  const update: Record<string, unknown> = { status: "closed" };
  const ids: string[] = [];
  input.friends.forEach((f, i) => {
    if (f.uid === hostId) return;
    const id = f.uid ?? `offline_${newId()}`;
    ids.push(id);
    if (i === input.paidBy) update["paidBy"] = id;
    update[`members.${id}`] = {
      name: f.name,
      joinedAt: Date.now(),
      claims: {},
      ...(f.uid ? {} : { offline: true }),
    };
  });
  await updateDoc(billRef(code), { ...update, memberIds: arrayUnion(...ids) });
  return code;
}

/**
 * A typed trip expense: I paid it, and the people I choose share it equally. It's a one-item
 * bill with their ticks already on, so anyone wrongly added can simply untick it.
 */
export async function createTripExpense(
  hostId: string,
  input: {
    trip: string;
    note: string;
    amount: number;
    upi: string;
    hostName: string;
    /** I share it too. */
    mine: boolean;
    others: { uid: string; name: string }[];
  },
): Promise<string> {
  const itemId = newId();
  const code = await createBill(hostId, {
    trip: input.trip,
    restaurant: input.note,
    upi: input.upi,
    hostName: input.hostName,
    taxAmount: 0,
    serviceCharge: 0,
    tip: 0,
    equalFees: 0,
    items: [{ id: itemId, name: input.note, price: input.amount, portions: 1 }],
  });
  const update: Record<string, unknown> = {};
  if (input.mine) update[`members.${hostId}.claims.${itemId}`] = 1;
  for (const f of input.others)
    update[`members.${f.uid}`] = { name: f.name, joinedAt: Date.now(), claims: { [itemId]: 1 } };
  if (input.others.length) update["memberIds"] = arrayUnion(...input.others.map((f) => f.uid));
  // Without its sharers it would charge the wrong people, so don't leave half of it behind.
  await updateDoc(billRef(code), update).catch(async (e: unknown) => {
    await deleteDoc(billRef(code)).catch(() => {});
    throw e;
  });
  return code;
}

/** Live list of every bill filed under a trip. */
export function watchTripBills(
  trip: string,
  cb: (bills: Bill[]) => void,
  onError: (e: Error) => void,
): () => void {
  return onSnapshot(
    query(collection(firebase().db, "bills"), where("trip", "==", trip)),
    (snap) =>
      cb(
        snap.docs
          .map((d) => d.data() as Bill)
          .filter(isSound)
          .sort((a, b) => b.createdAt - a.createdAt),
      ),
    onError,
  );
}

/**
 * Money lent to one friend: they owe all of it back. Saved as a closed bill with one item that
 * only they had, so it shows up in Friends and balances like any other debt.
 */
export async function createLoan(
  hostId: string,
  input: {
    note: string;
    upi: string;
    hostName: string;
    amount: number;
    friend: { uid?: string | undefined; name: string };
  },
): Promise<string> {
  const itemId = newId();
  const code = await createBill(hostId, {
    restaurant: input.note,
    upi: input.upi,
    hostName: input.hostName,
    taxAmount: 0,
    serviceCharge: 0,
    tip: 0,
    equalFees: 0,
    items: [{ id: itemId, name: input.note, price: input.amount, portions: 1 }],
  });
  const f = input.friend;
  const id = f.uid && f.uid !== hostId ? f.uid : `offline_${newId()}`;
  await updateDoc(billRef(code), {
    status: "closed",
    [`members.${id}`]: {
      name: f.name,
      joinedAt: Date.now(),
      claims: { [itemId]: 1 },
      ...(f.uid ? {} : { offline: true }),
    },
    memberIds: arrayUnion(id),
  });
  return code;
}

// ---- Host-only actions (enforced by firestore.rules) ----

export async function setStatus(code: string, status: BillStatus): Promise<void> {
  await updateDoc(billRef(code), { status });
}

/**
 * Mark someone paid and freeze the amount they paid, so a late joiner or a changed pick
 * can't move a share that's already settled. Unmarking unfreezes it.
 */
export async function setPaid(
  code: string,
  memberId: string,
  paid: boolean,
  amount: number,
): Promise<void> {
  await updateDoc(billRef(code), {
    [`members.${memberId}.paid`]: paid,
    [`members.${memberId}.paidAmount`]: paid ? amount : deleteField(),
    [`members.${memberId}.saidPaid`]: deleteField(),
  });
}

/**
 * Say who paid at the counter: one person (the whole bill) or several with their amounts.
 * "Mark paid" ticks meant "paid the previous payer", so they're kept as that person's receipts.
 */
export async function setPayers(code: string, paid: Record<string, number>): Promise<void> {
  const { db } = firebase();
  const ref = billRef(code);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("This bill no longer exists.");
    const bill = snap.data() as Bill;
    const before = payerOf(bill);
    const ids = Object.keys(paid);
    const only = ids.length === 1 ? ids[0]! : null;
    if (only === before && !bill.payments) return;
    const update: Record<string, unknown> = {
      payments: only ? deleteField() : paid,
      paidBy: only && only !== bill.hostId ? only : deleteField(),
    };
    for (const p of breakdown(bill).people) {
      const m = bill.members[p.uid];
      if (!m) continue;
      if (m.saidPaid) update[`members.${p.uid}.saidPaid`] = deleteField();
      if (!m.paid || p.uid === before) continue;
      update[`members.${before}.got.${p.uid}`] =
        (bill.members[before]?.got?.[p.uid] ?? 0) + (m.paidAmount ?? p.total);
      update[`members.${p.uid}.paid`] = deleteField();
      update[`members.${p.uid}.paidAmount`] = deleteField();
    }
    tx.update(ref, update);
  });
}

/** The receiver's "Got it" (or the host's, for them). Checked again, so it can't count twice. */
export async function confirmReceived(
  code: string,
  t: { from: string; to: string; amount: number },
): Promise<void> {
  const { db } = firebase();
  const ref = billRef(code);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("This bill no longer exists.");
    const bill = snap.data() as Bill;
    const still = breakdown(bill).settle?.transfers.some(
      (x) => x.from === t.from && x.to === t.to && x.amount === t.amount,
    );
    if (!still) throw new Error("That payment changed. Check the list again.");
    tx.update(ref, {
      [`members.${t.to}.got.${t.from}`]: (bill.members[t.to]?.got?.[t.from] ?? 0) + t.amount,
    });
  });
}

export async function undoReceived(code: string, from: string, to: string): Promise<void> {
  await updateDoc(billRef(code), { [`members.${to}.got.${from}`]: deleteField() });
}

/** "I've paid" towards one receiver (null takes it back). */
export async function setSent(code: string, from: string, to: string, amount: number | null) {
  await updateDoc(billRef(code), { [`members.${from}.sent.${to}`]: amount ?? deleteField() });
}

export async function setMemberUpi(code: string, memberId: string, upi: string): Promise<void> {
  await updateDoc(billRef(code), { [`members.${memberId}.upi`]: upi });
}

export async function setItems(code: string, items: Item[]): Promise<void> {
  await updateDoc(billRef(code), { items });
}

export async function setRestaurant(code: string, restaurant: string): Promise<void> {
  await updateDoc(billRef(code), { restaurant });
}

/** Add someone without a phone; the host claims for them. */
export async function addOfflineMember(code: string, name: string): Promise<void> {
  const id = `offline_${newId()}`;
  await updateDoc(billRef(code), {
    [`members.${id}`]: { name, joinedAt: Date.now(), claims: {}, offline: true },
    memberIds: arrayUnion(id),
  });
}

export async function deleteBill(code: string): Promise<void> {
  await deleteDoc(billRef(code));
}
