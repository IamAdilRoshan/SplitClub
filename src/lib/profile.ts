import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { Camera } from "@capacitor/camera";
import { toast } from "sonner";
import { firebase } from "./firebase";
import { queued } from "./queued";
import type { CategoryId } from "./categories";
import type { Expense, Profile } from "./types";

export const DEFAULT_BUDGET = 6000;

const profileRef = (uid: string) => doc(firebase().db, "users", uid);

const refused = () =>
  void toast.error("A change you made offline didn’t save. Check it and make it again.");

export function watchProfile(uid: string, cb: (p: Profile | null) => void): () => void {
  return onSnapshot(
    profileRef(uid),
    // So that "the server says there is none" arrives even after an empty local copy did.
    { includeMetadataChanges: true },
    (snap) => {
      if (snap.exists()) cb(snap.data() as Profile);
      // Only the server can say there is no profile: an empty cache (offline, first start)
      // would otherwise make a blank one that overwrites the real UPI ID and budget.
      else if (!snap.metadata.fromCache) cb(null);
    },
    () => {}, // a failed read says nothing about whether the profile exists
  );
}

export async function saveProfile(uid: string, data: Partial<Profile>): Promise<void> {
  await queued(setDoc(profileRef(uid), data, { merge: true }), refused);
}

export const HANDLE_RE = /^[a-z0-9_]{3,20}$/;
const usernameRef = (handle: string) => doc(firebase().db, "usernames", handle);

/** "Ravi Kumar!" → "ravi_kumar". A starting suggestion, not guaranteed free. */
export function suggestHandle(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 20);
}

/** True if nobody has the handle, or `uid` already owns it. */
export async function isHandleFree(handle: string, uid: string): Promise<boolean> {
  const snap = await getDoc(usernameRef(handle));
  return !snap.exists() || snap.data()["uid"] === uid;
}

export const HANDLE_CHANGES = 2;
const utcMonth = (d = new Date()) => d.getUTCFullYear() * 100 + d.getUTCMonth() + 1;

/** Username changes still allowed this calendar month. */
export function handleChangesLeft(p: Profile | null, now = new Date()): number {
  const used = p?.handleMonth === utcMonth(now) ? (p.handleCount ?? 0) : 0;
  return Math.max(0, HANDLE_CHANGES - used);
}

/**
 * Take a username and save profile fields in one transaction, so two people can’t grab the
 * same name at once. Releases the user’s previous username. Rules enforce the same pairing.
 */
export async function claimUsername(
  uid: string,
  handle: string,
  data: Partial<Profile>,
): Promise<void> {
  if (!HANDLE_RE.test(handle)) throw new Error("Use 3–20 letters, numbers or _.");
  const { db } = firebase();
  await runTransaction(db, async (tx) => {
    const lock = await tx.get(usernameRef(handle));
    if (lock.exists() && lock.data()["uid"] !== uid) throw new Error(`@${handle} is taken.`);
    const me = await tx.get(profileRef(uid));
    const old = me.data()?.["username"] as string | undefined;
    const changing = Boolean(old && old !== handle);
    const left = handleChangesLeft((me.data() as Profile | undefined) ?? null);
    if (changing && left === 0)
      throw new Error(`You can change your username ${HANDLE_CHANGES} times a month.`);
    if (changing) tx.delete(usernameRef(old!));
    if (!lock.exists()) {
      const name = (data.displayName ?? me.data()?.["displayName"] ?? "") as string;
      tx.set(usernameRef(handle), { uid, name: name.slice(0, 40) });
    }
    const counted = changing && { handleMonth: utcMonth(), handleCount: HANDLE_CHANGES - left + 1 };
    tx.set(profileRef(uid), { ...data, ...counted, username: handle }, { merge: true });
  });
}

/** Keep the name shown to people who add me in step with my profile. */
export async function syncHandleName(handle: string, name: string): Promise<void> {
  await updateDoc(usernameRef(handle), { name: name.trim().slice(0, 40) });
}

/** Who owns a username, and the name they signed up with. Null if nobody has it. */
export async function findUsername(handle: string): Promise<{ uid: string; name: string } | null> {
  const snap = await getDoc(usernameRef(handle));
  if (!snap.exists()) return null;
  const d = snap.data();
  return { uid: d["uid"] as string, name: (d["name"] as string | undefined) || handle };
}

