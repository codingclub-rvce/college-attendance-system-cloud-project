import { isStudentIdShape } from "./grammar";

export interface VoteInput {
  value: string;
  meanProb: number;
}

/** Reads needed before a vote may decide, and how strongly each character must agree. */
const MIN_READS = 3;
const MIN_SHARE = 2 / 3;
const MIN_MEAN = 0.55;

/**
 * Combine several unconfident reads of the same card character by character. Each read votes
 * with its confidence; a character is kept only when at least two thirds of the vote agree, so a
 * single misread digit in one frame is outvoted by the others. Returns null unless every position
 * agrees that strongly and the result is a valid Student ID.
 */
export function voteReadings(reads: readonly VoteInput[]): string | null {
  const full = reads.filter((r) => isStudentIdShape(r.value) && r.meanProb >= 0.4);
  if (full.length < MIN_READS) return null;
  const mean = full.reduce((a, r) => a + r.meanProb, 0) / full.length;
  if (mean < MIN_MEAN) return null;
  const len = full[0]!.value.length;
  let out = "";
  for (let i = 0; i < len; i++) {
    const weights = new Map<string, number>();
    let total = 0;
    for (const r of full) {
      const ch = r.value[i]!;
      weights.set(ch, (weights.get(ch) ?? 0) + r.meanProb);
      total += r.meanProb;
    }
    let best = "";
    let bestW = 0;
    for (const [ch, w] of weights) {
      if (w > bestW) {
        best = ch;
        bestW = w;
      }
    }
    if (bestW / total < MIN_SHARE) return null;
    out += best;
  }
  return isStudentIdShape(out) ? out : null;
}
