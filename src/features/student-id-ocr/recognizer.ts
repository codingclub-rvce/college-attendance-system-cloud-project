import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import * as ort from "onnxruntime-node";
import {
  BAND_HEIGHT,
  recognizeBandWith,
  type ModelOutput,
  type OcrReading,
} from "./recognize-core";

export { BAND_HEIGHT, MAX_BAND_WIDTH, MIN_BAND_WIDTH } from "./recognize-core";
export type { OcrReading } from "./recognize-core";

interface Loaded {
  session: ort.InferenceSession;
  idx: Map<string, number>;
}

const globalForOcr = globalThis as unknown as { __studentIdOcr?: Promise<Loaded> };

export function modelDir(): string {
  // The model directory is set at runtime; ignore it for tracing so the standalone bundle stays small.
  return path.resolve(
    /*turbopackIgnore: true*/ process.env.STUDENT_ID_OCR_MODEL_DIR ?? "models/student-id-ocr",
  );
}

/** Class index for each character: class 0 is the CTC blank, 1..N follow the dictionary, last is a space. */
export function buildClassIndex(dict: string[]): Map<string, number> {
  const chars = ["", ...dict, " "];
  const idx = new Map<string, number>();
  chars.forEach((c, i) => {
    if (i > 0 && !idx.has(c)) idx.set(c, i);
  });
  return idx;
}

async function load(): Promise<Loaded> {
  const dir = modelDir();
  const dict: string[] = JSON.parse(
    await readFile(path.join(dir, "PP-OCRv5_mobile_rec.dict.json"), "utf8"),
  );
  const session = await ort.InferenceSession.create(path.join(dir, "PP-OCRv5_mobile_rec.onnx"), {
    executionProviders: ["cpu"],
    graphOptimizationLevel: "all",
    intraOpNumThreads: 2,
    logSeverityLevel: 3,
  });
  return { session, idx: buildClassIndex(dict) };
}

function getRecognizer(): Promise<Loaded> {
  if (!globalForOcr.__studentIdOcr) {
    globalForOcr.__studentIdOcr = load().catch((err) => {
      globalForOcr.__studentIdOcr = undefined; // allow a retry after the model is fetched
      throw err;
    });
  }
  return globalForOcr.__studentIdOcr;
}

/** Read one oriented 48-pixel-high RGB band crop on the server. See recognizeBandWith. */
export async function recognizeBand(
  rgb: Uint8Array,
  width: number,
  tryFlip: boolean,
): Promise<OcrReading> {
  const model = await getRecognizer();
  const run = async (input: Float32Array, w: number): Promise<ModelOutput | null> => {
    const out = await model.session.run({
      x: new ort.Tensor("float32", input, [1, 3, BAND_HEIGHT, w]),
    });
    const first = out[Object.keys(out)[0] ?? ""];
    if (!first) return null;
    const [, T = 0, C = 0] = first.dims as number[];
    return { probs: first.data as Float32Array, T, C };
  };
  return recognizeBandWith(run, model.idx, rgb, width, tryFlip);
}
