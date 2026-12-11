import {
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocFromCache,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { firebase } from "./firebase";
import {
  arrived,
  dropQueued,
  onOutbox,
  patchQueued,
  putQueued,
  readOutbox,
  type Queued,
} from "./outbox";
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
  discount?: number;
  /** When the meal was, if not just now. */
  date?: number | undefined;
  /** File it under a trip I'm on. */
  trip?: string | undefined;
  /** Ids are made up here unless one is given (to refer to the item right after). */
  items: (Omit<Item, "id"> & { id?: string | undefined })[];
};

function newBill(code: string, hostId: string, input: NewBill): Bill {
  return {
    code,
    restaurant: input.restaurant,
    upi: input.upi,
    hostId,
    hostName: input.hostName,
    createdAt: input.date ?? Date.now(),
    status: "open",
    taxAmount: input.taxAmount,
    serviceCharge: input.serviceCharge,
    tip: input.tip,
    equalFees: input.equalFees,
    ...(input.discount ? { discount: input.discount } : {}),
    items: input.items.map((i) => ({ ...i, id: i.id ?? newId() })),
    members: { [hostId]: { name: input.hostName, joinedAt: Date.now(), claims: {} } },
    memberIds: [hostId],
    ...(input.trip ? { trip: input.trip } : {}),
  };
}

/** Create a bill under a fresh, unused room code. Returns the code. Needs signal. */
export async function createBill(hostId: string, input: NewBill): Promise<string> {
  const { db } = firebase();
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makeRoomCode();
    const ref = billRef(code);
    const created = await runTransaction(db, async (tx) => {
      if ((await tx.get(ref)).exists()) return false;
      tx.set(ref, newBill(code, hostId, input));
      return true;
    });
    if (created) return code;
  }
  throw new Error("Couldn't create a bill code. Please try again.");
}

/** A code no bill saved on this phone has. Works with no signal. */
async function unusedHereCode(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makeRoomCode();
    // Throws when the phone has never seen it, which is what we want.
    const seen = await getDocFromCache(billRef(code)).then(
      (s) => s.exists(),
      () => false,
    );
    if (!seen) return code;
  }
  throw new Error("Couldn't create a bill code. Please try again.");
}

/** Live bill. `cb(null)` means it doesn't exist (or was deleted). */
export function watchBill(
  code: string,
  cb: (bill: Bill | null) => void,
  onError: (e: Error) => void,
): () => void {
  return onSnapshot(
    billRef(code),
    // Without this, the server confirming "no such bill" never arrives after a saved "none".
    { includeMetadataChanges: true },
    (snap) => {
      // Not on this phone and no server to ask: that isn't the same as no such bill.
      if (!snap.exists() && snap.metadata.fromCache)
        return onError(new Error("Can't reach SplitClub. Check your connection and try again."));
      cb(snap.exists() && isSound(snap.data() as Bill) ? (snap.data() as Bill) : null);
    },
    onError,
  );
}

