import { describe, expect, it } from "vitest";
import { sampleName, studentIdParts } from "../student-id-parts";

describe("studentIdParts", () => {
  it("splits a Student ID into year, department and serial", () => {
    expect(studentIdParts("RVCE24BIS083")).toEqual({
      year: 2024,
      code: "IS",
      department: "Information Science",
      serial: "083",
    });
  });

  it("keeps an unknown department code without guessing a name", () => {
    expect(studentIdParts("RVCE23BZZ001")).toMatchObject({ code: "ZZ", department: null });
  });

  it("rejects values that are not Student IDs", () => {
    expect(studentIdParts("RVCE24IS083")).toBeNull();
    expect(studentIdParts("")).toBeNull();
  });
});

describe("sampleName", () => {
  it("is deterministic and clearly a placeholder", () => {
    expect(sampleName("RVCE24BIS083")).toBe(sampleName("RVCE24BIS083"));
    expect(sampleName("RVCE24BIS083")).toMatch(/^Sample Student/);
  });
});
