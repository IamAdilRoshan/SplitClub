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
import { makeRoomCode, newId, portionsLeft } from "./split";
import type { Bill, BillStatus, Item } from "./types";

const billRef = (code: string) => doc(firebase().db, "bills", code.trim().toUpperCase());

export type NewBill = {
  restaurant: string;
  upi: string;
  hostName: string;
  taxAmount: number;
  serviceCharge: number;
  tip: number;
  items: Omit<Item, "id">[];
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
        items: input.items.map((i) => ({ ...i, id: newId() })),
        members: { [hostId]: { name: input.hostName, joinedAt: Date.now(), claims: {} } },
        memberIds: [hostId],
      };
      tx.set(ref, bill);
      return true;
    });
    if (created) return code;
  }
  throw new Error("Couldn't create a room code. Please try again.");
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
    (snap) => cb(snap.exists() ? (snap.data() as Bill) : null),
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
    (snap) => cb(snap.docs.map((d) => d.data() as Bill).sort((a, b) => b.createdAt - a.createdAt)),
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
      throw new Error("Someone just claimed the last portion.");
    }
    tx.update(ref, {
      [`members.${memberId}.claims.${itemId}`]: portions > 0 ? portions : deleteField(),
    });
  });
}

// ---- Host-only actions (enforced by firestore.rules) ----

export async function setStatus(code: string, status: BillStatus): Promise<void> {
  await updateDoc(billRef(code), { status });
}

export async function setPaid(code: string, memberId: string, paid: boolean): Promise<void> {
  await updateDoc(billRef(code), { [`members.${memberId}.paid`]: paid });
}

export async function setItems(code: string, items: Item[]): Promise<void> {
  await updateDoc(billRef(code), { items });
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
