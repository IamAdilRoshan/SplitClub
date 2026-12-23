/** Deleting my account: what goes, in the order the database rules allow. */
import { Capacitor } from "@capacitor/core";
import { FirebaseAuthentication } from "@capacitor-firebase/authentication";
import {
  deleteUser,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  browserPopupRedirectResolver,
  reauthenticateWithPopup,
  type User,
} from "firebase/auth";
import {
  clearIndexedDbPersistence,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  terminate,
  where,
  writeBatch,
} from "firebase/firestore";
import { clearDrafts } from "./draft";
import { forgetOutbox } from "./outbox";
import { firebase } from "./firebase";
import { saveLock } from "./lock";

/** True while an account is being removed, so nothing recreates the profile behind us. */
export let deletingAccount = false;

/**
 * Firebase only removes a sign-in that is fresh. Prove who they are before anything is
 * deleted, so a refusal can’t leave a half-deleted account.
 */
async function confirmIdentity(user: User) {
  const last = Date.parse(user.metadata.lastSignInTime ?? "");
  if (Date.now() - last < 4 * 60_000) return;
  if (!user.providerData.some((p) => p.providerId === "google.com"))
    throw new Error("For safety, sign out, sign in again, then delete your account.");
  if (!Capacitor.isNativePlatform()) {
    await reauthenticateWithPopup(user, new GoogleAuthProvider(), browserPopupRedirectResolver);
    return;
  }
  const { credential } = await FirebaseAuthentication.signInWithGoogle();
  if (!credential?.idToken) throw new Error("Google sign-in was cancelled.");
  await reauthenticateWithCredential(
    user,
    GoogleAuthProvider.credential(credential.idToken, credential.accessToken),
  );
}

/**
 * Removes my profile, username, expenses, avatar and the bills only I am on. Bills shared with
 * other people stay: they may still owe or be owed money on them.
 */
export async function deleteAccount(): Promise<void> {
  const { auth, db } = firebase();
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in first.");
  await confirmIdentity(user);
  deletingAccount = true;
  try {
    // Reading trips needs the newest rules, so it goes before anything is removed.
    const trips = await getDocs(
      query(collection(db, "trips"), where("memberIds", "array-contains", user.uid)),
    );
    // First delete on purpose: if the database rules refuse anything new, it fails here.
    await deleteDoc(doc(db, "avatars", user.uid));
    for (const name of ["friendRequests", "reminders"])
      for (const side of ["from", "to"]) {
        const mine = await getDocs(query(collection(db, name), where(side, "==", user.uid)));
        for (const r of mine.docs) await deleteDoc(r.ref);
      }
    const bills = await getDocs(
      query(collection(db, "bills"), where("memberIds", "array-contains", user.uid)),
    );
    for (const b of bills.docs) {
      const d = b.data();
      if (d["hostId"] === user.uid && (d["memberIds"] as string[]).length === 1)
        await deleteDoc(b.ref);
    }
    // A trip with others on it stays, like a shared bill.
    for (const t of trips.docs) {
      const d = t.data();
      if (d["hostId"] === user.uid && (d["memberIds"] as string[]).length === 1)
        await deleteDoc(t.ref);
    }
    const expenses = await getDocs(collection(db, "users", user.uid, "expenses"));
    for (let i = 0; i < expenses.docs.length; i += 400) {
      const batch = writeBatch(db);
      expenses.docs.slice(i, i + 400).forEach((e) => batch.delete(e.ref));
      await batch.commit();
    }
    // Profile and username go together; the rules check one against the other.
    const profile = doc(db, "users", user.uid);
    const handle = (await getDoc(profile)).data()?.["username"] as string | undefined;
    const last = writeBatch(db);
    if (handle) last.delete(doc(db, "usernames", handle));
    last.delete(profile);
    await last.commit();
    await deleteUser(user);
  } catch (e) {
    deletingAccount = false;
    throw e;
  }
  if (Capacitor.isNativePlatform()) await FirebaseAuthentication.signOut().catch(() => {});
  // Wipe the copy kept on this device, then start clean.
  await terminate(db)
    .then(() => clearIndexedDbPersistence(db))
    .catch(() => {});
  clearDrafts();
  forgetOutbox(user.uid);
  saveLock(false);
  window.location.replace("/");
}
