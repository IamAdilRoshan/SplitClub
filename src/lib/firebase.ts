import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { connectFirestoreEmulator, initializeFirestore, type Firestore } from "firebase/firestore";

/**
 * Firebase web config. These values are public by design (they identify the
 * project, they don't grant access) — access is enforced by firestore.rules.
 * Read with dot access so Vite inlines only these, never the whole env object.
 */
const useEmulators = import.meta.env.VITE_FIREBASE_EMULATORS === "true";

const config = useEmulators
  ? { apiKey: "demo-key", authDomain: "localhost", projectId: "demo-splitclub", appId: "demo" }
  : {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? "",
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? "",
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "",
      appId: import.meta.env.VITE_FIREBASE_APP_ID ?? "",
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? "",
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
  const db = initializeFirestore(app, { ignoreUndefinedProperties: true });
  if (useEmulators) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
  services = { app, auth, db };
  return services;
}
