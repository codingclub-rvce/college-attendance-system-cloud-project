import { describe, expect, it } from "vitest";
import { csvCell, parseCsv, removeCsvRows, serializeCsv } from "../csv";

describe("student roster CSV utilities", () => {
  it("parses UTF-8 BOM, quoted commas, and CRLF line endings", () => {
    const input = '\uFEFFfull_name,usn,student_id\r\n"Rao, Ananya",1RV24IS001,RVCE24BIS001\r\n';
    expect(parseCsv(input)).toEqual([
      ["full_name", "usn", "student_id"],
      ["Rao, Ananya", "1RV24IS001", "RVCE24BIS001"],
    ]);
  });

  it("neutralizes spreadsheet formula prefixes on CSV export cells", () => {
    expect(csvCell("=CMD()")).toBe('"\'=CMD()"');
    expect(csvCell("+123")).toBe('"\'+123"');
    expect(csvCell("1RV24IS001")).toBe('"1RV24IS001"');
  });

  it("removes discarded draft rows while preserving header", () => {
    const source = serializeCsv([
      ["full_name", "student_id"],
      ["Alice", "RVCE24BIS001"],
      ["Bob", "RVCE24BIS002"],
    ]);
    const filtered = removeCsvRows(source, [2]);
    expect(parseCsv(filtered)).toEqual([
      ["full_name", "student_id"],
      ["Bob", "RVCE24BIS002"],
    ]);
  });
});
