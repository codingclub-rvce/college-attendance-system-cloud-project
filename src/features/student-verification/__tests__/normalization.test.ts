import { describe, expect, it } from "vitest";
import { hasControlCharacters, normalizeIdentifier } from "../normalization";

describe("identifier normalization", () => {
  it("trims whitespace and uppercases characters strictly", () => {
    expect(normalizeIdentifier("  1rv24is001  ")).toBe("1RV24IS001");
    expect(normalizeIdentifier("\trvce24bis012\n")).toBe("RVCE24BIS012");
  });

  it("preserves ambiguous glyphs without O/0 or I/1 substitution", () => {
    expect(normalizeIdentifier("o0i1l")).toBe("O0I1L");
  });

  it("detects ASCII control characters", () => {
    expect(hasControlCharacters("1RV24IS001")).toBe(false);
    expect(hasControlCharacters("1RV24IS\x00001")).toBe(true);
    expect(hasControlCharacters("1RV24IS\n001")).toBe(true);
    expect(hasControlCharacters("1RV24IS\x7f")).toBe(true);
  });
});
