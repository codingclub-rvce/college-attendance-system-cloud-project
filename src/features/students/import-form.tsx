"use client";
import { useRef, useState } from "react";
import {
  ArrowCounterClockwiseIcon,
  DownloadSimpleIcon,
  EyeIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import { Button } from "@/features/faculty-ui/button";
import { parseCsv, removeCsvRows, ROSTER_COLUMNS } from "./csv";
import { ImportRowEditor } from "./import-row-editor";
import { RemovalConfirmation, RosterReview } from "./roster-review";
import {
  ImportPreviewSchema,
  ImportResultSchema,
  type ImportPreview,
  type ImportPreviewRow,
  type ImportResult,
} from "./import-contracts";

const emptyPreview: ImportPreview = { rows: [], reviewToken: "" };
const renumber = (rows: ImportPreviewRow[]) =>
  rows.map((row, index) => ({ ...row, row: index + 2 }));

export function ImportForm() {
  const [csv, setCsv] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [removal, setRemoval] = useState<number[] | null>(null);
  const [removalTrigger, setRemovalTrigger] = useState<HTMLElement | null>(null);
  const [editingTrigger, setEditingTrigger] = useState<HTMLElement | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [fresh, setFresh] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [added, setAdded] = useState(0);
  const [removed, setRemoved] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState<"preview" | "commit" | null>(null);
  const [reading, setReading] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const generation = useRef(0);
  const previewSummary = useRef<HTMLParagraphElement>(null);

  async function fetchPreview(source: string) {
    if (parseCsv(source).length < 2) return emptyPreview;
    const response = await fetch("/api/v1/faculty/students/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "preview", csv: source }),
    });
    const body = await response.json();
    if (!response.ok) {
      throw new Error(body.error?.message ?? "Could not preview this CSV. Try again.");
    }
    return ImportPreviewSchema.parse(body.data);
  }

  async function review(source = csv, retained?: ImportPreviewRow[], focusRow?: number) {
    if (busy.current || reading || unknown) return;
    busy.current = true;
    setPending("preview");
    setError("");
    setConfirmed(false);
    setFresh(false);
    setEditing(null);
    setCsv(source);
    if (retained) setPreview({ rows: renumber(retained), reviewToken: "" });
    else setPreview((previous) => (previous ? { ...previous, reviewToken: "" } : null));
    try {
      const next = await fetchPreview(source);
      setPreview(next);
      setFresh(true);
      requestAnimationFrame(() => {
        if (focusRow !== undefined) {
          document
            .querySelector<HTMLElement>(`[data-edit-row="${focusRow}"]`)
            ?.focus({ preventScroll: true });
        } else {
          previewSummary.current?.focus();
        }
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not preview this CSV. Try again.");
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  async function commit() {
    if (
      busy.current ||
      reading ||
      !confirmed ||
      !preview ||
      (!fresh && !unknown) ||
      editing !== null ||
      removal !== null
    ) {
      return;
    }
    const reviewed = preview;
    busy.current = true;
    setPending("commit");
    setError("");
    try {
      const response = await fetch("/api/v1/faculty/students/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "commit",
          csv,
          reviewToken: reviewed.reviewToken,
          confirmed: true,
        }),
      });
      if (response.status >= 500 || response.status === 408) setUnknown(true);
      const body = await response.json();
      if (!response.ok) {
        if (response.status === 409) {
          setFresh(false);
          setUnknown(false);
          setConfirmed(false);
        }
        setError(body.error?.message ?? "The import could not be confirmed.");
        return;
      }
      const saved = ImportResultSchema.parse(body.data);
      const creates = reviewed.rows.filter((row) => row.status === "create");
      if (
        saved.total !== reviewed.rows.length ||
        saved.created !== creates.length ||
        saved.skipped !== reviewed.rows.filter((row) => row.status === "skip").length ||
        saved.failed !== reviewed.rows.filter((row) => row.status === "error").length
      ) {
        throw new Error("Unconfirmed import receipt");
      }
      const remaining = removeCsvRows(
        csv,
        creates.map((row) => row.row),
      );
      const retained = renumber(reviewed.rows.filter((row) => row.status !== "create"));
      setResult(saved);
      setAdded((previous) => previous + saved.created);
      setUnknown(false);
      setConfirmed(false);
      setFresh(false);
      setCsv(remaining);
      setPreview({ rows: retained, reviewToken: "" });
      try {
        setPreview(await fetchPreview(remaining));
        setFresh(true);
      } catch {
        setError(
          "Students were saved, but the remaining preview could not be refreshed. Press Preview roster to recheck.",
        );
      }
      requestAnimationFrame(() => previewSummary.current?.focus());
    } catch {
      setUnknown(true);
      setError("Import outcome unconfirmed. Check or retry this same reviewed import.");
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  function removeRows(rowNumbers: number[]) {
    if (busy.current || reading || unknown || editing !== null || !preview) return;
    const selected = new Set(rowNumbers);
    const validRows = preview.rows.filter((row) => selected.has(row.row));
    if (!validRows.length) return;
    setRemoved((previous) => previous + validRows.length);
    void review(
      removeCsvRows(
        csv,
        validRows.map((row) => row.row),
      ),
      preview.rows.filter((row) => !selected.has(row.row)),
    );
  }

  function template() {
    const url = URL.createObjectURL(
      new Blob([ROSTER_COLUMNS.join(",") + "\r\n"], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "rvce-students-template.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const ready = preview?.rows.filter((row) => row.status === "create").length ?? 0;
  const skipped = preview?.rows.filter((row) => row.status === "skip").length ?? 0;
  const excluded = preview?.rows.filter((row) => row.status === "error").length ?? 0;
  const locked = Boolean(pending) || unknown || editing !== null || removal !== null;

  return (
    <div className="website-form">
      <p>
        Preview your student roster CSV, fix or remove rows, then import ready students. Full name
        and Student ID are required. Skipped rows already exist; excluded rows need attention.
      </p>
      <Button type="button" icon={DownloadSimpleIcon} fx="down" onClick={template}>
        Download CSV template
      </Button>
      <label>
        Student roster CSV
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={Boolean(pending) || unknown || removal !== null}
          onChange={async (event) => {
            const current = ++generation.current;
            setCsv("");
            setEditing(null);
            setPreview(null);
            setResult(null);
            setAdded(0);
            setRemoved(0);
            setFresh(false);
            setConfirmed(false);
            setError("");
            setReading(false);
            const file = event.target.files?.[0];
            if (!file) return;
            if (!file.name.toLowerCase().endsWith(".csv")) {
              setError("Save the workbook as CSV UTF-8 (.csv), then select that file.");
              return;
            }
            if (file.size > 240000) {
              setError("Use a CSV no larger than 240 KB.");
              return;
            }
            setReading(true);
            try {
              const value = await file.text();
              if (generation.current === current) setCsv(value);
            } catch {
              if (generation.current === current) {
                setError("The file could not be read. Select it again.");
              }
            } finally {
              if (generation.current === current) setReading(false);
            }
          }}
        />
      </label>
      <p className="website-muted">
        Up to 500 rows and 240 KB. Use enrolled or inactive for status, 1–8 for semester, and a
        canonical RVCE department name.
      </p>
      <Button
        variant="primary"
        type="button"
        icon={EyeIcon}
        fx="pop"
        busy={pending === "preview" || reading}
        disabled={
          Boolean(pending) || reading || unknown || !csv || editing !== null || removal !== null
        }
        aria-busy={pending === "preview" || reading}
        onClick={() => void review()}
      >
        {reading ? "Reading file…" : pending === "preview" ? "Checking roster…" : "Preview roster"}
      </Button>
      {result && (
        <p role="status">
          Last import complete. {result.created} created, {result.skipped} skipped, {result.failed}{" "}
          excluded out of {result.total} rows.
        </p>
      )}
      {removed > 0 && (
        <p className="website-muted">
          {removed} row(s) removed from this import. Saved students are unchanged.
        </p>
      )}
      {preview && (
        <>
          <p ref={previewSummary} tabIndex={-1} aria-live="polite">
            {ready} ready · {skipped} skipped · {excluded} excluded
          </p>
          {fresh && !ready && !excluded && !pending && !unknown && (
            <p role="status">
              {added > 0
                ? `All remaining students have been added or were already present. ${added} added during this review.`
                : skipped
                  ? "All remaining students already exist. Nothing new to add."
                  : "No rows remain in this import."}
            </p>
          )}
          {removal && (
            <RemovalConfirmation
              returnFocus={removalTrigger}
              rows={preview.rows.filter((row) => removal.includes(row.row))}
              onConfirm={() => {
                const selected = removal;
                setRemoval(null);
                removeRows(selected);
              }}
              onCancel={() => {
                setRemoval(null);
                requestAnimationFrame(() => removalTrigger?.focus({ preventScroll: true }));
              }}
            />
          )}
          <RosterReview
            rows={preview.rows}
            disabled={locked}
            onEdit={(row, trigger) => {
              if (!busy.current && !unknown) {
                setEditingTrigger(trigger);
                setConfirmed(false);
                setEditing(row);
              }
            }}
            onRemove={(selected, trigger) => {
              if (!busy.current && !reading && !unknown && editing === null && !removal) {
                setRemovalTrigger(trigger);
                setRemoval(selected);
              }
            }}
          />
          {ready > 0 && (
            <>
              <label className="website-checkbox">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={locked || !fresh}
                  onChange={(event) => setConfirmed(event.target.checked)}
                />
                <span>
                  I confirm these student records should be added to the college roster. Skipped and
                  excluded rows will remain available for review.
                </span>
              </label>
              <Button
                variant="primary"
                type="button"
                icon={UploadSimpleIcon}
                fx="up"
                busy={pending === "commit"}
                disabled={locked || !fresh || !confirmed}
                aria-busy={pending === "commit"}
                onClick={() => void commit()}
              >
                {pending === "commit" ? "Importing students…" : "Import ready students"}
              </Button>
            </>
          )}
        </>
      )}
      {editing !== null && (
        <ImportRowEditor
          key={editing}
          csv={csv}
          row={editing}
          returnFocus={editingTrigger}
          disabled={Boolean(pending)}
          onCancel={() => setEditing(null)}
          onSave={(updated) => void review(updated, undefined, editing)}
        />
      )}
      {unknown && (
        <section className="website-panel website-form" aria-label="Unconfirmed CSV import">
          <h2>Import unconfirmed</h2>
          <p>
            Your reviewed file is preserved. Checking or retrying the same import returns its saved
            receipt if it already completed; it will not add the same batch twice.
          </p>
          <Button
            type="button"
            icon={ArrowCounterClockwiseIcon}
            fx="spin"
            disabled={Boolean(pending)}
            aria-busy={pending === "commit"}
            onClick={() => void commit()}
          >
            Check or retry same import
          </Button>
        </section>
      )}
      {error && (
        <p className="website-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
