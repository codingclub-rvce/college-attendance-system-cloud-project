/** Small raw-RGB helpers so the server needs no image library. Pixels are row-major R,G,B bytes. */

const g = (a: ArrayLike<number>, i: number): number => a[i] as number;

export function rotate180(rgb: Uint8Array): Uint8Array {
  const out = new Uint8Array(rgb.length);
  const px = rgb.length / 3;
  for (let i = 0; i < px; i++) {
    const j = px - 1 - i;
    out[j * 3] = g(rgb, i * 3);
    out[j * 3 + 1] = g(rgb, i * 3 + 1);
    out[j * 3 + 2] = g(rgb, i * 3 + 2);
  }
  return out;
}

/** Bilinear resize to a new width, keeping the height. */
export function resizeWidth(
  rgb: Uint8Array,
  width: number,
  height: number,
  newWidth: number,
): Uint8Array {
  const out = new Uint8Array(newWidth * height * 3);
  const scale = width / newWidth;
  for (let x = 0; x < newWidth; x++) {
    const sx = Math.min(width - 1, Math.max(0, (x + 0.5) * scale - 0.5));
    const x0 = Math.floor(sx);
    const x1 = Math.min(width - 1, x0 + 1);
    const f = sx - x0;
    for (let y = 0; y < height; y++) {
      for (let c = 0; c < 3; c++) {
        const a = g(rgb, (y * width + x0) * 3 + c);
        const b = g(rgb, (y * width + x1) * 3 + c);
        out[(y * newWidth + x) * 3 + c] = Math.round(a + (b - a) * f);
      }
    }
  }
  return out;
}
