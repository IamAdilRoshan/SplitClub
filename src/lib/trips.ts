/** Trip rooms. Expenses live in `bills` (see createTripExpense); this is who’s in the room. */
import {
  arrayRemove,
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
import { makeRoomCode } from "./split";
import type { Trip, TripMember } from "./types";

const tripRef = (code: string) => doc(firebase().db, "trips", code.trim().toUpperCase());

const entry = (name: string, upi: string): TripMember => ({
  name: name.trim().slice(0, 40) || "Friend",
  joinedAt: Date.now(),
  ...(upi ? { upi: upi.slice(0, 60) } : {}),
});

export async function createTrip(
  uid: string,
  name: string,
  me: { name: string; upi: string },
): Promise<string> {
  const { db } = firebase();
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makeRoomCode();
    const created = await runTransaction(db, async (tx) => {
      // Not a bill’s code either: one Join box takes both.
      if ((await tx.get(tripRef(code))).exists()) return false;
      if ((await tx.get(doc(db, "bills", code))).exists()) return false;
      const trip: Trip = {
        code,
        name: name.trim().slice(0, 40),
        hostId: uid,
        createdAt: Date.now(),
        members: { [uid]: entry(me.name, me.upi) },
        memberIds: [uid],
      };
      tx.set(tripRef(code), trip);
      return true;
    });
    if (created) return code;
  }
  throw new Error("Couldn’t create a trip code. Try again.");
}

export async function tripExists(code: string): Promise<boolean> {
  return (await getDoc(tripRef(code))).exists();
}

export function watchMyTrips(
  uid: string,
  cb: (trips: Trip[]) => void,
  onError: () => void,
): () => void {
  return onSnapshot(
    query(collection(firebase().db, "trips"), where("memberIds", "array-contains", uid)),
    (snap) => cb(snap.docs.map((d) => d.data() as Trip).sort((a, b) => b.createdAt - a.createdAt)),
    onError,
  );
}

export async function joinTrip(
  code: string,
  uid: string,
  me: { name: string; upi: string },
): Promise<void> {
  const { db } = firebase();
  // Checked first: writing the entry again would wipe what’s recorded as paid.
  await runTransaction(db, async (tx) => {
    const trip = (await tx.get(tripRef(code))).data() as Trip | undefined;
    if (!trip) throw new Error("This trip no longer exists.");
    if (trip.memberIds.includes(uid)) return;
    tx.update(tripRef(code), {
      [`members.${uid}`]: entry(me.name, me.upi),
      memberIds: arrayUnion(uid),
    });
  });
}

/** Put a friend on the trip. The rules allow it only if they have me in their friends too. */
export async function addTripFriend(
  code: string,
  uid: string,
  friend: { uid: string; name: string },
): Promise<void> {
  await updateDoc(tripRef(code), {
    [`members.${friend.uid}`]: { ...entry(friend.name, ""), addedBy: uid },
    memberIds: arrayUnion(friend.uid),
  });
}

/** The trip's maker gives it a new name (the rules allow no one else). */
export async function renameTrip(code: string, name: string): Promise<void> {
  await updateDoc(tripRef(code), { name: name.trim().slice(0, 40) });
}

/** Take myself off a trip, entry and all. Only when I'm on none of its expenses (leaveProblem). */
export async function leaveTrip(code: string, uid: string): Promise<void> {
  await updateDoc(tripRef(code), {
    [`members.${uid}`]: deleteField(),
    memberIds: arrayRemove(uid),
  });
}

/** The trip's maker, alone on it with no expenses, removes it. */
export async function deleteTrip(code: string): Promise<void> {
  await deleteDoc(tripRef(code));
}

export async function setTripUpi(code: string, uid: string, upi: string): Promise<void> {
  await updateDoc(tripRef(code), { [`members.${uid}.upi`]: upi.slice(0, 60) });
}

/** "I’ve paid" towards someone (null takes it back). Stored as the running total sent. */
export async function setTripSent(
  code: string,
  from: string,
  to: string,
  total: number | null,
): Promise<void> {
  await updateDoc(tripRef(code), { [`members.${from}.sent.${to}`]: total ?? deleteField() });
}

/** The receiver’s "Got it". `before` is the total they saw, so a double tap can’t count twice. */
export async function confirmTripReceived(
  code: string,
  from: string,
  to: string,
  amount: number,
  before: number,
): Promise<void> {
  const { db } = firebase();
  await runTransaction(db, async (tx) => {
    const trip = (await tx.get(tripRef(code))).data() as Trip | undefined;
    if ((trip?.members[to]?.got?.[from] ?? 0) !== before)
      throw new Error("That payment changed. Check the list again.");
    tx.update(tripRef(code), { [`members.${to}.got.${from}`]: before + amount });
  });
}

export type Received = { from: string; to: string; before: number; amount: number };

/**
 * Take back one "Got it": the total goes back to what it was before that tap, so money confirmed
 * earlier stays. Refused if the record has changed since.
 */
export async function undoTripReceived(code: string, r: Received): Promise<void> {
  const { db } = firebase();
  await runTransaction(db, async (tx) => {
    const trip = (await tx.get(tripRef(code))).data() as Trip | undefined;
    if ((trip?.members[r.to]?.got?.[r.from] ?? 0) !== r.before + r.amount)
      throw new Error("That payment changed. Check the list again.");
    tx.update(tripRef(code), { [`members.${r.to}.got.${r.from}`]: r.before || deleteField() });
  });
}
