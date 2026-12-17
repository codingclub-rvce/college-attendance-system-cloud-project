export const ROSTER_COLUMNS = [
  "full_name",
  "usn",
  "student_id",
  "department",
  "semester",
  "section",
  "graduation_year",
  "email",
  "phone",
  "status",
] as const;

export function parseCsv(source: string): string[][] {
  const text = source.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let closedQuote = false;
  function addField() {
    row.push(field);
    field = "";
    closedQuote = false;
  }
  function addRow() {
    addField();
    if (row.some((value) => value !== "")) rows.push(row);
    row = [];
  }

  for (let index = 0; index < text.length; index++) {
    const char = text[index]!;
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index++;
        } else {
          quoted = false;
          closedQuote = true;
        }
      } else {
        field += char;
      }
    } else if (char === ",") {
      addField();
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index++;
      addRow();
    } else if (closedQuote) {
      throw new Error("Unexpected text after a quoted CSV field.");
    } else if (char === '"') {
      if (field !== "") throw new Error("A quote must start at the beginning of a CSV field.");
      quoted = true;
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error("A quoted CSV field was not closed.");
  if (field !== "" || row.length > 0 || closedQuote) addRow();
  return rows;
}

export function csvCell(value: string | number) {
  let text = String(value);
  if (/^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function serializeCsv(rows: string[][]) {
  return (
    rows
      .map((row) => row.map((value) => '"' + value.replaceAll('"', '""') + '"').join(","))
      .join("\r\n") + "\r\n"
  );
}

/** Remove logical data rows from the draft only; never touches stored students. */
export function removeCsvRows(source: string, rowNumbers: readonly number[]) {
  const records = parseCsv(source);
  const removed = new Set(rowNumbers);
  return serializeCsv(records.filter((_, index) => index === 0 || !removed.has(index + 1)));
}