/** Live list of every bill the user hosts or joined. */
export function watchMyBills(
  uid: string,
  /** `unconfirmed`: nothing saved on this phone and the server hasn't answered yet. */
  cb: (bills: Bill[], unconfirmed: boolean) => void,
  onError: (e: Error) => void,
): () => void {
  const q = query(collection(firebase().db, "bills"), where("memberIds", "array-contains", uid));
  return onSnapshot(
    q,
    // So the server's "yes, really none" arrives after an empty local copy did.
    { includeMetadataChanges: true },
    (snap) =>
      cb(
        snap.docs
          .map((d) => d.data() as Bill)
          .filter(isSound)
          .sort((a, b) => b.createdAt - a.createdAt),
        snap.empty && snap.metadata.fromCache,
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
): Promise<{ code: string; byName: string[] }> {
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
  const byName = await addPeople(
    code,
    input.friends.flatMap((f, i) =>
      f.uid === hostId ? [] : [{ uid: f.uid, name: f.name, claims: {}, payer: i === input.paidBy }],
    ),
  );
  return { code, byName };
}

type Joiner = {
  uid: string | undefined;
  name: string;
  claims: Record<string, number>;
  payer?: boolean;
};

/** `joinPeople`, taking the bill back out if they can't be added: half of it would charge me. */
async function addPeople(code: string, people: Joiner[]): Promise<string[]> {
  try {
    return await joinPeople(code, people);
  } catch (e) {
    await deleteBill(code).catch(() => {});
    throw e;
  }
}

/**
 * Puts people on a bill I just made and closes it. The rules only take an account that has me in
 * its friend list, so anyone else goes on by name, like someone without a phone. Returns those.
 */
async function joinPeople(code: string, people: Joiner[]): Promise<string[]> {
  const ids = people.map((p) => p.uid ?? `offline_${newId()}`);
  const done = new Set<number>();
  const write = (which: number[], last: boolean) => {
    const update: Record<string, unknown> = {};
    for (const i of which) {
      const p = people[i]!;
      update[`members.${ids[i]}`] = {
        name: p.name,
        joinedAt: Date.now(),
        claims: p.claims,
        ...(ids[i] === p.uid ? {} : { offline: true }),
      };
    }
    if (which.length) update["memberIds"] = arrayUnion(...which.map((i) => ids[i]!));
    if (last) {
      update["status"] = "closed";
      const payer = people.findIndex((p) => p.payer);
      if (payer >= 0) update["paidBy"] = ids[payer];
    }
    return updateDoc(billRef(code), update);
  };
  const refused = (e: unknown) => {
    if ((e as { code?: string }).code !== "permission-denied") throw e;
  };
  const all = people.map((_, i) => i);
  try {
    await write(all, true);
    return [];
  } catch (e) {
    refused(e);
  }
  // Someone in the list was turned down, or there are too many at once: one account at a time.
  const byName: string[] = [];
  for (const i of all) {
    if (!people[i]!.uid) continue;
    try {
      await write([i], false);
      done.add(i);
    } catch (e) {
      refused(e);
      ids[i] = `offline_${newId()}`;
      byName.push(people[i]!.name);
    }
  }
  await write(
    all.filter((i) => !done.has(i)),
    true,
  );
  return byName;
}

/**
 * A typed trip expense: I paid it, and the people I choose share it equally. It's a one-item
 * bill with their ticks already on, so anyone wrongly added can simply untick it.
 *
 * Works with no signal: it's saved on the phone at once and sent when it can be. `sent` settles
 * when the server answers. If another phone already has the code, the rules refuse the write.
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
): Promise<{ code: string; sent: Promise<void> }> {
  const itemId = newId();
  const code = await unusedHereCode();
  const ref = billRef(code);
  // The rules only let a bill be created with its host alone, so the sharers are a second write.
  const made = setDoc(
    ref,
    newBill(code, hostId, {
      trip: input.trip,
      restaurant: input.note,
      upi: input.upi,
      hostName: input.hostName,
      taxAmount: 0,
      serviceCharge: 0,
      tip: 0,
      equalFees: 0,
      items: [{ id: itemId, name: input.note, price: input.amount, portions: 1 }],
    }),
  );
  const update: Record<string, unknown> = {};
  if (input.mine) update[`members.${hostId}.claims.${itemId}`] = 1;
  for (const f of input.others)
    update[`members.${f.uid}`] = { name: f.name, joinedAt: Date.now(), claims: { [itemId]: 1 } };
  if (input.others.length) update["memberIds"] = arrayUnion(...input.others.map((f) => f.uid));
  // Without its sharers it would charge the wrong people, so don't leave half of it behind.
  const filled = updateDoc(ref, update).catch(async (e: unknown) => {
    await deleteDoc(ref).catch(() => {});
    throw e;
  });
  putQueued(hostId, {
    code,
    trip: input.trip,
    note: input.note,
    amount: input.amount,
    sharers: [...(input.mine ? [hostId] : []), ...input.others.map((f) => f.uid)],
    at: Date.now(),
  });
  const sent = Promise.all([made, filled]).then(
    () => dropQueued(hostId, code),
    (e: unknown) => {
      patchQueued(hostId, code, { failed: true });
      throw e;
    },
  );
  return { code, sent };
}

/**
 * Watches every expense still noted as unsent, including ones from before the app was closed, and
 * settles each once the server has answered, whenever that is.
 */
export function watchOutbox(uid: string): () => void {
  const watching = new Map<string, () => void>();
  const answer = (q: Queued, bill: Bill | null) => {
    const result = arrived(bill, uid, q.trip);
    if (result === "sent") return dropQueued(uid, q.code);
    if (result === "half") void deleteBill(q.code).catch(() => {});
    patchQueued(uid, q.code, { failed: true });
  };
  const sync = () => {
    const open = readOutbox(uid).filter((q) => !q.failed);
    for (const [code, stop] of watching) {
      if (open.some((q) => q.code === code)) continue;
      stop();
      watching.delete(code);
    }
    for (const q of open) {
      if (watching.has(q.code)) continue;
      watching.set(
        q.code,
        onSnapshot(
          billRef(q.code),
          { includeMetadataChanges: true },
          (snap) => {
            // Only the server's word counts, with nothing of mine still on its way.
            if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
            answer(q, snap.exists() ? (snap.data() as Bill) : null);
          },
          () => {}, // signed out: stays noted for next time
        ),
      );
    }
  };
  const off = onOutbox(sync);
  sync();
  return () => {
    off();
    watching.forEach((stop) => stop());
  };
}

/**
 * Change a typed trip expense I added. The item keeps its id so ticks stay attached; only the
 * ticks of people I added or took out are touched.
 */
export async function updateTripExpense(
  bill: Bill,
  input: {
    note: string;
    amount: number;
    discount: number;
    sharers: { uid: string; name: string }[];
  },
): Promise<void> {
  const item = bill.items[0]!;
  const now = Date.now();
  const update: Record<string, unknown> = {
    restaurant: input.note,
    items: [{ ...item, name: input.note, price: input.amount }],
    discount: input.discount > 0 ? input.discount : deleteField(),
    editedAt: now,
  };
  const on = new Set(input.sharers.map((s) => s.uid));
  for (const id of bill.memberIds)
    if (!on.has(id) && bill.members[id]?.claims?.[item.id])
      update[`members.${id}.claims.${item.id}`] = deleteField();
  const joining: string[] = [];
  for (const s of input.sharers) {
    if (bill.members[s.uid]) update[`members.${s.uid}.claims.${item.id}`] = 1;
    else {
      update[`members.${s.uid}`] = { name: s.name, joinedAt: now, claims: { [item.id]: 1 } };
      joining.push(s.uid);
    }
  }
  if (joining.length) update["memberIds"] = arrayUnion(...joining);
  await updateDoc(billRef(bill.code), update);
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
): Promise<{ code: string; byName: string[] }> {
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
  const byName = await addPeople(code, [
    { uid: f.uid === hostId ? undefined : f.uid, name: f.name, claims: { [itemId]: 1 } },
  ]);
  return { code, byName };
}

// Host-only from here, enforced by firestore.rules.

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

export const addedByName = (names: string[]) =>
  `${names.join(", ")} added by name only. Send them a friend request so it shows in their app.`;
