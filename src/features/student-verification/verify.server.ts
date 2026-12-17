import "server-only";
import type { IdentifierType, StudentVerificationData } from "./contracts";
import { lookupStudentSchedule, type StudentLookupResult } from "./lookup.server";

export type StudentLookupFn = (
  type: IdentifierType,
  normalizedValue: string,
) => Promise<StudentLookupResult>;

/**
 * Public read-only student enrollment & weekly schedule verification.
 */
export async function verifyStudent(
  identifier: { type: IdentifierType; value: string },
  lookup: StudentLookupFn = lookupStudentSchedule,
): Promise<StudentVerificationData> {
  const result = await lookup(identifier.type, identifier.value);

  if (!result.found) {
    return {
      isEnrolled: false,
      studentStatus: null,
      department: null,
      semester: null,
      section: null,
      courses: [],
      upcomingClasses: [],
    };
  }

  if (result.status === "enrolled" || result.status === "inactive") {
    return {
      isEnrolled: true,
      studentStatus: result.status,
      department: result.department ?? null,
      semester: result.semester ?? null,
      section: result.section ?? null,
      courses: result.courses ?? [],
      upcomingClasses: result.upcomingClasses ?? [],
    };
  }

  throw new Error(`Invalid student status returned from lookup: ${result.status}`);
}
