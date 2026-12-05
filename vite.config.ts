import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    tailwindcss(),
    tanstackStart({
      // src/server.ts is our error-page wrapper around the bundled server entry.
      server: { entry: "server" },
      // A static, client-only app: Firebase Hosting and the Android app both serve files.
      spa: { enabled: true },
    }),
    viteReact(),
  ],
  css: { transformer: "lightningcss" },
  // firebase.json and scripts/build-app.mjs read .output/public.
  environments: {
    client: { build: { outDir: ".output/public" } },
    ssr: { build: { outDir: ".output/server" } },
  },
  resolve: {
    tsconfigPaths: true,
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    dedupe: ["react", "react-dom", "@tanstack/react-query", "@tanstack/query-core"],
  },
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
    ],
  },
});
