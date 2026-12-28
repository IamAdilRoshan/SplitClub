import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.splitclub.app",
  appName: "SplitClub",
  webDir: ".output/public",
  // Until the page paints: the same purple as the splash before it and the opening after it.
  android: { backgroundColor: "#b594fc" },
  plugins: {
    // Native Google sign-in only hands back a token; the web Firebase SDK signs in with it,
    // so the app keeps one Firebase session for Firestore and auth state.
    FirebaseAuthentication: {
      skipNativeAuth: true,
      providers: ["google.com"],
    },
  },
};

export default config;
