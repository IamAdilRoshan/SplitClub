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
  EmailAuthProvider,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInAnonymously,
  signInWithCredential,
  signInWithEmailLink,
  signInWithPopup,
  signOut as fbSignOut,
  type User,
} from "firebase/auth";
import { FirebaseError } from "firebase/app";
import { firebase, isFirebaseConfigured } from "@/lib/firebase";
import { DEFAULT_BUDGET, saveProfile, watchProfile } from "@/lib/profile";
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
      if (!u) setProfile(null);
      setLoading(false);
    });
  }, []);

  // Live profile for signed-in members; create it on first sign-in.
  useEffect(() => {
    if (!user || user.isAnonymous) return;
    let created = false;
    return watchProfile(user.uid, (p) => {
      if (p) {
        setProfile(p);
      } else if (!created) {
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
    const provider = new GoogleAuthProvider();
    const current = auth.currentUser;
    if (current?.isAnonymous) {
      // Keep the guest's bills by upgrading the anonymous account.
      try {
        await linkWithPopup(current, provider);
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
    await signInWithPopup(auth, provider);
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
    await fbSignOut(firebase().auth);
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

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export function authErrorMessage(e: unknown): string {
  if (e instanceof FirebaseError) {
    switch (e.code) {
      case "auth/popup-closed-by-user":
      case "auth/cancelled-popup-request":
        return "Sign-in was cancelled.";
      case "auth/popup-blocked":
        return "Your browser blocked the sign-in popup. Allow popups and try again.";
      case "auth/invalid-email":
        return "That email address doesn't look right.";
      case "auth/network-request-failed":
        return "No internet connection.";
      case "permission-denied":
        return "You don't have permission to do that.";
    }
  }
  return e instanceof Error ? e.message : "Something went wrong.";
}
