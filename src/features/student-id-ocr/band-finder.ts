/**
 * Finds the red "STUDENT ID" band in a camera frame and returns an upright, 48-pixel-high RGB
 * crop of it. Pure TypeScript with no DOM or ML, so it runs per frame on a phone and in tests.
 * Mirrors training/ocr/band.py (the Phase 0 reference).
 */

export interface Frame {
  /** RGBA, row-major, as from canvas getImageData. */
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
}

export interface BandMetrics {
  /** Band length in source pixels. */
  bandLong: number;
  /** Laplacian variance of the final crop (higher is sharper). */
  sharpness: number;
  /** Share of near-white pixels in the crop (glare or text). */
  whiteShare: number;
  /** Average brightness of the crop, 0 to 255, before any contrast stretch. */
  meanLuma: number;
  touchesEdge: boolean;
}

export type BandHint = "no-band" | "move-closer" | "cut-off" | "reduce-glare" | "ok";

export interface BandResult {
  /** Upright RGB bytes, width x 48 x 3. */
  rgb: Uint8Array;
  width: number;
  height: 48;
  /** True when the panel-below test was decisive; otherwise the server should try both turns. */
  oriented: boolean;
  quad: [number, number][];
  metrics: BandMetrics;
  hint: BandHint;
}

const OUT_HEIGHT = 48;
const WARP_HEIGHT = 96;
const MIN_ASPECT = 4;
const WORK_WIDTH = 480;

/**
 * [min saturation, min value, close kernel, min area fraction, min fill, max white share,
 * brightness a pixel needs to count as the band's white text].
 * The last pass is for underexposed frames (a dark red band, grey text): it accepts much darker
 * reds and a dimmer text threshold, and only runs when the brighter passes found nothing.
 */
const PASSES: readonly [number, number, number, number, number, number, number][] = [
  [110, 70, 3, 0.003, 0.6, 0.5, 165],
  [60, 90, 5, 0.003, 0.5, 0.5, 165],
  [40, 90, 9, 0.0008, 0.3, 0.8, 165],
  [90, 30, 5, 0.003, 0.5, 0.5, 105],
];

/** Quality thresholds for sending a frame (starting values, tune on real phone video). */
export const MIN_LONG_FRACTION = 0.15;
export const MIN_SHARPNESS = 60;
const MAX_WHITE_SHARE = 0.55;

function hsv(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 30; // OpenCV scale, 0..179
    if (h < 0) h += 180;
  }
  return [h, max === 0 ? 0 : (d / max) * 255, max];
}

/** Loosest red test used by any pass; the cheap pre-check uses it so it never hides a band. */
const LOOSE_SAT = 40;
const LOOSE_VAL = 30;
/** Below this brightness a pixel must be strongly saturated to count as red (dark reds, not dim greys). */
const DIM_VAL = 70;
const DIM_SAT = 90;
/** Smallest share of red pixels a frame needs before the full search is worth running. */
const MIN_RED_SHARE = 0.0003;

/**
 * Cheap test for "could this frame contain the red band at all?". Samples every `stride` pixels
 * with the loosest red threshold and no allocation, so an empty scene costs about a millisecond.
 */
export function hasRedCandidate(frame: Frame, stride = 2): boolean {
  const { data, width, height } = frame;
  let red = 0;
  let n = 0;
  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const o = (y * width + x) * 4;
      const r = data[o]!;
      const g = data[o + 1]!;
      const b = data[o + 2]!;
      n++;
      // Red hue needs red to be the largest channel; skip the full conversion for the rest.
      if (r < LOOSE_VAL || r < g || r < b) continue;
      const [h, sat, val] = hsv(r, g, b);
      if (
        (h <= 10 || h >= 168) &&
        sat >= (val >= DIM_VAL ? LOOSE_SAT : DIM_SAT) &&
        val >= LOOSE_VAL
      ) {
        red++;
      }
    }
  }
  return red >= Math.max(4, MIN_RED_SHARE * n);
}

