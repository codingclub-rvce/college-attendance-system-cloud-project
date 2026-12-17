export interface GeneratedOccurrence {
  date: string;
  startsAt: Date;
  endsAt: Date;
  attendanceOpensAt: Date;
  attendanceClosesAt: Date;
}

export const MAX_COURSE_OCCURRENCES = 120;
const IST_OFFSET_MS = 330 * 60_000;

function parseYmd(ymd: string): { year: number; month: number; day: number } {
  const match = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) throw new Error(`Invalid calendar date: ${ymd}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date: ${ymd}`);
  }
  return { year, month, day };
}

function formatUtcYmd(date: Date): string {
  return [
    String(date.getUTCFullYear()).padStart(4, "0"),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

export function istInstant(ymd: string, hhmm: string): Date {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) {
    throw new Error(`Invalid time: ${hhmm}`);
  }
  parseYmd(ymd);
  return new Date(`${ymd}T${hhmm}:00+05:30`);
}

export function todayIstYmd(now: Date = new Date()): string {
  return formatUtcYmd(new Date(now.getTime() + IST_OFFSET_MS));
}

export function addDaysYmd(ymd: string, days: number): string {
  const { year, month, day } = parseYmd(ymd);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return formatUtcYmd(date);
}

/**
 * Generates weekly recurring class occurrences in IST (+05:30) from termStartDate through
 * termEndDate inclusive, matching the requested daysOfWeek (0 = Sunday .. 6 = Saturday).
 * Attendance opens 10 minutes before class starts and closes 15 minutes after it ends.
 */
export function generateWeeklyOccurrences(params: {
  termStartDate: string;
  termEndDate: string;
  daysOfWeek: readonly number[];
  startTime: string;
  endTime: string;
  maxOccurrences?: number;
}): GeneratedOccurrence[] {
  const { termStartDate, termEndDate, daysOfWeek, startTime, endTime } = params;
  const cap = params.maxOccurrences ?? MAX_COURSE_OCCURRENCES;
  if (termEndDate < termStartDate) {
    throw new Error("Term end date must not precede term start date.");
  }
  if (endTime <= startTime) {
    throw new Error("Class end time must be later than start time.");
  }
  const daySet = new Set(daysOfWeek);
  for (const d of daySet) {
    if (!Number.isInteger(d) || d < 0 || d > 6) {
      throw new Error(`Invalid day of week: ${d}`);
    }
  }
  if (daySet.size === 0) {
    throw new Error("Select at least one weekday.");
  }

  const startParsed = parseYmd(termStartDate);
  const endParsed = parseYmd(termEndDate);
  let cursor = new Date(Date.UTC(startParsed.year, startParsed.month - 1, startParsed.day));
  const endUtc = new Date(Date.UTC(endParsed.year, endParsed.month - 1, endParsed.day));

  const occurrences: GeneratedOccurrence[] = [];
  while (cursor.getTime() <= endUtc.getTime()) {
    if (daySet.has(cursor.getUTCDay())) {
      const ymd = formatUtcYmd(cursor);
      const startsAt = istInstant(ymd, startTime);
      const endsAt = istInstant(ymd, endTime);
      occurrences.push({
        date: ymd,
        startsAt,
        endsAt,
        attendanceOpensAt: new Date(startsAt.getTime() - 10 * 60_000),
        attendanceClosesAt: new Date(endsAt.getTime() + 15 * 60_000),
      });
      if (occurrences.length >= cap) break;
    }
    cursor = new Date(cursor.getTime() + 86_400_000);
  }
  return occurrences;
}
