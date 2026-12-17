import { extractStudentIdCandidate } from "./student-id-candidate";

/** Part of the camera frame the scanner shows, in video pixels. */
export interface FrameCrop {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

type NativeDetector = {
  detect: (image: HTMLCanvasElement) => Promise<Array<{ format: string; rawValue: string }>>;
};
type NativeDetectorConstructor = {
  new (options: { formats: string[] }): NativeDetector;
  getSupportedFormats?: () => Promise<string[]>;
};
type ZbarModule = typeof import("@undecaf/zbar-wasm");

/** The strip of the visible frame searched for a barcode, as fractions of the frame. */
export const BARCODE_GUIDE = { left: 0.03, top: 0.34, right: 0.97, bottom: 0.66 };
const MAX_WIDTH = 1600;

function canvasOf(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

/** A centred, tighter view of `source`, so a small barcode fills more of what the decoder sees. */
function zoomCrop(source: HTMLCanvasElement, factor: number): HTMLCanvasElement | null {
  const width = Math.floor(source.width / factor);
  const height = Math.floor(source.height / factor);
  if (width < 1 || height < 1) return null;
  const out = canvasOf(Math.min(MAX_WIDTH, width), (height / width) * Math.min(MAX_WIDTH, width));
  const context = out.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.imageSmoothingEnabled = false;
  context.drawImage(
    source,
    (source.width - width) / 2,
    (source.height - height) / 2,
    width,
    height,
    0,
    0,
    out.width,
    out.height,
  );
  return out;
}

/**
 * Looks for the dense run of vertical edges a barcode makes anywhere in the frame, so the
 * decoder can be given a tight crop even when the barcode is not in the guide. Fractions of the
 * whole video frame.
 */
function findBarcodePattern(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
): { left: number; top: number; right: number; bottom: number } | null {
  if (!video.videoWidth || !video.videoHeight) return null;
  const width = 320;
  const height = 240;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(video, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;
  const gray = (offset: number) =>
    pixels[offset]! * 0.299 + pixels[offset + 1]! * 0.587 + pixels[offset + 2]! * 0.114;
  const rowEdges = new Uint16Array(height);
  const edgeXs: number[][] = Array.from({ length: height }, () => []);
  for (let y = 2; y < height - 2; y += 1) {
    let previous = gray((y * width + 1) * 4);
    for (let x = 2; x < width - 2; x += 1) {
      const value = gray((y * width + x) * 4);
      if (Math.abs(value - previous) > 48) {
        rowEdges[y] = rowEdges[y]! + 1;
        edgeXs[y]!.push(x);
      }
      previous = value;
    }
  }
  let peakRow = -1;
  let peakScore = 0;
  for (let y = 4; y < height - 4; y += 1) {
    const score =
      rowEdges[y - 2]! + rowEdges[y - 1]! + rowEdges[y]! + rowEdges[y + 1]! + rowEdges[y + 2]!;
    if (score > peakScore) {
      peakScore = score;
      peakRow = y;
    }
  }
  if (peakRow < 0 || peakScore < 75) return null;
  const minRowScore = Math.max(8, Math.floor((peakScore / 5) * 0.42));
  let top = peakRow;
  let bottom = peakRow;
  while (top > 3 && rowEdges[top - 1]! >= minRowScore) top -= 1;
  while (bottom < height - 4 && rowEdges[bottom + 1]! >= minRowScore) bottom += 1;
  if (bottom - top < 4) return null;
  let left = width;
  let right = 0;
  let luminanceTotal = 0;
  let brightPixels = 0;
  let pixelCount = 0;
  for (let y = top; y <= bottom; y += 1) {
    for (const x of edgeXs[y]!) {
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
    for (let x = 0; x < width; x += 1) {
      const value = gray((y * width + x) * 4);
      luminanceTotal += value;
      if (value > 170) brightPixels += 1;
      pixelCount += 1;
    }
  }
  const span = right - left;
  if (
    span < width * 0.22 ||
    span > width * 0.97 ||
    luminanceTotal / pixelCount < 92 ||
    brightPixels / pixelCount < 0.12
  )
    return null;
  const paddingX = Math.max(8, span * 0.16);
  const paddingY = Math.max(8, (bottom - top) * 0.55);
  return {
    left: Math.max(0, (left - paddingX) / width),
    top: Math.max(0, (top - paddingY) / height),
    right: Math.min(1, (right + paddingX) / width),
    bottom: Math.min(1, (bottom + paddingY) / height),
  };
}

/**
 * Reads the Code 128 barcode on a Student ID card from a live video frame, entirely in the
 * browser. ZBar (WebAssembly) always runs; the browser's own BarcodeDetector joins it where
 * available. Only a complete RVCE Student ID is returned; anything else is ignored.
 */
export class BarcodeDecoder {
  private zbar: ZbarModule | null = null;
  private native: NativeDetector | null = null;
  private readonly guide = canvasOf(1, 1);
  private readonly pattern = canvasOf(1, 1);
  private readonly ready: Promise<void>;

  constructor() {
    this.ready = this.init();
  }

  private async init() {
    this.zbar = await import("@undecaf/zbar-wasm");
    const Detector = (window as typeof window & { BarcodeDetector?: NativeDetectorConstructor })
      .BarcodeDetector;
    if (!Detector) return;
    try {
      const formats = Detector.getSupportedFormats
        ? await Detector.getSupportedFormats()
        : ["code_128"];
      if (formats.includes("code_128")) this.native = new Detector({ formats: ["code_128"] });
    } catch {
      // Native detection is optional; ZBar remains.
    }
  }

  /** Student ID found in the current frame, or null. `crop` is what the preview shows. */
  async decode(video: HTMLVideoElement, crop: FrameCrop): Promise<string | null> {
    await this.ready;
    const zbar = this.zbar;
    if (!zbar || !video.videoWidth) return null;

    const g = BARCODE_GUIDE;
    const sx = crop.sx + crop.sw * g.left;
    const sy = crop.sy + crop.sh * g.top;
    const sw = crop.sw * (g.right - g.left);
    const sh = crop.sh * (g.bottom - g.top);
    const scale = Math.min(1, MAX_WIDTH / sw);
    this.guide.width = Math.max(1, Math.round(sw * scale));
    this.guide.height = Math.max(1, Math.round(sh * scale));
    const context = this.guide.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    context.imageSmoothingEnabled = false;
    context.drawImage(video, sx, sy, sw, sh, 0, 0, this.guide.width, this.guide.height);

    const crops: HTMLCanvasElement[] = [this.guide];
    for (const factor of [1.6, 2.3]) {
      const zoomed = zoomCrop(this.guide, factor);
      if (zoomed) crops.push(zoomed);
    }
    const pattern = findBarcodePattern(video, this.pattern);
    if (pattern) {
      const pw = Math.max(1, Math.floor((pattern.right - pattern.left) * video.videoWidth));
      const ph = Math.max(1, Math.floor((pattern.bottom - pattern.top) * video.videoHeight));
      const tight = canvasOf(Math.min(MAX_WIDTH, pw), (ph / pw) * Math.min(MAX_WIDTH, pw));
      const tightContext = tight.getContext("2d", { willReadFrequently: true });
      if (tightContext) {
        tightContext.imageSmoothingEnabled = false;
        tightContext.drawImage(
          video,
          Math.floor(pattern.left * video.videoWidth),
          Math.floor(pattern.top * video.videoHeight),
          pw,
          ph,
          0,
          0,
          tight.width,
          tight.height,
        );
        crops.push(tight);
      }
    }

    const attempts = crops.flatMap((canvas) => {
      const image = canvas
        .getContext("2d", { willReadFrequently: true })
        ?.getImageData(0, 0, canvas.width, canvas.height);
      if (!image) return [];
      const found = (text: string) => {
        const id = extractStudentIdCandidate(text);
        if (!id) throw new Error("No Student ID in this crop");
        return id;
      };
      const tasks: Promise<string>[] = [
        zbar
          .scanImageData(image)
          .then((symbols) =>
            found(symbols.find((symbol) => /128/.test(symbol.typeName || ""))?.decode() ?? ""),
          ),
      ];
      if (this.native) {
        tasks.push(
          this.native
            .detect(canvas)
            .then((symbols) =>
              found(symbols.find((symbol) => symbol.format === "code_128")?.rawValue ?? ""),
            ),
        );
      }
      return tasks;
    });
    if (attempts.length === 0) return null;
    try {
      return await Promise.any(attempts);
    } catch {
      return null;
    }
  }
}
