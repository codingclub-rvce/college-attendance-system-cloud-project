import { decodeStudentId } from "./ctc-decode";
import { STUDENT_ID_LENGTH } from "./grammar";
import { resizeWidth, rotate180 } from "./rgb";

/**
 * Recognition logic shared by the server (onnxruntime-node) and the phone (onnxruntime-web).
 * Only the model call differs, so it is passed in as `run`.
 */

export const BAND_HEIGHT = 48;
export const MIN_BAND_WIDTH = 32;
export const MAX_BAND_WIDTH = 800;

/** Starting acceptance gate from the Phase 0 experiment; re-tune on real phone data. */
export const GATE_MEAN = 0.7;
export const GATE_MIN = 0.2;
/** Wider re-reads for frames that fail the gate (camera angle squeezes text sideways). */
const RETRY_SCALES = [1.25, 1.5, 1.8];

export interface OcrReading {
  value: string;
  meanProb: number;
  minProb: number;
  /** True when the read passes the confidence gate. Never proof of membership. */
  confident: boolean;
  rotated: boolean;
  scale: number;
  ms: number;
}

/** Model output: T frames of C class probabilities (class 0 is the CTC blank). */
export interface ModelOutput {
  probs: Float32Array;
  T: number;
  C: number;
}

/** Runs the model on a BGR, [-1, 1] normalised NCHW float input of the given width. */
export type RunModel = (input: Float32Array, width: number) => Promise<ModelOutput | null>;

export function passesGate(mean: number, min: number): boolean {
  return mean >= GATE_MEAN && min >= GATE_MIN;
}

/** RGB bytes to the model input: BGR order, normalised to [-1, 1]. */
export function toModelInput(rgb: Uint8Array, width: number): Float32Array {
  const plane = BAND_HEIGHT * width;
  const data = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    data[i] = ((rgb[i * 3 + 2] ?? 0) / 255 - 0.5) / 0.5;
    data[plane + i] = ((rgb[i * 3 + 1] ?? 0) / 255 - 0.5) / 0.5;
    data[2 * plane + i] = ((rgb[i * 3] ?? 0) / 255 - 0.5) / 0.5;
  }
  return data;
}

async function readOnce(
  run: RunModel,
  idx: ReadonlyMap<string, number>,
  rgb: Uint8Array,
  width: number,
) {
  const out = await run(toModelInput(rgb, width), width);
  if (!out) return null;
  const logProbs = new Float32Array(out.probs.length);
  for (let i = 0; i < out.probs.length; i++) {
    logProbs[i] = Math.log(Math.min(1, Math.max(1e-9, out.probs[i] ?? 0)));
  }
  return decodeStudentId(logProbs, out.T, out.C, idx);
}

/**
 * Read one oriented 48-pixel-high RGB band crop. When `tryFlip` is set the crop is also read
 * rotated by 180 degrees (orientation was not decisive on the phone) and the better read wins.
 * Frames that miss the gate are re-read at wider scales and the most confident result is kept.
 */
export async function recognizeBandWith(
  run: RunModel,
  idx: ReadonlyMap<string, number>,
  rgb: Uint8Array,
  width: number,
  tryFlip: boolean,
): Promise<OcrReading> {
  const started = performance.now();
  const variants: { rgb: Uint8Array; rotated: boolean }[] = [{ rgb, rotated: false }];
  if (tryFlip) variants.push({ rgb: rotate180(rgb), rotated: true });

  let best: OcrReading | null = null;
  const consider = async (v: { rgb: Uint8Array; rotated: boolean }, scale: number) => {
    const w = scale === 1 ? width : Math.min(MAX_BAND_WIDTH, Math.round(width * scale));
    const pixels = scale === 1 ? v.rgb : resizeWidth(v.rgb, width, BAND_HEIGHT, w);
    const r = await readOnce(run, idx, pixels, w);
    if (!r) return;
    if (!best || r.meanProb > best.meanProb) {
      best = {
        value: r.value,
        meanProb: r.meanProb,
        minProb: r.minProb,
        confident: passesGate(r.meanProb, r.minProb),
        rotated: v.rotated,
        scale,
        ms: 0,
      };
    }
  };

  for (const v of variants) await consider(v, 1);
  const first = best as OcrReading | null;
  if (!first || !first.confident) {
    const orient = first ? variants.filter((v) => v.rotated === first.rotated) : variants;
    for (const scale of RETRY_SCALES) for (const v of orient) await consider(v, scale);
  }
  const result: OcrReading = (best as OcrReading | null) ?? {
    value: "",
    meanProb: 0,
    minProb: 0,
    confident: false,
    rotated: false,
    scale: 1,
    ms: 0,
  };
  result.ms = Math.round(performance.now() - started);
  if (result.value.length !== STUDENT_ID_LENGTH) result.confident = false;
  return result;
}
