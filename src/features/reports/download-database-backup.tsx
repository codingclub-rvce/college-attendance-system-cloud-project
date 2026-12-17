"use client";

import { useRef, useState } from "react";
import { DatabaseIcon, DownloadSimpleIcon } from "@phosphor-icons/react";
import { Button } from "@/features/faculty-ui/button";
import { SideDrawer } from "@/features/faculty-ui/drawer";

export function DownloadDatabaseBackup() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const busy = useRef(false);

  async function download() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/v1/faculty/database/backup", {
        method: "POST",
      });
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error?.message ?? "Could not create database backup.");
      }
      const disposition = response.headers.get("content-disposition") ?? "";
      const filenameMatch = disposition.match(/filename="([^"]+)"/);
      const filename = filenameMatch?.[1] ?? "rvce-attendance-backup.sql";
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(`Downloaded ${filename}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Database backup failed.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <SideDrawer
      title="Database backup"
      description="Create a plain SQL PostgreSQL dump of faculty, students, courses, classes, attendance, and audit records."
      trigger="Backup SQL"
      icon={DatabaseIcon}
      footer={() => (
        <Button
          type="button"
          variant="primary"
          icon={DownloadSimpleIcon}
          disabled={pending}
          busy={pending}
          onClick={() => void download()}
        >
          {pending ? "Preparing backup…" : "Download SQL dump"}
        </Button>
      )}
    >
      {() => (
        <div className="website-form">
          <p className="website-muted">
            Requires <code>pg_dump</code> to be installed in the runtime container. Store downloaded
            SQL backups securely outside public storage.
          </p>
          {error && (
            <p className="website-error" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="website-status" role="status">
              {message}
            </p>
          )}
        </div>
      )}
    </SideDrawer>
  );
}
