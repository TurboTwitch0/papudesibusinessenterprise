import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Keep label scans entirely in the browser. Do not let the worker load runtime code from a CDN.
const root = fileURLToPath(new URL("../", import.meta.url));
const dest = join(root, "public", "scan");
const assets = {
  "worker.min.js": "tesseract.js/dist/worker.min.js",
  "worker.min.js.LICENSE.txt": "tesseract.js/dist/worker.min.js.LICENSE.txt",
  "tesseract-license.txt": "tesseract.js/LICENSE.md",
  "core-license.txt": "tesseract.js-core/LICENSE",
  "core.wasm.js": "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "eng.traineddata.gz": "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
};
await mkdir(dest, { recursive: true });
await Promise.all(
  Object.entries(assets).map(([file, source]) =>
    copyFile(join(root, "node_modules", source), join(dest, file)),
  ),
);
console.log("Local label scanner ready.");
