"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { z } from "zod";
import {
  STUDENT_FIELDS,
  StudentRecordSchema,
  type StudentInput,
  type StudentRecord,
} from "./contracts";

export function StudentSaveCheck({
  expected,
  studentRecordId,
  onConfirmed,
  onReturn,
}: {
  expected: StudentInput;
  studentRecordId?: string;
  onConfirmed: (student: StudentRecord) => void;
  onReturn: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [records, setRecords] = useState<StudentRecord[] | null>(null);
  const [error, setError] = useState("");
  const busy = useRef(false);

  async function check() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    setRecords(null);
    try {
      const query = new URLSearchParams();
      if (expected.usn) query.set("usn", expected.usn);
      query.set("studentId", expected.studentId);
      const response = await fetch(
        studentRecordId
          ? `/api/v1/faculty/students/${studentRecordId}`
          : `/api/v1/faculty/students/lookup?${query}`,
        { cache: "no-store" },
      );
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error?.message ?? "Could not read the saved student record.");
      }
      const result = z
        .array(StudentRecordSchema)
        .safeParse(studentRecordId ? [body.data?.student] : body.data?.students);
      if (!result.success) {
        throw new Error("The stored record could not be confirmed. Try checking again.");
      }
      const matching = result.data.find(
        (row) => !row.archivedAt && STUDENT_FIELDS.every((key) => row[key] === expected[key]),
      );
      if (matching) {
        onConfirmed(matching);
        return;
      }
      setRecords(result.data);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not check the saved record. Try again.",
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <section className="website-panel website-form" aria-label="Unconfirmed student save">
      <h2>Save unconfirmed</h2>
      <p>
        Your draft is preserved. The request may already have saved this student. Check the stored
        record before sending another save.
      </p>
      <button
        type="button"
        className="sx-secondary website-action"
        disabled={pending}
        onClick={() => void check()}
      >
        {pending ? "Checking…" : "Check saved student"}
      </button>
      {records && (
        <>
          {records.length ? (
            <>
              <p>The stored details differ from this draft. Review the record before continuing.</p>
              <ul>
                {records.map((row) => (
                  <li key={row.id}>
                    <Link
                      className="website-link"
                      href={`/faculty/students/${row.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {row.fullName} · {row.usn ?? "No USN"} · {row.studentId}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>
              No record using either identifier was found. A delayed save could still complete;
              duplicate checks apply if you retry.
            </p>
          )}
          {studentRecordId ? (
            <button
              className="sx-secondary website-action"
              type="button"
              onClick={() => window.location.reload()}
            >
              Reload current student record
            </button>
          ) : (
            <button className="sx-secondary website-action" type="button" onClick={onReturn}>
              Return to draft after checking
            </button>
          )}
        </>
      )}
      {error && (
        <p className="website-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
