/**
 * Student ID grammar: RVCE + 2-digit admission year + B + 2 letters + 3-digit serial.
 * Mirrors the RVCE card pattern ^RVCE(\d{2})(B[A-Z]{2})\d{3}$.
 */
export const STUDENT_ID_PATTERN = /^RVCE\d{2}B[A-Z]{2}\d{3}$/;

const DIGITS = "0123456789".split("");
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

/** Allowed characters for each of the 12 positions of the value. */
export const STUDENT_ID_SLOTS: readonly (readonly string[])[] = [
  ["R"],
  ["V"],
  ["C"],
  ["E"],
  DIGITS,
  DIGITS,
  ["B"],
  LETTERS,
  LETTERS,
  DIGITS,
  DIGITS,
  DIGITS,
];

export const STUDENT_ID_LENGTH = STUDENT_ID_SLOTS.length;

export function isStudentIdShape(value: string): boolean {
  return STUDENT_ID_PATTERN.test(value);
}
