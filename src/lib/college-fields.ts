export const ALLOWED_DEPARTMENTS = [
  "Aerospace Engineering",
  "Biotechnology",
  "Chemical Engineering",
  "Civil Engineering",
  "Computer Science and Engineering",
  "Computer Science and Engineering (Artificial Intelligence & Machine Learning)",
  "Computer Science and Engineering (Cyber Security)",
  "Computer Science and Engineering (Data Science)",
  "Electrical and Electronics Engineering",
  "Electronics and Communication Engineering",
  "Electronics and Instrumentation Engineering",
  "Electronics and Telecommunication Engineering",
  "Industrial Engineering and Management",
  "Information Science and Engineering",
  "Mechanical Engineering",
] as const;

export type AllowedDepartment = (typeof ALLOWED_DEPARTMENTS)[number];

export const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export const SECTION_OPTIONS = ["A", "B", "C", "D"] as const;

/** JavaScript Date#getDay() index (0 = Sun .. 6 = Sat) ordered Mon..Sun for academic weeks. */
export const DAYS_OF_WEEK = [
  { value: 1, short: "Mon", label: "Monday" },
  { value: 2, short: "Tue", label: "Tuesday" },
  { value: 3, short: "Wed", label: "Wednesday" },
  { value: 4, short: "Thu", label: "Thursday" },
  { value: 5, short: "Fri", label: "Friday" },
  { value: 6, short: "Sat", label: "Saturday" },
  { value: 0, short: "Sun", label: "Sunday" },
] as const;

export function formatDaysOfWeek(days: readonly number[]): string {
  const order = new Map<number, number>(DAYS_OF_WEEK.map((d, i) => [d.value, i]));
  return [...days]
    .sort((a, b) => (order.get(a) ?? 9) - (order.get(b) ?? 9))
    .map((day) => DAYS_OF_WEEK.find((d) => d.value === day)?.short ?? String(day))
    .join(", ");
}