/** Box erosion or dilation with a sliding window: constant work per pixel for any kernel size. */
function boxMorph(src: Uint8Array, w: number, h: number, k: number, grow: boolean): Uint8Array {
  const r = (k - 1) >> 1;
  // Outside the image counts as background when growing and as foreground when shrinking.
  const pad = grow ? 0 : 1;
  const tmp = new Uint8Array(w * h);
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let dx = -r; dx <= r; dx++) sum += dx < 0 || dx >= w ? pad : src[row + dx]!;
    for (let x = 0; x < w; x++) {
      tmp[row + x] = grow ? (sum > 0 ? 1 : 0) : sum === k ? 1 : 0;
      const add = x + r + 1;
      const drop = x - r;
      sum += (add >= w ? pad : src[row + add]!) - (drop < 0 ? pad : src[row + drop]!);
    }
  }
  const col = new Int32Array(w);
  for (let dy = -r; dy <= r; dy++) {
    for (let x = 0; x < w; x++) col[x]! += dy < 0 || dy >= h ? pad : tmp[dy * w + x]!;
  }
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) out[row + x] = grow ? (col[x]! > 0 ? 1 : 0) : col[x] === k ? 1 : 0;
    const add = y + r + 1;
    const drop = y - r;
    for (let x = 0; x < w; x++) {
      col[x]! += (add >= h ? pad : tmp[add * w + x]!) - (drop < 0 ? pad : tmp[drop * w + x]!);
    }
  }
  return out;
}

interface Component {
  area: number;
  cx: number;
  cy: number;
  axis: [number, number];
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  score: number;
}

function components(
  mask: Uint8Array,
  w: number,
  h: number,
  amin: number,
  fmin: number,
): Component[] {
  const labels = new Int32Array(w * h);
  const stack = new Int32Array(w * h);
  const stats: { area: number; sx: number; sy: number; sxx: number; syy: number; sxy: number }[] =
    [];
  let next = 0;
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || labels[i]) continue;
    next++;
    const s = { area: 0, sx: 0, sy: 0, sxx: 0, syy: 0, sxy: 0 };
    let sp = 0;
    stack[sp++] = i;
    labels[i] = next;
    while (sp) {
      const p = stack[--sp]!;
      const x = p % w;
      const y = (p - x) / w;
      s.area++;
      s.sx += x;
      s.sy += y;
      s.sxx += x * x;
      s.syy += y * y;
      s.sxy += x * y;
      const push = (q: number) => {
        labels[q] = next;
        stack[sp++] = q;
      };
      if (x > 0 && mask[p - 1] && !labels[p - 1]) push(p - 1);
      if (x < w - 1 && mask[p + 1] && !labels[p + 1]) push(p + 1);
      if (y > 0 && mask[p - w] && !labels[p - w]) push(p - w);
      if (y < h - 1 && mask[p + w] && !labels[p + w]) push(p + w);
    }
    stats[next] = s;
  }
  const found: Component[] = [];
  for (let id = 1; id <= next; id++) {
    const s = stats[id]!;
    if (s.area < amin * w * h) continue;
    const cx = s.sx / s.area;
    const cy = s.sy / s.area;
    const vxx = s.sxx / s.area - cx * cx;
    const vyy = s.syy / s.area - cy * cy;
    const vxy = s.sxy / s.area - cx * cy;
    const theta = 0.5 * Math.atan2(2 * vxy, vxx - vyy);
    const axis: [number, number] = [Math.cos(theta), Math.sin(theta)];
    let u0 = Infinity;
    let u1 = -Infinity;
    let v0 = Infinity;
    let v1 = -Infinity;
    for (let p = 0; p < w * h; p++) {
      if (labels[p] !== id) continue;
      const dx = (p % w) - cx;
      const dy = Math.floor(p / w) - cy;
      const u = dx * axis[0] + dy * axis[1];
      const v = -dx * axis[1] + dy * axis[0];
      if (u < u0) u0 = u;
      if (u > u1) u1 = u;
      if (v < v0) v0 = v;
      if (v > v1) v1 = v;
    }
    const long = u1 - u0 + 1;
    const short = v1 - v0 + 1;
    if (short < 1 || long / short < MIN_ASPECT) continue;
    const fill = s.area / (long * short);
    if (fill < fmin) continue;
    found.push({ area: s.area, cx, cy, axis, u0, u1, v0, v1, score: s.area * Math.min(fill, 1) });
  }
  return found.sort((a, b) => b.score - a.score);
}

