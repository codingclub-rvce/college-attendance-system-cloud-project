/**
 * Canonical normalization and validation helpers for college identifiers.
 *
 * Requirements:
 * - Trim leading/trailing whitespace.
 * - Uppercase all characters.
 * - Reject control characters (\x00-\x1F, \x7F).
 * - Length between 1 and 64 characters.
 * - NEVER substitute O/0, I/1 or similar characters.
 * - NEVER strip internal punctuation or fuzzy-match.
 */

export function hasControlCharacters(value: string): boolean {
  return /[\x00-\x1F\x7F]/.test(value);
}

export function normalizeIdentifier(value: string): string {
  return value.trim().toUpperCase();
}
