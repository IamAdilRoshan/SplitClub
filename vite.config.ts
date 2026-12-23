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
  worker: {
    format: "es",
    plugins: () => [
      {
        // reader.worker.ts fetches the engine when it is first needed; don't ship 15 MB of it.
        name: "engine-stays-out",
        transform: (code, id) =>
          id.includes("ort.wasm.bundle")
            ? code.replaceAll(
                'new URL("ort-wasm-simd-threaded.wasm",import.meta.url)',
                'new URL("https://engine.invalid")',
              )
            : undefined,
      },
    ],
  },
  // firebase.json and scripts/build-app.mjs read .output/public.
  environments: {
    client: { build: { outDir: ".output/public" } },
    ssr: { build: { outDir: ".output/server" } },
  },
  resolve: {
    tsconfigPaths: true,
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // The bill reader’s engine without its graphics-card parts, which are twice the size.
      "onnxruntime-web": fileURLToPath(
        new URL("./node_modules/onnxruntime-web/dist/ort.wasm.bundle.min.mjs", import.meta.url),
      ),
    },
    dedupe: ["react", "react-dom"],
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
