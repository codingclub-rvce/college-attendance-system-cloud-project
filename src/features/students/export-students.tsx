"use client";
import { useRef, useState } from "react";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { Button } from "@/features/faculty-ui/button";
import { CheckboxRow } from "@/features/faculty-ui/checkbox";
import { SideDrawer } from "@/features/faculty-ui/drawer";
import type { StudentFilters } from "./contracts";
import {
  DEFAULT_EXPORT_COLUMNS,
  EXPORT_COLUMNS,
  EXPORT_KEYS,
  type ExportColumn,
} from "./export-contracts";

export function ExportStudents({ filters }: { filters: StudentFilters }) {
  const [columns, setColumns] = useState<ExportColumn[]>(DEFAULT_EXPORT_COLUMNS);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);

  async function download() {
    if (busy.current || !columns.length) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/v1/faculty/students/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filters, columns }),
      });
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error?.message ?? "Could not export students.");
      }
      if (!response.headers.get("content-type")?.includes("text/csv")) {
        throw new Error("The CSV download could not be confirmed.");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "rvce-students.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export students. Try again.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <SideDrawer
      title="Export students"
      description="Every student matching the applied filters, up to 10,000 records."
      trigger="Export"
      icon={DownloadSimpleIcon}
      footer={() => (
        <>
          <p className="website-muted" role="alert" hidden={!error}>
            {error}
          </p>
          <Button
            variant="primary"
            type="button"
            icon={DownloadSimpleIcon}
            fx="down"
            busy={pending}
            disabled={pending || !columns.length}
            aria-busy={pending}
            onClick={() => void download()}
          >
            {pending ? "Preparing CSV…" : "Download filtered CSV"}
          </Button>
        </>
      )}
    >
      {() => (
        <fieldset className="check-list" disabled={pending}>
          <legend>Choose export columns</legend>
          <div className="check-list-actions">
            <button type="button" onClick={() => setColumns([...EXPORT_KEYS])}>
              Select all
            </button>
            <button type="button" onClick={() => setColumns([])}>
              Clear
            </button>
          </div>
          {EXPORT_KEYS.map((key) => (
            <CheckboxRow
              key={key}
              checked={columns.includes(key)}
              onCheckedChange={(checked) =>
                setColumns((previous) =>
                  checked
                    ? EXPORT_KEYS.filter((item) => previous.includes(item) || item === key)
                    : previous.filter((item) => item !== key),
                )
              }
            >
              {EXPORT_COLUMNS[key]}
            </CheckboxRow>
          ))}
        </fieldset>
      )}
    </SideDrawer>
  );
}
