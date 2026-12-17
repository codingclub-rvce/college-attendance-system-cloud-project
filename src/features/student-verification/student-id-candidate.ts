/** Accept a standalone RVCE card payload or the known format embedded in barcode text. */
export function extractStudentIdCandidate(text: string): string | null {
  const value = text.trim().toUpperCase();
  if (/^RVCE\d{2}[A-Z][A-Z0-9]{1,56}$/.test(value)) return value;
  const match = value.match(/(^|[^A-Z0-9])(RVCE\d{2}B[A-Z]{2}\d{3})(?=$|[^A-Z0-9])/);
  return match?.[2] ?? null;
}
