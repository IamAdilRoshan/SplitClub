import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
} from "firebase/firestore";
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
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Couldn't read that image."));
      el.src = url;
    });
    const size = 160;
    const side = Math.min(img.width, img.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Couldn't process that image.");
    ctx.drawImage(
      img,
      (img.width - side) / 2,
      (img.height - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size,
    );
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}