function sample(frame: Frame, x: number, y: number, out: number[]): void {
  const { data, width, height } = frame;
  const fx = Math.min(width - 1, Math.max(0, x));
  const fy = Math.min(height - 1, Math.max(0, y));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const ax = fx - x0;
  const ay = fy - y0;
  for (let c = 0; c < 3; c++) {
    const a = data[(y0 * width + x0) * 4 + c]! * (1 - ax) + data[(y0 * width + x1) * 4 + c]! * ax;
    const b = data[(y1 * width + x0) * 4 + c]! * (1 - ax) + data[(y1 * width + x1) * 4 + c]! * ax;
    out[c] = a * (1 - ay) + b * ay;
  }
}

type Pt = [number, number];

function stripStats(frame: Frame, p0: Pt, p1: Pt, p3: Pt, shift: number): [number, number] {
  let dark = 0;
  let white = 0;
  let n = 0;
  const px = [0, 0, 0];
  const steps = 24;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < 6; j++) {
      const u = (i + 0.5) / steps;
      const v = shift + (j + 0.5) / 6;
      sample(
        frame,
        p0[0] + (p1[0] - p0[0]) * u + (p3[0] - p0[0]) * v,
        p0[1] + (p1[1] - p0[1]) * u + (p3[1] - p0[1]) * v,
        px,
      );
      const [, s, val] = hsv(px[0]!, px[1]!, px[2]!);
      if (val < 70) dark++;
      if (val > 190 && s < 70) white++;
      n++;
    }
  }
  return [dark / n, white / n];
}

function warp(frame: Frame, p0: Pt, p1: Pt, p3: Pt, outW: number): Uint8Array {
  const out = new Uint8Array(outW * WARP_HEIGHT * 3);
  const px = [0, 0, 0];
  for (let y = 0; y < WARP_HEIGHT; y++) {
    const v = (y + 0.5) / WARP_HEIGHT;
    for (let x = 0; x < outW; x++) {
      const u = (x + 0.5) / outW;
      sample(
        frame,
        p0[0] + (p1[0] - p0[0]) * u + (p3[0] - p0[0]) * v,
        p0[1] + (p1[1] - p0[1]) * u + (p3[1] - p0[1]) * v,
        px,
      );
      const o = (y * outW + x) * 3;
      out[o] = px[0]!;
      out[o + 1] = px[1]!;
      out[o + 2] = px[2]!;
    }
  }
  return out;
}

function lumaMean(rgb: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < rgb.length; i += 3) {
    sum += 0.299 * rgb[i]! + 0.587 * rgb[i + 1]! + 0.114 * rgb[i + 2]!;
  }
  return sum / (rgb.length / 3 || 1);
}

function whiteFraction(rgb: Uint8Array, threshold: number): number {
  let n = 0;
  for (let i = 0; i < rgb.length; i += 3)
    if (Math.min(rgb[i]!, rgb[i + 1]!, rgb[i + 2]!) > threshold) n++;
  return n / (rgb.length / 3);
}

function longestRun(rows: number[]): number[] {
  let best: number[] = [];
  let cur: number[] = [];
  for (const r of rows) {
    if (cur.length && r - cur[cur.length - 1]! > 2) {
      if (cur.length > best.length) best = cur;
      cur = [];
    }
    cur.push(r);
  }
  return cur.length > best.length ? cur : best;
}

/** Trim rows outside the band, then to the text rows plus a margin (Python _tighten + _fit_text). */
function tighten(rgb: Uint8Array, w: number, h: number): { rgb: Uint8Array; h: number } {
  const sub = (top: number, bot: number) => ({
    rgb: rgb.subarray(top * w * 3, bot * w * 3),
    h: bot - top,
  });
  const rows: number[] = [];
  for (let y = 0; y < h; y++) {
    let hit = 0;
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 3;
      const [hh, s, v] = hsv(rgb[o]!, rgb[o + 1]!, rgb[o + 2]!);
      const red = (hh <= 10 || hh >= 168) && s >= 60 && v >= 70;
      if (red || Math.min(rgb[o]!, rgb[o + 1]!, rgb[o + 2]!) > 165) hit++;
    }
    if (hit / w >= 0.6) rows.push(y);
  }
  if (rows.length < h * 0.3) return { rgb, h };
  const run = longestRun(rows);
  let cur = sub(Math.max(0, run[0]! - 2), Math.min(h, run[run.length - 1]! + 3));
  const textRows: number[] = [];
  for (let y = 0; y < cur.h; y++) {
    let white = 0;
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 3;
      if (Math.min(cur.rgb[o]!, cur.rgb[o + 1]!, cur.rgb[o + 2]!) > 165) white++;
    }
    if (white / w >= 0.03) textRows.push(y);
  }
  if (textRows.length >= 4) {
    const th = textRows[textRows.length - 1]! - textRows[0]! + 1;
    const m = Math.round(0.35 * th);
    const top = Math.max(0, textRows[0]! - m);
    const bot = Math.min(cur.h, textRows[textRows.length - 1]! + 1 + m);
    cur = { rgb: cur.rgb.subarray(top * w * 3, bot * w * 3), h: bot - top };
  }
  return { rgb: new Uint8Array(cur.rgb), h: cur.h };
}

