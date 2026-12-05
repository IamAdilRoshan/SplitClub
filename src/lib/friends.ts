/**
 * Friend requests. Profiles are private, so a request is its own small document both people can
 * see. Accepting puts each in the other's friend list: the receiver writes theirs at once, the
 * sender's app writes theirs when it sees the answer, then clears the request.
 */
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { firebase } from "./firebase";

export type FriendRequest = {
  from: string;
  to: string;
  fromName: string;
  /** Their username, checked by the rules. Missing from older app versions. */
  fromHandle?: string;
  createdAt: number;
  status?: "accepted";
  toName?: string;
};

/** Who's really asking: a name can be anything, a username can't be borrowed. */
export const requestFrom = (r: FriendRequest) =>
  r.fromHandle ? `@${r.fromHandle}` : "No username shown";

const requestRef = (from: string, to: string) =>
  doc(firebase().db, "friendRequests", `${from}_${to}`);

export function watchRequests(
  uid: string,
  cb: (incoming: FriendRequest[], outgoing: FriendRequest[]) => void,
): () => void {
  let incoming: FriendRequest[] = [];
  let outgoing: FriendRequest[] = [];
  const watch = (side: "from" | "to") =>
    onSnapshot(
      query(collection(firebase().db, "friendRequests"), where(side, "==", uid)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as FriendRequest);
        if (side === "to") incoming = list.filter((r) => !r.status);
        else outgoing = list;
        cb(incoming, outgoing);
      },
      () => cb(incoming, outgoing), // offline, or the new rules aren't live yet: show none
    );
  const stop = [watch("to"), watch("from")];
  return () => stop.forEach((s) => s());
}

export type Reminder = {
  from: string;
  to: string;
  fromName: string;
  amount: number;
  createdAt: number;
};

/** Reminders waiting for me. They show when the app is open; there is no push yet. */
export function watchReminders(uid: string, cb: (r: Reminder[]) => void): () => void {
  return onSnapshot(
    query(collection(firebase().db, "reminders"), where("to", "==", uid)),
    (snap) => cb(snap.docs.map((d) => d.data() as Reminder)),
    () => cb([]),
  );
}

/** One live reminder per pair: a new one replaces the old. Only friends can be reminded. */
export async function sendReminder(r: Omit<Reminder, "createdAt">): Promise<void> {
  await setDoc(doc(firebase().db, "reminders", `${r.from}_${r.to}`), {
    ...r,
    fromName: r.fromName.slice(0, 40),
    createdAt: Date.now(),
  });
}

export async function dismissReminder(r: Reminder): Promise<void> {
  await deleteDoc(doc(firebase().db, "reminders", `${r.from}_${r.to}`));
}

export async function sendRequest(
  from: string,
  fromName: string,
  to: string,
  toName: string,
  fromHandle?: string,
): Promise<void> {
  await setDoc(requestRef(from, to), {
    ...(fromHandle ? { fromHandle } : {}),
    from,
    to,
    fromName: fromName.slice(0, 40),
    toName: toName.slice(0, 40),
    createdAt: Date.now(),
  });
}

export async function acceptRequest(r: FriendRequest, myName: string): Promise<void> {
  const batch = writeBatch(firebase().db);
  batch.set(
    doc(firebase().db, "users", r.to),
    { friends: { [r.from]: { name: r.fromName, uid: r.from } } },
    { merge: true },
  );
  batch.update(requestRef(r.from, r.to), { status: "accepted", toName: myName.slice(0, 40) });
  await batch.commit();
}

/** Decline (theirs) or take back (mine). */
export async function dropRequest(r: FriendRequest): Promise<void> {
  await deleteDoc(requestRef(r.from, r.to));
}

/** They said yes to my request: add them to my list and clear it, in one go. */
export async function finishRequest(r: FriendRequest): Promise<void> {
  const batch = writeBatch(firebase().db);
  batch.set(
    doc(firebase().db, "users", r.from),
    { friends: { [r.to]: { name: r.toName ?? "Friend", uid: r.to } } },
    { merge: true },
  );
  batch.delete(requestRef(r.from, r.to));
  await batch.commit();
}
