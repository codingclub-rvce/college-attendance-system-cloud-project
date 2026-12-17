import { STUDENT_ID_LENGTH, STUDENT_ID_SLOTS } from "./grammar";

const NEG = -1e18;
const BLANK_START = -1; // entered from the free prefix
const UNSET = -2;

/** Indexed read for arrays whose bounds the algorithm guarantees. */
const g = (a: ArrayLike<number>, i: number): number => a[i] as number;

export interface ConstrainedDecode {
  value: string;
  /** Per-position probability of the chosen character. */
  slotProbs: number[];
  meanProb: number;
  minProb: number;
}

/**
 * Best CTC path whose emitted characters contain the 12-slot Student ID grammar somewhere,
 * with free (unconstrained) frames before and after. This stops look-alike characters
 * (S/5, B/8, O/0) from being chosen where the grammar allows only a letter or a digit.
 *
 * `logProbs` is T x C row-major natural-log probabilities; class 0 is the CTC blank.
 * `idx` maps a character to its class index. Mirrors training/ocr/recognize.py.
 */
export function decodeStudentId(
  logProbs: Float32Array,
  T: number,
  C: number,
  idx: ReadonlyMap<string, number>,
): ConstrainedDecode | null {
  const at = (t: number, c: number) => g(logProbs, t * C + c);

  // State table: char states per slot, plus one blank state per slot.
  const isBlank: boolean[] = [];
  const slotOf: number[] = [];
  const classOf: number[] = [];
  const charStates: number[][] = [];
  const blankState: number[] = [];
  for (let i = 0; i < STUDENT_ID_LENGTH; i++) {
    const states: number[] = [];
    for (const ch of STUDENT_ID_SLOTS[i] ?? []) {
      const ci = idx.get(ch);
      if (ci === undefined) continue;
      states.push(isBlank.length);
      isBlank.push(false);
      slotOf.push(i);
      classOf.push(ci);
    }
    charStates.push(states);
    blankState.push(isBlank.length);
    isBlank.push(true);
    slotOf.push(i);
    classOf.push(0);
  }
  const n = isBlank.length;
  const firstSlot = charStates[0] ?? [];
  const lastSlot = STUDENT_ID_LENGTH - 1;

  const preBest = new Float64Array(T);
  for (let t = 0; t < T; t++) {
    let m = -Infinity;
    for (let c = 0; c < C; c++) m = Math.max(m, at(t, c));
    preBest[t] = m;
  }
  const preCum = new Float64Array(T);
  let acc = 0;
  for (let t = 0; t < T; t++) {
    acc += g(preBest, t);
    preCum[t] = acc;
  }

  const dp = new Float64Array(T * n).fill(NEG);
  const bp = new Int32Array(T * n).fill(UNSET);

  for (let t = 0; t < T; t++) {
    for (const k of firstSlot) {
      const cand = (t > 0 ? g(preCum, t - 1) : 0) + at(t, g(classOf, k));
      if (cand > g(dp, t * n + k)) {
        dp[t * n + k] = cand;
        bp[t * n + k] = BLANK_START;
      }
    }
    if (t === 0) continue;
    for (let k = 0; k < n; k++) {
      const i = g(slotOf, k);
      let best = g(dp, t * n + k);
      let arg = g(bp, t * n + k);
      const emit = at(t, g(classOf, k));
      const consider = (q: number) => {
        const v = g(dp, (t - 1) * n + q) + emit;
        if (v > best) {
          best = v;
          arg = q;
        }
      };
      consider(k);
      if (!isBlank[k]) {
        consider(g(blankState, i));
        if (i > 0) {
          consider(g(blankState, i - 1));
          for (const q of charStates[i - 1] ?? []) if (g(classOf, q) !== g(classOf, k)) consider(q);
        }
      } else {
        for (const q of charStates[i] ?? []) consider(q);
      }
      dp[t * n + k] = best;
      bp[t * n + k] = arg;
    }
  }

  // Free suffix: sum of per-frame maxima after t.
  const suffix = new Float64Array(T);
  for (let t = T - 2; t >= 0; t--) suffix[t] = g(suffix, t + 1) + g(preBest, t + 1);

  let bestTotal = NEG;
  let bestK = -1;
  let bestT = -1;
  const endStates = [...(charStates[lastSlot] ?? []), g(blankState, lastSlot)];
  for (let t = 0; t < T; t++) {
    for (const k of endStates) {
      const v = g(dp, t * n + k) + g(suffix, t);
      if (v > bestTotal) {
        bestTotal = v;
        bestK = k;
        bestT = t;
      }
    }
  }
  if (bestK < 0) return null;

  const reverse = new Map<number, string>();
  for (const [ch, ci] of idx) reverse.set(ci, ch);
  const chars: string[] = new Array(STUDENT_ID_LENGTH).fill("");
  const slotProbs: number[] = new Array(STUDENT_ID_LENGTH).fill(0);
  let k = bestK;
  let t = bestT;
  for (;;) {
    if (!isBlank[k]) {
      const i = g(slotOf, k);
      const ci = g(classOf, k);
      chars[i] = reverse.get(ci) ?? "";
      slotProbs[i] = Math.max(g(slotProbs, i), Math.exp(at(t, ci)));
    }
    const b = g(bp, t * n + k);
    if (b === BLANK_START || b === UNSET || t === 0) break;
    k = b;
    t -= 1;
  }
  if (chars.some((c) => c === "")) return null;
  const meanProb = slotProbs.reduce((a, b) => a + b, 0) / STUDENT_ID_LENGTH;
  return { value: chars.join(""), slotProbs, meanProb, minProb: Math.min(...slotProbs) };
}
