import { errorText } from "@/lib/errors";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  linkWithCredential,
  browserPopupRedirectResolver,
  linkWithPopup,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInAnonymously,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPopup,
  signOut as fbSignOut,
  type User,
} from "firebase/auth";
import { FirebaseError } from "firebase/app";
import { Capacitor } from "@capacitor/core";
import { FirebaseAuthentication } from "@capacitor-firebase/authentication";
import { firebase, isFirebaseConfigured, useEmulators, rememberMember } from "@/lib/firebase";
import { deletingAccount } from "@/lib/account";
import { clearDrafts, saveDraft } from "@/lib/draft";
import { clearIndexedDbPersistence, terminate, waitForPendingWrites } from "firebase/firestore";
import { forgetOutbox } from "@/lib/outbox";
import { saveLock } from "@/lib/lock";
import { codeOf } from "@/lib/avatar";
import { publishFace } from "@/lib/faces";
import { DEFAULT_BUDGET, saveProfile, syncHandleName, watchProfile } from "@/lib/profile";
import type { Profile } from "@/lib/types";

const EMAIL_KEY = "splitclub:signin-email";

type AuthState = {
  /** Firebase user. Guests who joined a bill are anonymous users. */
  user: User | null;
  /** True for a real account (Google / email), false for anonymous guests. */
  isMember: boolean;
  profile: Profile | null;
  loading: boolean;
  configured: boolean;
  signInWithGoogle: () => Promise<void>;
  sendEmailLink: (email: string) => Promise<void>;
  /** Make sure there is at least an anonymous user (for guests joining a bill). */
  ensureUser: () => Promise<User>;
  updateProfile: (data: Partial<Profile>) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(isFirebaseConfigured);

  // Auth state + finishing an email sign-in link.
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const { auth } = firebase();

    if (isSignInWithEmailLink(auth, window.location.href)) {
      const email =
        window.localStorage.getItem(EMAIL_KEY) ??
        window.prompt("Confirm your email to finish signing in") ??
        "";
      if (email) {
        const href = window.location.href;
        const current = auth.currentUser;
        const finish = current?.isAnonymous
          ? linkWithCredential(current, EmailAuthProvider.credentialWithLink(email, href)).catch(
              () => signInWithEmailLink(auth, email, href),
            )
          : signInWithEmailLink(auth, email, href);
        void finish
          .catch((e: unknown) => console.warn("Email link sign-in failed", e))
          .finally(() => {
            window.localStorage.removeItem(EMAIL_KEY);
            window.history.replaceState(null, "", window.location.pathname);
          });
      }
    }

    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      rememberMember(Boolean(u && !u.isAnonymous));
      if (u && !u.isAnonymous) {
        window.localStorage.removeItem(EMAIL_KEY);
        saveDraft("signin", null);
      }
      if (!u) setProfile(null);
      setLoading(false);
    });
  }, []);

  // Live profile for signed-in members; create it on first sign-in.
  useEffect(() => {
    if (!user || user.isAnonymous) return;
    let created = false;
    let shared = false;
    let named = false;
    return watchProfile(user.uid, (p) => {
      if (p) {
        setProfile(p);
        // Older username records have no name, so people adding me saw "@handle".
        if (p.username && p.displayName && !named) {
          named = true;
          void syncHandleName(p.username, p.displayName).catch(() => {});
        }
        // An avatar saved before avatars were shared (or while offline) goes up now.
        const look = codeOf(p.avatar);
        if (look && !shared) {
          shared = true;
          void publishFace(user.uid, { look }).catch(() => {});
        }
      } else if (!created && !deletingAccount) {
        created = true;
        const fresh: Profile = {
          displayName: user.displayName ?? user.email?.split("@")[0] ?? "",
          upi: "",
          monthlyBudget: DEFAULT_BUDGET,
        };
        setProfile(fresh);
        void saveProfile(user.uid, fresh);
      }
    });
  }, [user]);

  const signInWithGoogle = useCallback(async () => {
    const { auth } = firebase();
    const current = auth.currentUser;
    // Google blocks its sign-in popup inside apps, so the Android app signs in natively and
    // hands the token to the web SDK.
    if (Capacitor.isNativePlatform()) {
      const { credential } = await FirebaseAuthentication.signInWithGoogle();
      if (!credential?.idToken) throw new Error("Google sign-in was cancelled.");
      const cred = GoogleAuthProvider.credential(credential.idToken, credential.accessToken);
      if (current?.isAnonymous) {
        // Keep the guest’s bills; if this Google account already exists, just sign in to it.
        await linkWithCredential(current, cred).catch(() => signInWithCredential(auth, cred));
        return;
      }
      await signInWithCredential(auth, cred);
      return;
    }
    const provider = new GoogleAuthProvider();
    if (current?.isAnonymous) {
      // Keep the guest’s bills by upgrading the anonymous account.
      try {
        await linkWithPopup(current, provider, browserPopupRedirectResolver);
        return;
      } catch (e) {
        const cred = e instanceof FirebaseError ? GoogleAuthProvider.credentialFromError(e) : null;
        if (cred) {
          await signInWithCredential(auth, cred);
          return;
        }
        throw e;
      }
    }
    await signInWithPopup(auth, provider, browserPopupRedirectResolver);
  }, []);

  const sendEmailLink = useCallback(async (email: string) => {
    const { auth } = firebase();
    await sendSignInLinkToEmail(auth, email, {
      url: `${window.location.origin}/`,
      handleCodeInApp: true,
    });
    window.localStorage.setItem(EMAIL_KEY, email);
  }, []);

  const ensureUser = useCallback(async () => {
    const { auth } = firebase();
    if (auth.currentUser) return auth.currentUser;
    return (await signInAnonymously(auth)).user;
  }, []);

  const updateProfile = useCallback(
    async (data: Partial<Profile>) => {
      if (!user) throw new Error("Sign in first.");
      await saveProfile(user.uid, data);
    },
    [user],
  );

  const signOut = useCallback(async () => {
    const { auth, db } = firebase();
    const uid = auth.currentUser?.uid;
    // Nothing still waiting to be sent? Then this phone’s copy of the account can go too.
    const sent = await Promise.race([
      waitForPendingWrites(db).then(
        () => true,
        () => false,
      ),
      new Promise<boolean>((done) => setTimeout(() => done(false), 3000)),
    ]);
    // Also forget the native Google account, so the next sign-in can pick a different one.
    if (Capacitor.isNativePlatform()) await FirebaseAuthentication.signOut().catch(() => {});
    await fbSignOut(auth);
    clearDrafts();
    saveLock(false);
    if (!sent) return;
    if (uid) forgetOutbox(uid);
    // Fails if SplitClub is open in another tab; the copy then stays until the next sign-out.
    await terminate(db)
      .then(() => clearIndexedDbPersistence(db))
      .catch(() => {});
    window.location.reload();
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      isMember: Boolean(user && !user.isAnonymous),
      profile,
      loading,
      configured: isFirebaseConfigured,
      signInWithGoogle,
      sendEmailLink,
      ensureUser,
      updateProfile,
      signOut,
    }),
    [user, profile, loading, signInWithGoogle, sendEmailLink, ensureUser, updateProfile, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** The address a sign-in link is waiting in, if any. */
export const pendingEmail = () =>
  typeof window === "undefined" ? null : window.localStorage.getItem(EMAIL_KEY);

export const forgetPendingEmail = () => window.localStorage.removeItem(EMAIL_KEY);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

/** Local emulators only: one-tap test account, no Google. Matches `npm run seed -- host@test.local`. */
export async function signInTestUser(): Promise<void> {
  if (!useEmulators) return;
  const { auth } = firebase();
  const email = "host@test.local";
  const password = "local-emulator-only";
  await signInWithEmailAndPassword(auth, email, password).catch(() =>
    createUserWithEmailAndPassword(auth, email, password),
  );
}

export const authErrorMessage = errorText;
