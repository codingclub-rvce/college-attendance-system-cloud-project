import { findBand, hasRedCandidate, type BandResult } from "./band-finder";

/** Width of the thumbnail used to rule out views with no red in them. */
const PEEK_WIDTH = 192;

type Canvas2D = OffscreenCanvas | HTMLCanvasElement;
type Ctx2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function makeCanvas(w: number, h: number): Canvas2D {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function context(c: Canvas2D): Ctx2D | null {
  return c.getContext("2d", { willReadFrequently: true }) as Ctx2D | null;
}

/** What to look at: a rectangle of a video frame, read at `outW` x `outH`. */
export interface FrameSource {
  image: CanvasImageSource;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  outW: number;
  outH: number;
}

export interface Analysis {
  band: BandResult | null;
  ms: number;
}

/**
 * Finds the band in a camera frame. With no red in view it only looks at a thumbnail; otherwise
 * it reads the whole frame and searches all of it, every time.
 */
export class FrameAnalyzer {
  private peek: Canvas2D | null = null;
  private cap: Canvas2D | null = null;

  analyze(src: FrameSource): Analysis {
    const t0 = performance.now();
    if (!this.redInView(src)) return { band: null, ms: performance.now() - t0 };
    return { band: this.search(src), ms: performance.now() - t0 };
  }

  private redInView(src: FrameSource): boolean {
    const c = (this.peek ??= makeCanvas(PEEK_WIDTH, 1));
    const h = Math.max(1, Math.round((PEEK_WIDTH * src.sh) / src.sw));
    if (c.width !== PEEK_WIDTH || c.height !== h) {
      c.width = PEEK_WIDTH;
      c.height = h;
    }
    const ctx = context(c);
    if (!ctx) return true;
    ctx.drawImage(src.image, src.sx, src.sy, src.sw, src.sh, 0, 0, PEEK_WIDTH, h);
    return hasRedCandidate(ctx.getImageData(0, 0, PEEK_WIDTH, h), 1);
  }

  private search(src: FrameSource): BandResult | null {
    const c = (this.cap ??= makeCanvas(src.outW, src.outH));
    if (c.width !== src.outW || c.height !== src.outH) {
      c.width = src.outW;
      c.height = src.outH;
    }
    const ctx = context(c);
    if (!ctx) return null;
    ctx.drawImage(src.image, src.sx, src.sy, src.sw, src.sh, 0, 0, src.outW, src.outH);
    return findBand(ctx.getImageData(0, 0, src.outW, src.outH));
  }
}
