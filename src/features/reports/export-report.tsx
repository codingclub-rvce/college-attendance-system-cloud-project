"use client";

import { useRef, useState } from "react";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { Button } from "@/features/faculty-ui/button";
import { SideDrawer } from "@/features/faculty-ui/drawer";
import type { ReportFilters } from "./contracts";

export function ExportReport({ filters }: { filters: ReportFilters }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);

  async function download() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/v1/faculty/reports/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(filters),
      });
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error?.message ?? "Could not export report.");
      }
      if (!response.headers.get("content-type")?.includes("text/csv")) {
        throw new Error("The CSV download could not be confirmed.");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "rvce-attendance.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export report. Try again.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <SideDrawer
      title="Export attendance CSV"
      description="Downloads every check-in matching the current filters (up to 10,000 rows)."
      trigger="Export"
      icon={DownloadSimpleIcon}
      footer={() => (
        <Button
          type="button"
          variant="primary"
          icon={DownloadSimpleIcon}
          disabled={pending}
          busy={pending}
          onClick={() => void download()}
        >
          {pending ? "Exporting…" : "Download CSV"}
        </Button>
      )}
    >
      {() => (
        <div className="website-form">
          <p className="website-muted">
            Includes class details, student USN, branch, semester, section, check-in timestamp
            (UTC), input method (Barcode / OCR / Typed USN), and attendance state.
          </p>
          {error && (
            <p className="website-error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </SideDrawer>
  );
}
