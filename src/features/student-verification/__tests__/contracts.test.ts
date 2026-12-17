import { describe, expect, it } from "vitest";
import { StudentVerificationDataSchema, StudentVerificationRequestSchema } from "../contracts";

describe("student verification contracts", () => {
  it("accepts strict usn and student_id lookup payloads", () => {
    expect(
      StudentVerificationRequestSchema.safeParse({
        identifier: { type: "usn", value: "1RV24IS001" },
      }).success,
    ).toBe(true);

    expect(
      StudentVerificationRequestSchema.safeParse({
        identifier: { type: "student_id", value: "RVCE24BIS001" },
      }).success,
    ).toBe(true);
  });

  it("rejects unknown fields on request body or identifier", () => {
    expect(
      StudentVerificationRequestSchema.safeParse({
        identifier: { type: "student_id", value: "RVCE24BIS001", source: "ocr" },
      }).success,
    ).toBe(false);

    expect(
      StudentVerificationRequestSchema.safeParse({
        identifier: { type: "usn", value: "1RV24IS001" },
        extra: true,
      }).success,
    ).toBe(false);
  });

  it("validates privacy-safe response payloads with timetable", () => {
    const enrolled = StudentVerificationDataSchema.safeParse({
      isEnrolled: true,
      studentStatus: "enrolled",
      department: "Information Science and Engineering",
      semester: 5,
      section: "A",
      courses: [
        {
          id: "course-1",
          code: "IS352IA",
          title: "Cloud Computing",
          room: "ISE-301",
          daysOfWeek: [1, 3, 5],
          startTime: "09:00",
          endTime: "10:00",
          facultyName: "Dr. Ananya Rao",
        },
      ],
      upcomingClasses: [
        {
          id: "class-1",
          title: "IS352IA: Cloud Computing",
          courseCode: "IS352IA",
          room: "ISE-301",
          startsAt: "2026-12-21T03:30:00.000Z",
          endsAt: "2026-12-21T04:30:00.000Z",
          state: "scheduled",
        },
      ],
    });
    expect(enrolled.success).toBe(true);

    const notFound = StudentVerificationDataSchema.safeParse({
      isEnrolled: false,
      studentStatus: null,
      department: null,
      semester: null,
      section: null,
      courses: [],
      upcomingClasses: [],
    });
    expect(notFound.success).toBe(true);
  });
});
