import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.splitclub.app",
  appName: "SplitClub",
  webDir: ".output/public",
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