/** Area-average resize to OUT_HEIGHT rows. */
function toOutputHeight(rgb: Uint8Array, w: number, h: number): { rgb: Uint8Array; w: number } {
  const outW = Math.max(32, Math.round((OUT_HEIGHT * w) / h));
  const out = new Uint8Array(outW * OUT_HEIGHT * 3);
  const sx = w / outW;
  const sy = h / OUT_HEIGHT;
  for (let y = 0; y < OUT_HEIGHT; y++) {
    const y0 = y * sy;
    const y1 = Math.min(h, y0 + sy);
    for (let x = 0; x < outW; x++) {
      const x0 = x * sx;
      const x1 = Math.min(w, x0 + sx);
      let r = 0;
      let g = 0;
      let b = 0;
      let wt = 0;
      for (let yy = Math.floor(y0); yy < Math.ceil(y1); yy++) {
        const wy = Math.min(yy + 1, y1) - Math.max(yy, y0);
        for (let xx = Math.floor(x0); xx < Math.ceil(x1); xx++) {
          const wx = Math.min(xx + 1, x1) - Math.max(xx, x0);
          const o = (Math.min(h - 1, yy) * w + Math.min(w - 1, xx)) * 3;
          const k = wx * wy;
          r += rgb[o]! * k;
          g += rgb[o + 1]! * k;
          b += rgb[o + 2]! * k;
          wt += k;
        }
      }
      const o = (y * outW + x) * 3;
      out[o] = r / wt;
      out[o + 1] = g / wt;
      out[o + 2] = b / wt;
    }
  }
  return { rgb: out, w: outW };
}

function laplacianVariance(rgb: Uint8Array, w: number, h: number): number {
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++)
    gray[i] = 0.299 * rgb[i * 3]! + 0.587 * rgb[i * 3 + 1]! + 0.114 * rgb[i * 3 + 2]!;
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const l =
        gray[(y - 1) * w + x]! +
        gray[(y + 1) * w + x]! +
        gray[y * w + x - 1]! +
        gray[y * w + x + 1]! -
        4 * gray[y * w + x]!;
      sum += l;
      sumSq += l * l;
      n++;
    }
  }
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

/**
 * Stretch a dim or flat crop to the full brightness range so the recogniser sees normal
 * contrast. Crops that already span the range are returned untouched.
 */
export function stretchLevels(rgb: Uint8Array): Uint8Array {
  const hist = new Uint32Array(256);
  const n = rgb.length / 3;
  for (let i = 0; i < rgb.length; i += 3) {
    hist[Math.round(0.299 * rgb[i]! + 0.587 * rgb[i + 1]! + 0.114 * rgb[i + 2]!)]!++;
  }
  const at = (frac: number) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v]!;
      if (acc >= frac * n) return v;
    }
    return 255;
  };
  const lo = at(0.02);
  const hi = at(0.98);
  const range = hi - lo;
  if (range < 40 || (hi >= 200 && range >= 150)) return rgb;
  const out = new Uint8Array(rgb.length);
  const k = 255 / range;
  for (let i = 0; i < rgb.length; i++) {
    out[i] = Math.min(255, Math.max(0, Math.round((rgb[i]! - lo) * k)));
  }
  return out;
}

