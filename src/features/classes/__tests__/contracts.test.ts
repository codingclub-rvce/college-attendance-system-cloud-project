import { describe, expect, it } from "vitest";
import { validateCreateClassInput, validateListQuery } from "../contracts";

describe("class session contracts", () => {
  it("validates create class payload with courseCode and room", () => {
    const result = validateCreateClassInput({
      title: "Cloud Computing Guest Lecture",
      courseCode: "is352ia",
      room: "IEM Auditorium",
      startsAt: "2026-10-12T10:00:00+05:30",
      endsAt: "2026-10-12T11:30:00+05:30",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.courseCode).toBe("IS352IA");
      expect(result.data.room).toBe("IEM Auditorium");
      // Default attendance opens 10 mins early and closes 15 mins after end
      expect(result.data.attendanceOpensAt.toISOString()).toBe("2026-10-12T04:20:00.000Z");
      expect(result.data.attendanceClosesAt.toISOString()).toBe("2026-10-12T06:15:00.000Z");
    }
  });

  it("parses date range query parameters cleanly", () => {
    const params = new URLSearchParams({
      from: "2026-10-12T00:00:00+05:30",
      to: "2026-10-19T00:00:00+05:30",
    });
    const parsed = validateListQuery(params);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.query.from).toBeInstanceOf(Date);
      expect(parsed.query.to).toBeInstanceOf(Date);
    }
  });
});
