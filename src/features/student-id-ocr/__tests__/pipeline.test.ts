import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import jpeg from "jpeg-js";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { findBand } from "../band-finder";
import { recognizeBand } from "../recognizer";

const SAMPLES = path.resolve(process.cwd(), "samples");
const MODEL = path.resolve(
  process.env.STUDENT_ID_OCR_MODEL_DIR ?? "models/student-id-ocr",
  "PP-OCRv5_mobile_rec.onnx",
);
const have =
  existsSync(SAMPLES) && readdirSync(SAMPLES).some((f) => f.endsWith(".jpeg")) && existsSync(MODEL);
// Every local sample photo shows the same card; the labels file lives next to them.
const TRUTH = "RVCE24BIS083";

describe.skipIf(!have)("sample photos end to end (band finder, then recogniser)", () => {
  it("reads the card without ever confidently reading a wrong ID", async () => {
    const files = readdirSync(SAMPLES)
      .filter((f) => f.endsWith(".jpeg"))
      .sort((a, b) => parseInt(a) - parseInt(b));
    let correct = 0;
    let wrong = 0;
    const rows: string[] = [];
    for (const f of files) {
      const img = jpeg.decode(readFileSync(path.join(SAMPLES, f)), {
        useTArray: true,
        formatAsRGBA: true,
      });
      const band = findBand({ data: img.data, width: img.width, height: img.height });
      if (!band) {
        rows.push(`${f} no band`);
        continue;
      }
      const r = await recognizeBand(band.rgb, band.width, !band.oriented);
      if (r.confident && r.value === TRUTH) correct++;
      if (r.confident && r.value !== TRUTH) wrong++;
      rows.push(
        `${f} ${r.value} mean=${r.meanProb.toFixed(2)} min=${r.minProb.toFixed(2)} conf=${r.confident} scale=${r.scale} ${r.ms}ms ${r.value === TRUTH ? "OK" : "MISS"}`,
      );
    }
    console.log(rows.join("\n"));
    console.log(`confident correct ${correct}/${files.length}, confident wrong ${wrong}`);
    expect(wrong).toBe(0);
    expect(correct).toBeGreaterThanOrEqual(7);
  }, 120_000);
});
