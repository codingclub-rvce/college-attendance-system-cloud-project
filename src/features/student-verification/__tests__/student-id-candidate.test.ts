import { describe, expect, it } from "vitest";
import { extractStudentIdCandidate } from "../student-id-candidate";

describe("extractStudentIdCandidate", () => {
  it("accepts clean printed RVCE student card IDs", () => {
    expect(extractStudentIdCandidate("  rvce24bis042  ")).toBe("RVCE24BIS042");
    expect(extractStudentIdCandidate("RVCE25BCS108")).toBe("RVCE25BCS108");
  });

  it("extracts standard 12-character card ID embedded in barcode payloads", () => {
    expect(extractStudentIdCandidate("ID:RVCE24BIS019|2028")).toBe("RVCE24BIS019");
    expect(extractStudentIdCandidate("RVCE 24/RVCE24BCS007")).toBe("RVCE24BCS007");
  });

  it("rejects unrelated strings", () => {
    expect(extractStudentIdCandidate("1RV24IS001")).toBeNull();
    expect(extractStudentIdCandidate("")).toBeNull();
    expect(extractStudentIdCandidate("HELLO")).toBeNull();
  });
});
