import { describe, expect, it } from "vitest";
import { findBand, hasRedCandidate, stretchLevels } from "../band-finder";

const W = 1280;
const H = 720;

/** A plain card-like frame, optionally with a red band, a white label and a dark panel below. */
function frame(withBand: boolean) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) data.set([215, 210, 200, 255], i * 4);
  const rect = (x0: number, y0: number, x1: number, y1: number, c: [number, number, number]) => {
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) data.set([c[0], c[1], c[2], 255], (y * W + x) * 4);
    }
  };
  rect(0, 0, W, 140, [40, 60, 140]);
  if (withBand) {
    rect(240, 300, 1040, 410, [200, 32, 42]);
    rect(300, 330, 700, 380, [255, 255, 255]);
    rect(240, 410, 1040, 560, [20, 20, 20]);
  }
  return { data, width: W, height: H };
}

describe("band finder on synthetic frames", () => {
  it("rules out a view with no red before the full search", () => {
    const empty = frame(false);
    expect(hasRedCandidate(empty, 4)).toBe(false);
    expect(findBand(empty)).toBeNull();
  });

  it("sees red in a view that has the band", () => {
    expect(hasRedCandidate(frame(true), 4)).toBe(true);
  });

  it("finds the band and its corners", () => {
    const band = findBand(frame(true));
    expect(band).not.toBeNull();
    expect(band!.hint).toBe("ok");
    expect(band!.oriented).toBe(true);
    const xs = band!.quad.map((p) => p[0]);
    const ys = band!.quad.map((p) => p[1]);
    expect(Math.min(...xs)).toBeCloseTo(240, -1);
    expect(Math.max(...xs)).toBeCloseTo(1040, -1);
    expect(Math.min(...ys)).toBeCloseTo(300, -1);
    expect(Math.max(...ys)).toBeCloseTo(410, -1);
  });

  it("is still found on a thumbnail-sized peek", () => {
    // Same band seen at 192 px wide, as the page's cheap pre-check does.
    const w = 192;
    const h = 108;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) data.set([215, 210, 200, 255], i * 4);
    for (let y = 45; y < 62; y++)
      for (let x = 36; x < 156; x++) data.set([200, 32, 42, 255], (y * w + x) * 4);
    expect(hasRedCandidate({ data, width: w, height: h }, 1)).toBe(true);
  });
});

describe("dim and dark red bands", () => {
  /** A frame like the synthetic one, but underexposed: a dark red band with grey text. */
  function dark(band: [number, number, number], text: [number, number, number]) {
    const data = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i++) data.set([110, 104, 96, 255], i * 4);
    const rect = (x0: number, y0: number, x1: number, y1: number, c: [number, number, number]) => {
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) data.set([c[0], c[1], c[2], 255], (y * W + x) * 4);
      }
    };
    rect(0, 0, W, 140, [20, 28, 70]);
    rect(240, 300, 1040, 410, band);
    rect(300, 330, 700, 380, text);
    rect(240, 410, 1040, 560, [10, 10, 10]);
    return { data, width: W, height: H };
  }

  it("finds a dark red band that the normal passes miss", () => {
    const f = dark([62, 8, 14], [125, 122, 120]);
    const band = findBand(f);
    expect(band).not.toBeNull();
    expect(band!.hint).toBe("ok");
    expect(Math.min(...band!.quad.map((p) => p[0]))).toBeCloseTo(240, -1);
  });

  it("stretches a dim crop to normal contrast and leaves a bright one alone", () => {
    const dim = new Uint8Array(3 * 100);
    for (let i = 0; i < 100; i++) dim.set(i < 50 ? [40, 10, 14] : [120, 118, 116], i * 3);
    const out = stretchLevels(dim);
    expect(Math.max(...out)).toBeGreaterThan(220);
    const bright = new Uint8Array(3 * 100);
    for (let i = 0; i < 100; i++) bright.set(i < 50 ? [200, 30, 40] : [255, 255, 255], i * 3);
    expect(stretchLevels(bright)).toBe(bright);
  });

  it("does not see a band in a dark brown view", () => {
    const data = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i++) data.set([70, 52, 40, 255], i * 4);
    expect(findBand({ data, width: W, height: H })).toBeNull();
  });
});
