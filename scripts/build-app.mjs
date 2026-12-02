// Builds the static app and copies it into the Android project: npm run build:app
// Then open android/ in Android Studio, or: cd android && gradlew assembleDebug
import { execSync } from "node:child_process";
import { copyFileSync } from "node:fs";

const run = (cmd, env = {}) =>
  execSync(cmd, { stdio: "inherit", env: { ...process.env, ...env } });

run("npx vite build", { SPA: "true" });
// Capacitor loads index.html; the SPA build names its shell _shell.html.
copyFileSync(".output/public/_shell.html", ".output/public/index.html");
run("npx cap sync android");
