import { isStudentIdShape } from "./grammar";

/**
 * Department codes seen in RVCE Student IDs. Only used to label a scanned ID on the test page;
 * an unknown code is shown as-is rather than guessed.
 */
const DEPARTMENTS: Record<string, string> = {
  AI: "AI and Machine Learning",
  AS: "Aerospace",
  BT: "Biotechnology",
  CD: "CSE (Data Science)",
  CH: "Chemical",
  CS: "Computer Science",
  CV: "Civil",
  CY: "CSE (Cyber Security)",
  EC: "Electronics and Communication",
  EE: "Electrical and Electronics",
  EI: "Electronics and Instrumentation",
  ET: "Electronics and Telecommunication",
  IM: "Industrial Engineering and Management",
  IS: "Information Science",
  ME: "Mechanical",
};

export interface StudentIdParts {
  /** Admission year, for example 2024. */
  year: number;
  /** Two-letter department code from the ID. */
  code: string;
  /** Department name when the code is known, otherwise null. */
  department: string | null;
  /** Three-digit serial, kept as text to preserve leading zeros. */
  serial: string;
}

/** Split a Student ID into the facts it encodes. Returns null when the value is not an ID. */
export function studentIdParts(value: string): StudentIdParts | null {
  if (!isStudentIdShape(value)) return null;
  const code = value.slice(7, 9);
  return {
    year: 2000 + Number(value.slice(4, 6)),
    code,
    department: DEPARTMENTS[code] ?? null,
    serial: value.slice(9),
  };
}

/**
 * Placeholder name for the test page until the student roster is connected. Deterministic so the
 * same ID always shows the same placeholder; obviously not a real person.
 */
export function sampleName(value: string): string {
  let h = 0;
  for (let i = 0; i < value.length; i++) h = (h * 31 + value.charCodeAt(i)) >>> 0;
  return `Sample Student ${String.fromCharCode(65 + (h % 26))}`;
}
