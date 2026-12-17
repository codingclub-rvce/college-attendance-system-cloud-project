/**
 * Camera helpers for phones whose browser preview does not autofocus or expose well.
 * The advanced track controls (focus, exposure, torch, zoom) are Chrome-on-Android features and
 * are not in the TypeScript DOM types, so they are read and applied through narrow casts.
 */

interface Range {
  min: number;
  max: number;
  step: number;
}

export interface CameraCaps {
  focusModes: string[];
  exposureModes: string[];
  whiteBalanceModes: string[];
  exposureCompensation: Range | null;
  zoom: Range | null;
  torch: boolean;
  pointsOfInterest: boolean;
}

type AnyCaps = Record<string, unknown>;

const asRange = (v: unknown): Range | null => {
  const r = v as Partial<Range> | undefined;
  return r && typeof r.min === "number" && typeof r.max === "number"
    ? { min: r.min, max: r.max, step: r.step || 0.1 }
    : null;
};
const asList = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

export function readCaps(track: MediaStreamTrack): CameraCaps {
  const caps = ((track as unknown as { getCapabilities?: () => AnyCaps }).getCapabilities?.() ??
    {}) as AnyCaps;
  return {
    focusModes: asList(caps.focusMode),
    exposureModes: asList(caps.exposureMode),
    whiteBalanceModes: asList(caps.whiteBalanceMode),
    exposureCompensation: asRange(caps.exposureCompensation),
    zoom: asRange(caps.zoom),
    torch: caps.torch === true,
    pointsOfInterest: "pointsOfInterest" in caps,
  };
}

/** Apply one advanced constraint; unsupported ones must not break the rest. */
export async function applyOne(
  track: MediaStreamTrack,
  constraint: Record<string, unknown>,
): Promise<boolean> {
  try {
    await track.applyConstraints({ advanced: [constraint] } as unknown as MediaTrackConstraints);
    return true;
  } catch {
    return false;
  }
}

export function clampToRange(value: number, r: Range): number {
  const stepped = Math.round((value - r.min) / r.step) * r.step + r.min;
  return Math.min(r.max, Math.max(r.min, Number(stepped.toFixed(3))));
}

/** Default exposure bias: a little darker, because white text on a glossy red band blows out. */
export const DEFAULT_EXPOSURE_BIAS = -1;

/** Returns human-readable notes on what was switched on. */
export async function applyDefaults(track: MediaStreamTrack, caps: CameraCaps): Promise<string[]> {
  const notes: string[] = [];
  if (
    caps.focusModes.includes("continuous") &&
    (await applyOne(track, { focusMode: "continuous" }))
  ) {
    notes.push("continuous focus");
  }
  if (
    caps.exposureModes.includes("continuous") &&
    (await applyOne(track, { exposureMode: "continuous" }))
  ) {
    notes.push("continuous exposure");
  }
  if (
    caps.whiteBalanceModes.includes("continuous") &&
    (await applyOne(track, { whiteBalanceMode: "continuous" }))
  ) {
    notes.push("continuous white balance");
  }
  if (caps.exposureCompensation) {
    const bias = clampToRange(DEFAULT_EXPOSURE_BIAS, caps.exposureCompensation);
    if (await applyOne(track, { exposureCompensation: bias })) notes.push(`exposure ${bias}`);
  }
  return notes;
}

/** Ask the camera to refocus once on a tapped point (0..1 coordinates), then resume continuous focus. */
export async function focusOnce(
  track: MediaStreamTrack,
  caps: CameraCaps,
  x: number,
  y: number,
): Promise<boolean> {
  const mode = caps.focusModes.includes("single-shot")
    ? "single-shot"
    : caps.focusModes.includes("continuous")
      ? "continuous"
      : null;
  if (!mode) return false;
  let ok = false;
  if (caps.pointsOfInterest)
    ok = await applyOne(track, { pointsOfInterest: [{ x, y }], focusMode: mode });
  if (!ok) ok = await applyOne(track, { focusMode: mode });
  if (ok && mode === "single-shot" && caps.focusModes.includes("continuous")) {
    window.setTimeout(() => void applyOne(track, { focusMode: "continuous" }), 1500);
  }
  return ok;
}

/** Rear cameras by label. Labels are only filled in after camera permission is granted. */
export async function backCameras(): Promise<MediaDeviceInfo[]> {
  const all = await navigator.mediaDevices.enumerateDevices();
  return all.filter((d) => d.kind === "videoinput" && !/front|user|facetime/i.test(d.label));
}

/**
 * Some phones open a fixed-focus lens (ultra-wide or depth) for facingMode "environment".
 * Probe the other rear cameras and return the first one that reports continuous autofocus.
 * The current stream must already be stopped: most phones open only one camera at a time.
 */
export async function findAutofocusCamera(exclude: string): Promise<string | null> {
  for (const cam of await backCameras()) {
    if (cam.deviceId === exclude) continue;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: cam.deviceId } },
        audio: false,
      });
      const track = stream.getVideoTracks()[0];
      const ok = track ? readCaps(track).focusModes.includes("continuous") : false;
      stream.getTracks().forEach((t) => t.stop());
      if (ok) return cam.deviceId;
    } catch {
      // A lens that cannot open is skipped.
    }
  }
  return null;
}

type ImageCaptureCtor = new (track: MediaStreamTrack) => { takePhoto: () => Promise<Blob> };

export function imageCaptureSupported(): boolean {
  return (
    typeof (window as unknown as { ImageCapture?: ImageCaptureCtor }).ImageCapture === "function"
  );
}

/** Take a still through the phone's photo pipeline, which usually focuses and exposes better than video. */
export async function takeStill(track: MediaStreamTrack): Promise<Blob> {
  const IC = (window as unknown as { ImageCapture?: ImageCaptureCtor }).ImageCapture;
  if (!IC) throw new Error("ImageCapture is not supported");
  return new IC(track).takePhoto();
}

/** Decode a photo to RGBA, at full resolution up to maxWidth (4096 keeps phone photos whole). Honors EXIF orientation. */
export async function blobToFrame(
  blob: Blob,
  maxWidth = 4096,
): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxWidth / bmp.width);
  const width = Math.round(bmp.width * scale);
  const height = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas is not available");
  ctx.drawImage(bmp, 0, 0, width, height);
  bmp.close();
  const img = ctx.getImageData(0, 0, width, height);
  return { data: img.data, width, height };
}
