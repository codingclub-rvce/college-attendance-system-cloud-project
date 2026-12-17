import { describe, expect, it } from "vitest";
import { decodeStudentId } from "../ctc-decode";
import { isStudentIdShape } from "../grammar";
import { resizeWidth, rotate180 } from "../rgb";

// Tiny alphabet: class 0 is the blank, then 0-9, A-Z.
const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const idx = new Map([...CHARS].map((c, i) => [c, i + 1]));
const C = CHARS.length + 1;

/** Build log-probabilities for a sequence of frames; each frame lists [char, probability] pairs. */
function frames(spec: (readonly [string, number][])[]): Float32Array {
  const out = new Float32Array(spec.length * C);
  spec.forEach((frame, t) => {
    const used = frame.reduce((a, [, p]) => a + p, 0);
    const rest = Math.max(1e-6, 1 - used) / C;
    for (let c = 0; c < C; c++) out[t * C + c] = Math.log(rest);
    for (const [ch, p] of frame)
      out[t * C + (ch === "_" ? 0 : (idx.get(ch) as number))] = Math.log(p);
  });
  return out;
}

const read = (chars: string, p = 0.9): (readonly [string, number][])[] =>
  [...chars].flatMap((ch) => [[[ch, p]] as const, [["_", p]] as const]);

describe("grammar", () => {
  it("accepts the ID shape and rejects near misses", () => {
    expect(isStudentIdShape("RVCE24BIS083")).toBe(true);
    expect(isStudentIdShape("RVCE24BIS08")).toBe(false);
    expect(isStudentIdShape("RVCE24B1S083")).toBe(false);
    expect(isStudentIdShape("rvce24bis083")).toBe(false);
  });
});

describe("constrained CTC decode", () => {
  it("decodes a clean read", () => {
    const f = frames(read("RVCE24BIS083"));
    const r = decodeStudentId(f, f.length / C, C, idx);
    expect(r?.value).toBe("RVCE24BIS083");
    expect(r?.meanProb).toBeGreaterThan(0.85);
  });

  it("ignores free text before and after the value", () => {
    const f = frames([...read("STUDENTID"), ...read("RVCE24BIS083"), ...read("XY")]);
    const r = decodeStudentId(f, f.length / C, C, idx);
    expect(r?.value).toBe("RVCE24BIS083");
  });

  it("uses the grammar to resolve look-alike characters", () => {
    // Position 8 must be a letter and position 9 a digit: S beats 5 and 0 beats O there.
    const spec = [...read("RVCE24BI")];
    spec.push(
      [
        ["5", 0.55],
        ["S", 0.4],
      ] as const,
      [["_", 0.9]] as const,
    );
    spec.push(
      [
        ["O", 0.55],
        ["0", 0.4],
      ] as const,
      [["_", 0.9]] as const,
    );
    spec.push(...read("83"));
    const f = frames(spec);
    const r = decodeStudentId(f, f.length / C, C, idx);
    expect(r?.value).toBe("RVCE24BIS083");
    expect(r?.minProb).toBeLessThan(0.5);
  });

  it("keeps a repeated digit when a blank separates the two", () => {
    const f = frames(read("RVCE24BIS001"));
    expect(decodeStudentId(f, f.length / C, C, idx)?.value).toBe("RVCE24BIS001");
  });

  it("returns null when there are too few frames for 12 characters", () => {
    const f = frames(read("RVCE"));
    expect(decodeStudentId(f, f.length / C, C, idx)).toBeNull();
  });
});

describe("rgb helpers", () => {
  it("rotates by 180 degrees", () => {
    const px = new Uint8Array([1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4]);
    expect([...rotate180(px)]).toEqual([4, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1, 1]);
  });

  it("resizes width and keeps the height", () => {
    const out = resizeWidth(new Uint8Array(4 * 2 * 3).fill(10), 4, 2, 8);
    expect(out.length).toBe(8 * 2 * 3);
    expect(out.every((v) => v === 10)).toBe(true);
  });
});