/** Add (or with null, remove) a friend I added by hand. */
export async function setFriend(
  uid: string,
  key: string,
  friend: { name: string; uid?: string | undefined } | null,
): Promise<void> {
  await setDoc(profileRef(uid), { friends: { [key]: friend ?? deleteField() } }, { merge: true });
}

/** Hide a trip from my list, or show it again. */
export async function setTripHidden(uid: string, code: string, hidden: boolean): Promise<void> {
  await queued(
    setDoc(
      profileRef(uid),
      { hiddenTrips: { [code]: hidden ? true : deleteField() } },
      { merge: true },
    ),
    refused,
  );
}

/** Set (or with an empty string, remove) my private nickname for a friend. */
export async function setNickname(uid: string, friendKey: string, nickname: string): Promise<void> {
  const value = nickname.trim().slice(0, 30);
  await setDoc(
    profileRef(uid),
    { nicknames: { [friendKey]: value ? value : deleteField() } },
    { merge: true },
  );
}

const expensesCol = (uid: string) => collection(firebase().db, "users", uid, "expenses");

/** Personal spend (chai, auto…) since `since`, newest first. */
export function watchExpenses(
  uid: string,
  since: number,
  cb: (e: Expense[]) => void,
  onError: () => void,
): () => void {
  const q = query(expensesCol(uid), where("createdAt", ">=", since), orderBy("createdAt", "desc"));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as Omit<Expense, "id">), id: d.id }))),
    onError,
  );
}

export async function addExpense(uid: string, amount: number, note: string): Promise<string> {
  const ref = doc(expensesCol(uid));
  await queued(setDoc(ref, { amount, note, createdAt: Date.now() }), refused);
  return ref.id;
}

/** Payments from a statement. Their ids come from their contents, so none is added twice. */
export async function addImported(
  uid: string,
  rows: { id: string; date: number; amount: number; note: string }[],
): Promise<void> {
  // Queue every batch before waiting: one left unqueued would be lost if the app closed.
  const sent: Promise<void>[] = [];
  for (let i = 0; i < rows.length; i += 400) {
    const batch = writeBatch(firebase().db);
    for (const r of rows.slice(i, i + 400))
      batch.set(doc(expensesCol(uid), r.id), {
        amount: r.amount,
        note: r.note.slice(0, 80),
        createdAt: r.date,
      });
    sent.push(batch.commit());
  }
  await queued(Promise.all(sent), refused);
}

export async function removeExpenses(uid: string, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += 400) {
    const batch = writeBatch(firebase().db);
    for (const id of ids.slice(i, i + 400)) batch.delete(doc(expensesCol(uid), id));
    await batch.commit();
  }
}

/** Delete an expense and hand back the way to put it back, exactly as it was. */
export async function removeExpense(uid: string, id: string): Promise<() => Promise<void>> {
  const ref = doc(expensesCol(uid), id);
  const data = (await getDoc(ref)).data();
  await deleteDoc(ref);
  return async () => {
    if (data) await setDoc(ref, data);
  };
}

/** Fix an expense added wrong: its amount and what it was for. */
export async function updateExpense(
  uid: string,
  id: string,
  fix: { amount: number; note: string },
): Promise<void> {
  await queued(updateDoc(doc(expensesCol(uid), id), fix), refused);
}

/** Move an expense to another category, by hand. */
export async function setExpenseCategory(
  uid: string,
  id: string,
  category: CategoryId,
): Promise<void> {
  await updateDoc(doc(expensesCol(uid), id), { category });
}

export async function deleteExpense(uid: string, id: string): Promise<void> {
  await deleteDoc(doc(expensesCol(uid), id));
}

/**
 * Pick a photo in the Android app with the phone’s own picker. It hands back a resized JPEG, so
 * photos the web view can’t open itself (HEIC, huge camera files) still work. Returns a URL
 * the page can show, or null if cancelled. The round crop happens in AvatarCropper.
 */
export async function pickPhotoNative(): Promise<string | null> {
  try {
    const { results } = await Camera.chooseFromGallery({
      limit: 1,
      quality: 90,
      targetWidth: 1080,
      targetHeight: 1080,
      correctOrientation: true,
    });
    return results[0]?.webPath ?? null;
  } catch (e) {
    if (/cancel/i.test(String(e))) return null;
    throw e;
  }
}
