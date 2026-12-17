import { describe, expect, it } from "vitest";
import { CreateCourseInput } from "../contracts";
import {
  addDaysYmd,
  generateWeeklyOccurrences,
  istInstant,
  MAX_COURSE_OCCURRENCES,
} from "../schedule";

describe("weekly course schedule generator", () => {
  it("generates matching IST occurrences across weekdays inclusively", () => {
    // 2026-08-03 is Monday, 2026-08-09 is Sunday
    const occurrences = generateWeeklyOccurrences({
      termStartDate: "2026-08-03",
      termEndDate: "2026-08-09",
      daysOfWeek: [1, 3, 5], // Mon, Wed, Fri
      startTime: "09:00",
      endTime: "10:00",
    });

    expect(occurrences.map((o) => o.date)).toEqual(["2026-08-03", "2026-08-05", "2026-08-07"]);
    // 09:00 IST = 03:30 UTC
    expect(occurrences[0]!.startsAt.toISOString()).toBe("2026-08-03T03:30:00.000Z");
    expect(occurrences[0]!.endsAt.toISOString()).toBe("2026-08-03T04:30:00.000Z");
    // Attendance opens 10 mins prior, closes 15 mins after
    expect(occurrences[0]!.attendanceOpensAt.toISOString()).toBe("2026-08-03T03:20:00.000Z");
    expect(occurrences[0]!.attendanceClosesAt.toISOString()).toBe("2026-08-03T04:45:00.000Z");
  });

  it("caps occurrences cleanly at MAX_COURSE_OCCURRENCES", () => {
    const occurrences = generateWeeklyOccurrences({
      termStartDate: "2026-01-01",
      termEndDate: "2026-12-31",
      daysOfWeek: [1, 2, 3, 4, 5],
      startTime: "10:00",
      endTime: "11:00",
    });
    expect(occurrences.length).toBe(MAX_COURSE_OCCURRENCES);
  });

  it("handles month/leap boundaries and rejects invalid calendars or inverted times", () => {
    expect(addDaysYmd("2024-02-28", 2)).toBe("2024-03-01");
    expect(addDaysYmd("2025-02-28", 1)).toBe("2025-03-01");
    expect(() => istInstant("2025-02-29", "09:00")).toThrow();
    expect(() =>
      generateWeeklyOccurrences({
        termStartDate: "2026-09-10",
        termEndDate: "2026-09-01",
        daysOfWeek: [1],
        startTime: "09:00",
        endTime: "10:00",
      }),
    ).toThrow();
    expect(() =>
      generateWeeklyOccurrences({
        termStartDate: "2026-09-01",
        termEndDate: "2026-09-10",
        daysOfWeek: [1],
        startTime: "11:00",
        endTime: "10:00",
      }),
    ).toThrow();
  });

  it("validates CreateCourseInput schema bounds", () => {
    const valid = CreateCourseInput.safeParse({
      code: "is352ia",
      title: "Cloud Computing",
      department: "Information Science and Engineering",
      semester: 5,
      section: "a",
      room: "ISE-301",
      daysOfWeek: [1, 3, 1],
      startTime: "09:00",
      endTime: "10:00",
      termStartDate: "2026-08-03",
      termEndDate: "2026-11-30",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.code).toBe("IS352IA");
      expect(valid.data.section).toBe("A");
      expect(valid.data.daysOfWeek).toEqual([1, 3]);
    }
  });
});
