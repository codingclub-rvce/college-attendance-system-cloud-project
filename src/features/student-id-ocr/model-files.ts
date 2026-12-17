import "server-only";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { buildClassIndex, modelDir } from "./recognizer";

export interface ModelMeta {
  /** Content hash prefix; used as the cache key for the model download. */
  version: string;
  bytes: number;
  /** Number of output classes of the model. */
  classes: number;
  /** Class index for the characters the Student ID grammar uses. */
  idx: Record<string, number>;
}

const globalForMeta = globalThis as unknown as { __studentIdOcrMeta?: Promise<ModelMeta> };

export function readModelBytes(): Promise<Buffer> {
  return readFile(path.join(modelDir(), "PP-OCRv5_mobile_rec.onnx"));
}

async function build(): Promise<ModelMeta> {
  const [bytes, dictRaw] = await Promise.all([
    readModelBytes(),
    readFile(path.join(modelDir(), "PP-OCRv5_mobile_rec.dict.json"), "utf8"),
  ]);
  const dict: string[] = JSON.parse(dictRaw);
  const all = buildClassIndex(dict);
  const idx: Record<string, number> = {};
  for (const ch of "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    const i = all.get(ch);
    if (i !== undefined) idx[ch] = i;
  }
  return {
    version: createHash("sha256").update(bytes).digest("hex").slice(0, 16),
    bytes: bytes.length,
    classes: dict.length + 2,
    idx,
  };
}

export function getModelMeta(): Promise<ModelMeta> {
  if (!globalForMeta.__studentIdOcrMeta) {
    globalForMeta.__studentIdOcrMeta = build().catch((err) => {
      globalForMeta.__studentIdOcrMeta = undefined;
      throw err;
    });
  }
  return globalForMeta.__studentIdOcrMeta;
}