export function findBand(frame: Frame): BandResult | null {
  // Most frames have no red band in view: rule those out before the expensive search.
  if (!hasRedCandidate(frame, 4)) return null;
  const scale = Math.min(1, WORK_WIDTH / frame.width);
  const w = Math.max(8, Math.round(frame.width * scale));
  const h = Math.max(8, Math.round(frame.height * scale));
  const hue = new Float32Array(w * h);
  const sat = new Float32Array(w * h);
  const val = new Float32Array(w * h);
  const px = [0, 0, 0];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      sample(frame, (x + 0.5) / scale - 0.5, (y + 0.5) / scale - 0.5, px);
      // Not red in any pass (red must be the largest channel and bright enough): leave zeros.
      if (px[0]! < LOOSE_VAL || px[0]! < px[1]! || px[0]! < px[2]!) continue;
      const [hh, ss, vv] = hsv(px[0]!, px[1]!, px[2]!);
      const i = y * w + x;
      hue[i] = hh;
      sat[i] = ss;
      val[i] = vv;
    }
  }

  for (const [smin, vmin, kc, amin, fmin, whiteMax, textLevel] of PASSES) {
    let mask: Uint8Array = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      if ((hue[i]! <= 10 || hue[i]! >= 168) && sat[i]! >= smin && val[i]! >= vmin) mask[i] = 1;
    }
    mask = boxMorph(boxMorph(mask, w, h, kc, true), w, h, kc, false);
    mask = boxMorph(boxMorph(mask, w, h, 3, false), w, h, 3, true);
    for (const comp of components(mask, w, h, amin, fmin)) {
      const e1: Pt = comp.axis;
      const e2: Pt = [-e1[1], e1[0]];
      const origin: Pt = [comp.cx, comp.cy];
      const corner = (u: number, v: number): Pt => [
        (origin[0] + e1[0] * u + e2[0] * v + 0.5) / scale - 0.5,
        (origin[1] + e1[1] * u + e2[1] * v + 0.5) / scale - 0.5,
      ];
      let p0 = corner(comp.u0, comp.v0);
      let p1 = corner(comp.u1, comp.v0);
      let p2 = corner(comp.u1, comp.v1);
      let p3 = corner(comp.u0, comp.v1);

      // Black info panel below the band, white-backed portrait above it.
      const above = stripStats(frame, p0, p1, p3, -0.9);
      const below = stripStats(frame, p0, p1, p3, 0.9);
      const score = below[0] - above[0] + (above[1] - below[1]);
      if (score < 0) {
        const q = [p2, p3, p0, p1] as [Pt, Pt, Pt, Pt];
        [p0, p1, p2, p3] = q;
      }
      const oriented = Math.abs(score) >= 0.4;

      const longLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const shortLen = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
      const warpW = Math.max(32, Math.round((WARP_HEIGHT * longLen) / shortLen));
      const raw = warp(frame, p0, p1, p3, warpW);
      const white = whiteFraction(raw, textLevel);
      if (white < 0.04 || white > whiteMax) continue;

      const t = tighten(raw, warpW, WARP_HEIGHT);
      const out = toOutputHeight(t.rgb, warpW, t.h);
      const xs = [p0, p1, p2, p3].map((p) => p[0]);
      const ys = [p0, p1, p2, p3].map((p) => p[1]);
      const touchesEdge =
        Math.min(...xs) < 2 ||
        Math.min(...ys) < 2 ||
        Math.max(...xs) > frame.width - 3 ||
        Math.max(...ys) > frame.height - 3;
      const metrics: BandMetrics = {
        bandLong: longLen,
        sharpness: laplacianVariance(out.rgb, out.w, OUT_HEIGHT),
        whiteShare: whiteFraction(out.rgb, 240),
        meanLuma: lumaMean(out.rgb),
        touchesEdge,
      };
      return {
        rgb: stretchLevels(out.rgb),
        width: out.w,
        height: OUT_HEIGHT,
        oriented,
        quad: [p0, p1, p2, p3],
        metrics,
        hint: hintFor(metrics, frame.width),
      };
    }
  }
  return null;
}

function hintFor(m: BandMetrics, frameWidth: number): BandHint {
  if (m.touchesEdge) return "cut-off";
  if (m.bandLong < MIN_LONG_FRACTION * frameWidth) return "move-closer";
  if (m.whiteShare > MAX_WHITE_SHARE) return "reduce-glare";
  // Hints are advice for the person holding the card. Nothing here stops a band from being read.
  return "ok";
}
