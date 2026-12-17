import { describe, expect, it } from "vitest";
import {
  SOA_SERVICE_CATALOG,
  SYLLABUS_UNITS,
  UNIT5_PLATFORM_MATRIX,
  calculateCloudonomicsAndCapacity,
} from "../syllabus-data";

describe("cloud computing syllabus mapping data", () => {
  it("covers all 5 course syllabus units with folder citations", () => {
    expect(SYLLABUS_UNITS.map((u) => u.key)).toEqual([
      "unit-1",
      "unit-2",
      "unit-3",
      "unit-4",
      "unit-5",
    ]);
    for (const unit of SYLLABUS_UNITS) {
      expect(unit.folderFiles.length).toBeGreaterThan(0);
      expect(unit.mappings.length).toBeGreaterThanOrEqual(4);
    }
    expect(SOA_SERVICE_CATALOG.length).toBeGreaterThanOrEqual(5);
    expect(UNIT5_PLATFORM_MATRIX.length).toBe(5);
  });

  it("models Unit I Cloudonomics savings and Unit IV capacity baselines cleanly", () => {
    const lowLoad = calculateCloudonomicsAndCapacity({
      simultaneousClasses: 10,
      studentsPerClass: 60,
      activeHoursPerDay: 6,
      scannerMode: "barcode-usn",
      poolMax: 10,
    });
    const ocrLoad = calculateCloudonomicsAndCapacity({
      simultaneousClasses: 10,
      studentsPerClass: 60,
      activeHoursPerDay: 6,
      scannerMode: "band-ocr",
      poolMax: 10,
    });

    expect(lowLoad.totalDailyCheckIns).toBe(600);
    expect(lowLoad.rightSizedCloudCostUsd).toBeLessThan(lowLoad.fixedPeakCostUsd);
    expect(lowLoad.estimatedSavingsPercent).toBeGreaterThan(50);
    expect(ocrLoad.networkBandwidthKbps).toBeGreaterThan(lowLoad.networkBandwidthKbps);
    expect(ocrLoad.recommendedConnections).toBeGreaterThanOrEqual(2);
  });
});
