import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import jpeg from "jpeg-js";
import { describe, expect, it } from "vitest";
import { findBand } from "../band-finder";

const SAMPLES = path.resolve(process.cwd(), "samples");
const have = existsSync(SAMPLES) && readdirSync(SAMPLES).some((f) => f.endsWith(".jpeg"));

describe.skipIf(!have)("band finder on local sample photos", () => {
  const files = have
    ? readdirSync(SAMPLES)
        .filter((f) => f.endsWith(".jpeg"))
        .sort((a, b) => parseInt(a) - parseInt(b))
    : [];
  for (const f of files) {
    it(`finds a band in ${f}`, () => {
      const img = jpeg.decode(readFileSync(path.join(SAMPLES, f)), {
        useTArray: true,
        formatAsRGBA: true,
      });
      const band = findBand({ data: img.data, width: img.width, height: img.height });
      console.log(
        f,
        band
          ? `${band.width}x48 oriented=${band.oriented} sharp=${band.metrics.sharpness.toFixed(0)} white=${band.metrics.whiteShare.toFixed(2)} long=${band.metrics.bandLong.toFixed(0)} hint=${band.hint}`
          : "none",
      );
      expect(band).not.toBeNull();
    });
  }
});
