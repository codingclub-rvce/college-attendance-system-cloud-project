"use client";
import { STUDENT_LABELS } from "./contracts";
import type { ImportPreviewRow } from "./import-contracts";
import { RosterDialog } from "./roster-dialog";

export function RemovalConfirmation({
  rows,
  onConfirm,
  onCancel,
  returnFocus,
}: {
  rows: ImportPreviewRow[];
  onConfirm: () => void;
  onCancel: () => void;
  returnFocus?: HTMLElement | null;
}) {
  const groups = [
    ...new Set(
      rows.map((row) =>
        row.status === "skip" ? "Skipped" : row.status === "error" ? "Excluded" : "Ready to add",
      ),
    ),
  ].join(", ");
  return (
    <RosterDialog
      title={`Remove ${rows.length} ${rows.length === 1 ? "row" : "rows"} from this import?`}
      label="Confirm row removal"
      onCancel={onCancel}
      returnFocus={returnFocus}
    >
      <div className="website-form">
        <p>
          {groups}: {rows.length} selected row(s).
        </p>
        {rows.length === 1 && (
          <p>
            {rows[0]!.name || "Name not provided"} · USN {rows[0]!.usn || "not provided"} · Student
            ID {rows[0]!.studentId || "not provided"}
          </p>
        )}
        <p>
          Only the selected rows will be removed from this import. Saved students and attendance
          will remain unchanged.
        </p>
        <div className="website-scanner-actions">
          <button className="sx-primary website-action" type="button" onClick={onConfirm}>
            Confirm removal
          </button>
          <button className="sx-secondary website-action" type="button" onClick={onCancel}>
            Cancel removal
          </button>
        </div>
      </div>
    </RosterDialog>
  );
}

export function RosterReview({
  rows,
  disabled,
  onEdit,
  onRemove,
}: {
  rows: ImportPreviewRow[];
  disabled: boolean;
  onEdit: (row: number, trigger: HTMLButtonElement) => void;
  onRemove: (rows: number[], trigger: HTMLButtonElement) => void;
}) {
  return (
    <div role="region" aria-label="Roster preview" className="roster-groups">
      {(
        [
          ["skip", "Skipped", "No skipped rows."],
          ["error", "Excluded", "No excluded rows."],
          ["create", "Ready to add", "No students ready to add."],
        ] as const
      ).map(([status, label, empty]) => {
        const group = rows.filter((row) => row.status === status);
        return (
          <section key={status} className="website-panel website-form" aria-label={`${label} rows`}>
            <div className="website-header">
              <h2>
                {label} ({group.length})
              </h2>
              {status !== "create" && group.length > 0 && (
                <button
                  className="sx-secondary website-action"
                  type="button"
                  disabled={disabled}
                  onClick={(event) =>
                    onRemove(
                      group.map((row) => row.row),
                      event.currentTarget,
                    )
                  }
                >
                  Remove all {label.toLowerCase()} from import
                </button>
              )}
            </div>
            {status === "skip" && group.length > 0 && (
              <p className="website-muted">
                These students already exist with identical details. Removing these rows affects
                only this import.
              </p>
            )}
            {group.length === 0 ? (
              <p className="website-muted">{empty}</p>
            ) : (
              <div
                className="website-table-scroll roster-preview"
                tabIndex={0}
                role="region"
                aria-label={`${label} row details`}
              >
                <table className="website-table">
                  <caption>
                    {label} rows and reasons. Edit or remove rows from this import, then recheck.
                  </caption>
                  <thead>
                    <tr>
                      {["Row / actions", "Student / reason", "USN", "Student ID", "Profile"].map(
                        (text) => (
                          <th scope="col" key={text}>
                            {text}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {group.map((row) => (
                      <tr key={row.row}>
                        <td className="roster-row-action">
                          <span>Row {row.row}</span>
                          <div className="roster-actions">
                            <button
                              className="roster-action"
                              aria-label={`Edit row ${row.row}`}
                              data-edit-row={row.row}
                              type="button"
                              disabled={disabled}
                              onClick={(event) => onEdit(row.row, event.currentTarget)}
                            >
                              Edit
                            </button>
                            <button
                              className="roster-action"
                              aria-label={`Remove row ${row.row} from import`}
                              type="button"
                              disabled={disabled}
                              onClick={(event) => onRemove([row.row], event.currentTarget)}
                            >
                              Remove
                            </button>
                          </div>
                        </td>
                        <td>
                          <strong>{row.name || "Not provided"}</strong>
                          <p className="roster-row-reason">{row.message}</p>
                        </td>
                        <td>{row.usn || "Not provided"}</td>
                        <td>{row.studentId || "Not provided"}</td>
                        <td>
                          {row.profile && (
                            <details>
                              <summary>View profile</summary>
                              <dl>
                                {Object.entries(row.profile).map(([key, value]) => (
                                  <div key={key}>
                                    <dt>{STUDENT_LABELS[key as keyof typeof STUDENT_LABELS]}</dt>
                                    <dd>{String(value ?? "Not recorded")}</dd>
                                  </div>
                                ))}
                              </dl>
                            </details>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
