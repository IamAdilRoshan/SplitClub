import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";

/**
 * Firebase web config. These values are public by design (they identify the
 * project, they don't grant access) — access is enforced by firestore.rules.
 * Read with dot access so Vite inlines only these, never the whole env object.
 */
export const useEmulators = import.meta.env.VITE_FIREBASE_EMULATORS === "true";

/** The SplitClub Firebase project. `VITE_FIREBASE_*` env vars override it (e.g. for a staging project). */
const PROJECT = {
  apiKey: "AIzaSyCnfvg2S5Gu5ISbozBqBFKFNPcJZ6n4zz4",
  authDomain: "splitclub-68c14.firebaseapp.com",
  projectId: "splitclub-68c14",
  appId: "1:482178321295:web:6a09b361936d76662499fa",
  messagingSenderId: "482178321295",
};

/** The hosted website, for links shared from the Android app. */
export const PUBLIC_URL = "https://splitclub.web.app";
/** The first address. Links already shared use it, and it still gets every deploy. */
export const OLD_URL = `https://${PROJECT.projectId}.web.app`;

const config = useEmulators
  ? { apiKey: "demo-key", authDomain: "localhost", projectId: "demo-splitclub", appId: "demo" }
  : {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY || PROJECT.apiKey,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || PROJECT.authDomain,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || PROJECT.projectId,
      appId: import.meta.env.VITE_FIREBASE_APP_ID || PROJECT.appId,
      messagingSenderId:
        import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || PROJECT.messagingSenderId,
    };

export const isFirebaseConfigured = Boolean(config.apiKey && config.projectId);

type Services = { app: FirebaseApp; auth: Auth; db: Firestore };
let services: Services | null = null;

/** Lazily initialise Firebase in the browser. Never call during SSR. */
export function firebase(): Services {
  if (services) return services;
  if (typeof window === "undefined") throw new Error("Firebase is browser-only.");
  if (!isFirebaseConfigured) throw new Error("Firebase is not configured.");

  const app = getApps()[0] ?? initializeApp(config);
  const auth = getAuth(app);
  const db = initializeFirestore(app, {
    ignoreUndefinedProperties: true,
    // Saved on the phone, so bills still show on reopening with weak or no signal.
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  if (useEmulators) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
  services = { app, auth, db };
  return services;
}
