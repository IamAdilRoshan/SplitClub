// Writes the website's service worker after a build: npm run build:web
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const OUT = ".output/public";
const files = readdirSync(OUT, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => `${f.parentPath}/${f.name}`.replaceAll("\\", "/").slice(OUT.length))
  // The page itself is "/". Left out: old-browser fonts, scripts this app doesn't use (Devanagari),
  // and the PDF reader, which is fetched when first used.
  .filter((f) => !/\.(html|woff|txt|map)$|devanagari|\/sw\.js|version\.json|\/pdf/.test(f));
const version = createHash("sha256")
  .update(readFileSync(`${OUT}/_shell.html`))
  .update(files.join())
  .digest("hex")
  .slice(0, 12);
const sw = readFileSync("scripts/sw.js", "utf8")
  .replace("__VERSION__", version)
  .replace("__FILES__", JSON.stringify(["/", ...files]));
writeFileSync(`${OUT}/sw.js`, sw);
console.log(`service worker ${version}: ${files.length + 1} files`);
