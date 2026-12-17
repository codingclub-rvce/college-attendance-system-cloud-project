import { describe, expect, it } from "vitest";
import { voteReadings } from "../vote";

describe("voteReadings", () => {
  it("outvotes a single misread character", () => {
    expect(
      voteReadings([
        { value: "RVCE24BIS083", meanProb: 0.66 },
        { value: "RVCE24BIS081", meanProb: 0.6 },
        { value: "RVCE24BIS083", meanProb: 0.64 },
      ]),
    ).toBe("RVCE24BIS083");
  });

  it("waits for enough reads", () => {
    expect(
      voteReadings([
        { value: "RVCE24BIS083", meanProb: 0.66 },
        { value: "RVCE24BIS083", meanProb: 0.6 },
      ]),
    ).toBeNull();
  });

  it("refuses when the reads disagree too much", () => {
    expect(
      voteReadings([
        { value: "RVCE24BIS083", meanProb: 0.6 },
        { value: "RVCE24BIS081", meanProb: 0.6 },
        { value: "RVCE24BIS087", meanProb: 0.6 },
      ]),
    ).toBeNull();
  });

  it("ignores low-confidence and malformed reads", () => {
    expect(
      voteReadings([
        { value: "RVCE24BIS083", meanProb: 0.66 },
        { value: "RVCE24BIS08", meanProb: 0.9 },
        { value: "RVCE24BIS081", meanProb: 0.2 },
        { value: "RVCE24BIS083", meanProb: 0.62 },
      ]),
    ).toBeNull();
  });
});
