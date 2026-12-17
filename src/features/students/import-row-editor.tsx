"use client";
import { ReportSelect } from "@/features/reports/report-fields";
import { useState, type FormEvent } from "react";
import { ALLOWED_DEPARTMENTS, SEMESTERS } from "@/lib/college-fields";
import { parseCsv, ROSTER_COLUMNS, serializeCsv } from "./csv";
import { STUDENT_LABELS } from "./contracts";
import { RosterDialog } from "./roster-dialog";

export const COLUMN_FIELDS = {
  full_name: "fullName",
  usn: "usn",
  student_id: "studentId",
  department: "department",
  semester: "semester",
  section: "section",
  graduation_year: "graduationYear",
  email: "email",
  phone: "phone",
  status: "status",
} as const;

export function ImportRowEditor({
  csv,
  row,
  disabled,
  onSave,
  onCancel,
  returnFocus,
}: {
  csv: string;
  row: number;
  disabled: boolean;
  onSave: (csv: string) => void;
  onCancel: () => void;
  returnFocus?: HTMLElement | null;
}) {
  const [error, setError] = useState("");
  const records = parseCsv(csv);
  const header = records[0]!.map((value) => value.trim());
  const record = records[row - 1]!;
  const values = Object.fromEntries(header.map((key, i) => [key, record[i] ?? ""]));

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const fields = new FormData(event.currentTarget);
    const columns = [...header];
    const rows = records.map((value) => [...value]);
    rows[0] = columns;
    rows[row - 1] = columns.map((key) => String(fields.get(key) ?? ""));
    const updated = serializeCsv(rows);
    if (new TextEncoder().encode(updated).length > 240000) {
      setError("The edited CSV exceeds 240 KB. Use a smaller batch.");
      return;
    }
    onSave(updated);
  }

  return (
    <RosterDialog
      title={`Edit row ${row}`}
      label={`Edit CSV row ${row}`}
      onCancel={onCancel}
      returnFocus={returnFocus}
      disabled={disabled}
    >
      <form className="website-form" onSubmit={save}>
        <fieldset disabled={disabled}>
          <div className="website-time-fields">
            {ROSTER_COLUMNS.filter((key) => header.includes(key)).map((key) => {
              const current = values[key] ?? "";
              if (key === "department" || key === "status" || key === "semester") {
                const options: readonly string[] =
                  key === "department"
                    ? ALLOWED_DEPARTMENTS
                    : key === "semester"
                      ? SEMESTERS.map(String)
                      : ["enrolled", "inactive"];
                return (
                  <ReportSelect
                    key={key}
                    name={key}
                    label={STUDENT_LABELS[COLUMN_FIELDS[key]]}
                    defaultValue={current}
                    options={[
                      { value: "", label: "Select a value" },
                      ...options.map((value) => ({ value, label: value })),
                      ...(current && !options.includes(current)
                        ? [{ value: current, label: `${current} (invalid)` }]
                        : []),
                    ]}
                  />
                );
              }
              return (
                <label key={key}>
                  {STUDENT_LABELS[COLUMN_FIELDS[key]]}
                  <input
                    name={key}
                    defaultValue={current}
                    maxLength={key === "email" ? 254 : key === "full_name" ? 160 : 64}
                    autoComplete="off"
                  />
                </label>
              );
            })}
          </div>
        </fieldset>
        <p className="website-muted">
          Full name and Student ID are required. Saving recalculates the preview and duplicate
          checks.
        </p>
        <div className="website-scanner-actions">
          <button className="sx-primary website-action" disabled={disabled}>
            Save row and recheck
          </button>
          <button
            type="button"
            className="sx-secondary website-action"
            disabled={disabled}
            onClick={onCancel}
          >
            Cancel row edit
          </button>
        </div>
        {error && (
          <p role="alert" className="website-error">
            {error}
          </p>
        )}
      </form>
    </RosterDialog>
  );
}
