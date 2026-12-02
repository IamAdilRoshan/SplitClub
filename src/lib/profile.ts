import {
  addDoc,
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
  where,
} from "firebase/firestore";
import { Camera } from "@capacitor/camera";
import { firebase } from "./firebase";
import type { Expense, Profile } from "./types";

export const DEFAULT_BUDGET = 6000;

const profileRef = (uid: string) => doc(firebase().db, "users", uid);

export function watchProfile(uid: string, cb: (p: Profile | null) => void): () => void {
  return onSnapshot(
    profileRef(uid),
    (snap) => cb(snap.exists() ? (snap.data() as Profile) : null),
    () => cb(null),
  );
}

export async function saveProfile(uid: string, data: Partial<Profile>): Promise<void> {
  await setDoc(profileRef(uid), data, { merge: true });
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

/**
 * Take a username and save profile fields in one transaction, so two people can't grab the
 * same name at once. Releases the user's previous username. Rules enforce the same pairing.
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
    if (old && old !== handle) tx.delete(usernameRef(old));
    if (!lock.exists()) {
      const name = (data.displayName ?? me.data()?.["displayName"] ?? "") as string;
      tx.set(usernameRef(handle), { uid, name: name.slice(0, 40) });
    }
    tx.set(profileRef(uid), { ...data, username: handle }, { merge: true });
  });
}

/** Who owns a username, and the name they signed up with. Null if nobody has it. */
export async function findUsername(handle: string): Promise<{ uid: string; name: string } | null> {
  const snap = await getDoc(usernameRef(handle));
  if (!snap.exists()) return null;
  const d = snap.data();
  return { uid: d["uid"] as string, name: (d["name"] as string | undefined) || `@${handle}` };
}

/** Add (or with null, remove) a friend I added by hand. */
export async function setFriend(
  uid: string,
  key: string,
  friend: { name: string; uid?: string } | null,
): Promise<void> {
  await setDoc(profileRef(uid), { friends: { [key]: friend ?? deleteField() } }, { merge: true });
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
export function watchExpenses(uid: string, since: number, cb: (e: Expense[]) => void): () => void {
  const q = query(expensesCol(uid), where("createdAt", ">=", since), orderBy("createdAt", "desc"));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as Omit<Expense, "id">), id: d.id }))),
    () => cb([]),
  );
}

export async function addExpense(uid: string, amount: number, note: string): Promise<void> {
  await addDoc(expensesCol(uid), { amount, note, createdAt: Date.now() });
}

export async function deleteExpense(uid: string, id: string): Promise<void> {
  await deleteDoc(doc(expensesCol(uid), id));
}

/** Resize a picked photo to a ~160px square JPEG data URL. */
export async function avatarFromFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    return await avatarFromSrc(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Pick a photo in the Android app. The phone's own picker hands back a resized JPEG, so photos
 * the web view can't open itself (HEIC, very large camera files) still work. Null if cancelled.
 */
export async function pickAvatarNative(): Promise<string | null> {
  let results;
  try {
    ({ results } = await Camera.chooseFromGallery({
      limit: 1,
      quality: 85,
      targetWidth: 480,
      targetHeight: 480,
      correctOrientation: true,
      // The phone's crop screen: pinch to zoom and drag to frame the face.
      editable: "in-app",
    }));
  } catch (e) {
    if (/cancel/i.test(String(e))) return null;
    throw e;
  }
  const src = results[0]?.webPath;
  return src ? avatarFromSrc(src) : null;
}

/** Crop the middle square of an image to a ~160px JPEG data URL. */
async function avatarFromSrc(url: string): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Couldn't read that image. Try a JPEG or PNG photo."));
    el.src = url;
  });
  const size = 160;
  const side = Math.min(img.width, img.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Couldn't process that image.");
  ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
  return canvas.toDataURL("image/jpeg", 0.82);
}
