// Copies the onnxruntime-web WebAssembly runtime files into public/ort so the phone loads them from
// this origin (no third-party CDN). The files are generated, large, and not committed.
import { copyFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const SRC = path.resolve("node_modules/onnxruntime-web/dist");
const DEST = path.resolve("public/ort");
const FILES = [
  "ort-wasm-simd-threaded.mjs",
  "ort-wasm-simd-threaded.wasm",
  "ort-wasm-simd-threaded.jsep.mjs",
  "ort-wasm-simd-threaded.jsep.wasm",
  "ort-wasm-simd-threaded.asyncify.mjs",
  "ort-wasm-simd-threaded.asyncify.wasm",
];

if (!existsSync(SRC)) {
  console.warn("onnxruntime-web is not installed; skipping the runtime copy.");
  process.exit(0);
}
await mkdir(DEST, { recursive: true });
for (const f of FILES) await copyFile(path.join(SRC, f), path.join(DEST, f));
console.log(`Copied ${FILES.length} onnxruntime-web runtime files to public/ort`);
