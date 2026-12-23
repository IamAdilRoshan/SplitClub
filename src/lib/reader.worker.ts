/**
 * Reads the text on a photo inside the browser, for the website: the photo never leaves the
 * phone. Runs in its own thread, so the page keeps moving meanwhile.
 */
import * as ort from "onnxruntime-web";
import { PaddleOcrService } from "ppu-paddle-ocr/web";
import type { Box } from "./receipt";

const MODELS =
  "https://huggingface.co/snowfluke/ppu-paddle-ocr-models/resolve/b703cc4d45acb2fd6efa0f1de1abc2c6d2938730";
// Fetched on the first scan rather than shipped: 14 MB that most people never need. The version
// is that of onnxruntime-web in package.json, and the hashes refuse anything that has changed.
const FILES = {
  engine: [
    "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm",
    "S4hMIDsPpI0Fe+MzLGVRP/hao8W93WlGrMD6t+zaAB0=",
  ],
  detection: [
    `${MODELS}/detection/ort/PP-OCRv6_tiny_det.ort`,
    "KBboLSagnWr3IkkvgPMFnUWDd8CE7KiPNNhN35s4VYA=",
  ],
  recognition: [
    `${MODELS}/recognition/multi/en/v5/en_PP-OCRv5_mobile_rec_infer.ort`,
    "dP+eUIN5N1tRSaPHdkIh+punaAt+Ly5Fjya3x5k6ibA=",
  ],
  letters: [
    `${MODELS}/recognition/multi/en/v5/ppocrv5_en_dict.txt`,
    "xg1G6eAdUA7WOI/oaBBR6snPZpLg1XI4MVvhcZJ6Chs=",
  ],
} as const;

/** Longest side read. More takes longer without reading better. */
const MAX = 2000;

async function get([url, hash]: readonly [string, string]): Promise<ArrayBuffer> {
  const kept = await caches.open("bill-reader");
  const hit = await kept.match(url);
  if (hit) return hit.arrayBuffer();
  self.postMessage({ setup: true });
  const res = await fetch(url, { integrity: `sha256-${hash}` });
  if (!res.ok) throw new Error(String(res.status));
  // Still reads if the phone is too full to keep it.
  await kept.put(url, res.clone()).catch(() => {});
  return res.arrayBuffer();
}

self.onmessage = async ({ data: photo }: MessageEvent<ImageBitmap>) => {
  try {
    const [engine, detection, recognition, charactersDictionary] = await Promise.all([
      get(FILES.engine),
      get(FILES.detection),
      get(FILES.recognition),
      get(FILES.letters),
    ]).catch(() => {
      throw new Error("Couldn’t get the bill reader. Check your internet and try again.");
    });
    self.postMessage({ setup: false });
    ort.env.wasm.wasmBinary = engine;
    ort.env.wasm.numThreads = 1; // more needs page headers that would break Google sign-in
    const reader = new PaddleOcrService({
      model: { detection, recognition, charactersDictionary },
      session: { executionProviders: ["wasm"] },
    });
    await reader.initialize();
    const scale = Math.min(1, MAX / Math.max(photo.width, photo.height));
    const canvas = new OffscreenCanvas(
      Math.round(photo.width * scale),
      Math.round(photo.height * scale),
    );
    canvas.getContext("2d")!.drawImage(photo, 0, 0, canvas.width, canvas.height);
    const { results } = await reader.recognize(canvas, { flatten: true });
    const boxes: Box[] = results.map(({ text, box }) => ({
      text,
      left: box.x / scale,
      right: (box.x + box.width) / scale,
      top: box.y / scale,
      bottom: (box.y + box.height) / scale,
    }));
    self.postMessage({ boxes });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : String(e) });
  }
};
