"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { AsciiReveal } from "ascii-reveal";
import {
  CameraIcon,
  CheckCircleIcon,
  IdentificationCardIcon,
  KeyboardIcon,
  MoonIcon,
  SunIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { ScanTest, type ScanSource } from "@/features/student-id-ocr/scan-test";
import { useCameraSession } from "@/features/shared-camera/use-camera-session";
import { useSxTheme } from "@/features/shared-camera/use-sx-theme";
import { CollegeMark } from "@/features/brand/brand";
import { formatDaysOfWeek } from "@/lib/college-fields";
import {
  AttendanceResultSchema,
  type AttendeeIdentifier,
  type StudentStatus,
} from "@/features/attendance/contracts";
import {
  StudentVerificationDataSchema,
  type IdentifierType,
  type StudentCourseSchedule,
  type StudentUpcomingClass,
  type StudentVerificationData,
} from "./contracts";
import { hasControlCharacters, normalizeIdentifier } from "./normalization";
import { extractStudentIdCandidate } from "./student-id-candidate";
import "./verification.css";

type EntryMode = "ocr" | "barcode" | "manual";

type VerifyResponse = {
  data?: StudentVerificationData;
  error?: { code?: string; message?: string };
  meta?: { requestId?: string };
};

type VerifyOutcome =
  | { kind: "idle" }
  | { kind: "submitting" }
  | {
      kind: "verified";
      data: Extract<StudentVerificationData, { isEnrolled: true }>;
      requestId?: string;
    }
  | { kind: "not-found"; requestId?: string }
  | { kind: "unavailable"; message: string; retryAfterSeconds?: number; requestId?: string };

type AttendanceReview = {
  name: string;
  usn: string | null;
  studentId: string;
  department: string | null;
  semester: number | null;
  section: string | null;
  studentStatus: StudentStatus;
  enrolledInCourse: boolean | null;
  reviewToken: string;
  identifier: AttendeeIdentifier;
};

type AttendanceOutcome =
  | { kind: "idle" }
  | { kind: "submitting"; label: string }
  | { kind: "review"; review: AttendanceReview }
  | {
      kind: "confirmed";
      status: "recorded" | "already-recorded" | "voided";
      name: string;
      label: string;
    }
  | {
      kind: "rejected";
      reason: "not-found" | "ineligible" | "review-changed" | "class-closed";
      label: string;
    }
  | {
      kind: "unconfirmed";
      message: string;
      retryIdentifier?: AttendeeIdentifier;
      retryReviewToken?: string;
    };

const IST_DATE = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "Asia/Kolkata",
});

const IST_TIME = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

function validateManualValue(raw: string, type: IdentifierType): string | null {
  if (hasControlCharacters(raw)) return "Invalid control characters in identifier.";
  const normalized = normalizeIdentifier(raw);
  if (normalized.length < 1) {
    return type === "usn" ? "Enter the student USN." : "Enter the printed card Student ID.";
  }
  if (normalized.length > 64) return "Identifier must be 64 characters or fewer.";
  return null;
}

export function VerificationForm({
  mode = "verify",
  classId,
  classTitle,
  courseCode,
  room,
  onSessionExpired,
  headerAction,
}: {
  mode?: "verify" | "attendance";
  classId?: string;
  classTitle?: string;
  courseCode?: string | null;
  room?: string | null;
  onSessionExpired?: () => void;
  headerAction?: React.ReactNode;
}) {
  const attendanceMode = mode === "attendance";
  const { theme, isDark, toggle } = useSxTheme();
  const cameraSession = useCameraSession();
  const manualFieldId = useId();
  const manualErrorId = useId();

  const [entryMode, setEntryMode] = useState<EntryMode>("barcode");
  const [manualType, setManualType] = useState<IdentifierType>("usn");
  const [manualValue, setManualValue] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);
  const [verifyOutcome, setVerifyOutcome] = useState<VerifyOutcome>({ kind: "idle" });
  const [attendanceOutcome, setAttendanceOutcome] = useState<AttendanceOutcome>({ kind: "idle" });

  const abortRef = useRef<AbortController | null>(null);
  const lastCameraScanRef = useRef<{ value: string; at: number } | null>(null);
  const recordLockRef = useRef(false);

  const { stop: stopCamera } = cameraSession;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopCamera();
    };
  }, [stopCamera]);

  function switchMode(next: EntryMode) {
    if (next === "manual") cameraSession.stop();
    setManualError(null);
    setEntryMode(next);
  }

  const runPublicVerify = useCallback(async (type: IdentifierType, value: string) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setVerifyOutcome({ kind: "submitting" });

    try {
      const response = await fetch("/api/v1/students/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: { type, value } }),
        signal: controller.signal,
      });
      const json = (await response.json()) as VerifyResponse;
      const requestId = json.meta?.requestId;

      if (response.status === 429) {
        const retryHeader = Number(response.headers.get("Retry-After") ?? "60");
        setVerifyOutcome({
          kind: "unavailable",
          message: json.error?.message ?? "Too many verification checks. Wait a moment and retry.",
          retryAfterSeconds: Number.isFinite(retryHeader) ? retryHeader : 60,
          requestId,
        });
        return;
      }

      if (!response.ok || !json.data) {
        setVerifyOutcome({
          kind: "unavailable",
          message: json.error?.message ?? "Student verification is unavailable right now.",
          requestId,
        });
        return;
      }

      const parsed = StudentVerificationDataSchema.safeParse(json.data);
      if (!parsed.success) {
        setVerifyOutcome({
          kind: "unavailable",
          message: "Unexpected response while verifying student.",
          requestId,
        });
        return;
      }

      if (!parsed.data.isEnrolled) {
        setVerifyOutcome({ kind: "not-found", requestId });
      } else {
        setVerifyOutcome({ kind: "verified", data: parsed.data, requestId });
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setVerifyOutcome({
        kind: "unavailable",
        message: "Network error while checking student status. Retry.",
      });
    }
  }, []);

  const runAttendanceReview = useCallback(
    async (identifier: AttendeeIdentifier) => {
      if (!classId) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setAttendanceOutcome({ kind: "submitting", label: identifier.value });

      try {
        const response = await fetch(`/api/v1/scanner/${classId}/attendance`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "review", identifier }),
          signal: controller.signal,
        });
        const json = await response.json();

        if (response.status === 401) {
          onSessionExpired?.();
          setAttendanceOutcome({
            kind: "unconfirmed",
            message: "Scanner session expired. Sign in again to keep taking attendance.",
          });
          return;
        }
        if (response.status === 409) {
          setAttendanceOutcome({
            kind: "rejected",
            reason: "class-closed",
            label: identifier.value,
          });
          return;
        }
        if (!response.ok || !json.data) {
          setAttendanceOutcome({
            kind: "unconfirmed",
            message: json.error?.message ?? "Lookup failed. Retry checking this student.",
          });
          return;
        }

        const parsed = AttendanceResultSchema.safeParse(json.data);
        if (!parsed.success) {
          setAttendanceOutcome({
            kind: "unconfirmed",
            message: "Lookup response was incomplete. Retry.",
          });
          return;
        }

        const result = parsed.data;
        if (result.status === "review") {
          setAttendanceOutcome({
            kind: "review",
            review: { ...result, identifier },
          });
        } else if (result.status === "not-found" || result.status === "ineligible") {
          setAttendanceOutcome({
            kind: "rejected",
            reason: result.status,
            label: identifier.value,
          });
        } else if (result.status === "limited") {
          setAttendanceOutcome({
            kind: "unconfirmed",
            message: `Too many requests. Wait ${result.retryAfterSeconds}s before retrying.`,
          });
        } else if (result.status === "session-expired") {
          onSessionExpired?.();
        } else if (result.status === "class-closed") {
          setAttendanceOutcome({
            kind: "rejected",
            reason: "class-closed",
            label: identifier.value,
          });
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setAttendanceOutcome({
          kind: "unconfirmed",
          message: "Connection interrupted while looking up student. Try scanning again.",
        });
      }
    },
    [classId, onSessionExpired],
  );

  const confirmRecordAttendance = useCallback(
    async (identifier: AttendeeIdentifier, reviewToken: string, name: string) => {
      if (!classId || recordLockRef.current) return;
      recordLockRef.current = true;
      setAttendanceOutcome({ kind: "submitting", label: name });

      try {
        const response = await fetch(`/api/v1/scanner/${classId}/attendance`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "record", identifier, reviewToken }),
        });
        const json = await response.json();

        if (response.status === 401) {
          onSessionExpired?.();
          setAttendanceOutcome({
            kind: "unconfirmed",
            message: "Scanner session expired before confirmation. Unlock and verify if saved.",
          });
          return;
        }
        if (response.status === 409) {
          setAttendanceOutcome({
            kind: "rejected",
            reason: "class-closed",
            label: name,
          });
          return;
        }
        if (!response.ok || !json.data) {
          setAttendanceOutcome({
            kind: "unconfirmed",
            message:
              json.error?.message ??
              "Attendance save could not be confirmed. Retry check-in to confirm.",
            retryIdentifier: identifier,
            retryReviewToken: reviewToken,
          });
          return;
        }

        const parsed = AttendanceResultSchema.safeParse(json.data);
        if (!parsed.success) {
          setAttendanceOutcome({
            kind: "unconfirmed",
            message: "Confirmation response unreadable. Retry to verify saved state.",
            retryIdentifier: identifier,
            retryReviewToken: reviewToken,
          });
          return;
        }

        const result = parsed.data;
        if (
          result.status === "recorded" ||
          result.status === "already-recorded" ||
          result.status === "voided"
        ) {
          setAttendanceOutcome({
            kind: "confirmed",
            status: result.status,
            name,
            label: identifier.value,
          });
          if (entryMode === "manual") setManualValue("");
        } else if (
          result.status === "not-found" ||
          result.status === "ineligible" ||
          result.status === "review-changed" ||
          result.status === "class-closed"
        ) {
          setAttendanceOutcome({
            kind: "rejected",
            reason: result.status,
            label: name,
          });
        } else if (result.status === "session-expired") {
          onSessionExpired?.();
        } else if (result.status === "limited") {
          setAttendanceOutcome({
            kind: "unconfirmed",
            message: `Rate limit reached. Wait ${result.retryAfterSeconds}s and retry.`,
            retryIdentifier: identifier,
            retryReviewToken: reviewToken,
          });
        }
      } catch {
        setAttendanceOutcome({
          kind: "unconfirmed",
          message:
            "Request timed out or lost connection before confirmation. Retry to check or save safely.",
          retryIdentifier: identifier,
          retryReviewToken: reviewToken,
        });
      } finally {
        recordLockRef.current = false;
      }
    },
    [classId, entryMode, onSessionExpired],
  );

  const handleCandidateExtracted = useCallback(
    (candidate: string, source: ScanSource) => {
      const normalized = normalizeIdentifier(candidate);
      const extracted = extractStudentIdCandidate(normalized) ?? normalized;
      const now = Date.now();
      if (
        lastCameraScanRef.current &&
        lastCameraScanRef.current.value === extracted &&
        now - lastCameraScanRef.current.at < 1800
      ) {
        return;
      }
      lastCameraScanRef.current = { value: extracted, at: now };

      if (attendanceMode) {
        void runAttendanceReview({ type: "student_id", value: extracted, source });
      } else {
        void runPublicVerify("student_id", extracted);
      }
    },
    [attendanceMode, runAttendanceReview, runPublicVerify],
  );

  function handleManualSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = validateManualValue(manualValue, manualType);
    if (error) {
      setManualError(error);
      return;
    }
    setManualError(null);
    const normalized = normalizeIdentifier(manualValue);
    if (attendanceMode) {
      const identifier: AttendeeIdentifier =
        manualType === "usn"
          ? { type: "usn", value: normalized }
          : { type: "student_id", value: normalized };
      void runAttendanceReview(identifier);
    } else {
      void runPublicVerify(manualType, normalized);
    }
  }

  return (
    <div className="sx verify-theme" data-theme={theme ?? undefined}>
      <div className="sx-main verify-page-shell">
        <header className="verify-bar">
          <div className="sx-brand">
            <CollegeMark size="sm" />
            <div>
              <h1 className="sx-title">
                {attendanceMode
                  ? (classTitle ?? "Class attendance")
                  : "Student timetable & ID check"}
              </h1>
              {attendanceMode ? (
                <p className="sx-sub">
                  {[courseCode, room].filter(Boolean).join(" · ") || "Live class scanner"}
                </p>
              ) : (
                <p className="sx-sub">RV College of Engineering · Read-only verification</p>
              )}
            </div>
          </div>

          <div className="verify-result-actions">
            {headerAction}
            <button
              type="button"
              className="sx-theme verify-theme-switch"
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              onClick={toggle}
            >
              {isDark ? <SunIcon size={18} aria-hidden /> : <MoonIcon size={18} aria-hidden />}
            </button>
          </div>
        </header>

        <div className="sx-seg verify-modes" role="tablist" aria-label="Identification method">
          <button
            type="button"
            role="tab"
            className="sx-seg-btn"
            aria-selected={entryMode === "barcode"}
            data-active={entryMode === "barcode"}
            onClick={() => switchMode("barcode")}
          >
            <IdentificationCardIcon size={16} aria-hidden />
            Barcode
          </button>
          <button
            type="button"
            role="tab"
            className="sx-seg-btn"
            aria-selected={entryMode === "ocr"}
            data-active={entryMode === "ocr"}
            onClick={() => switchMode("ocr")}
          >
            <CameraIcon size={16} aria-hidden />
            Card OCR
          </button>
          <button
            type="button"
            role="tab"
            className="sx-seg-btn"
            aria-selected={entryMode === "manual"}
            data-active={entryMode === "manual"}
            onClick={() => switchMode("manual")}
          >
            <KeyboardIcon size={16} aria-hidden />
            Enter USN
          </button>
        </div>

        {entryMode !== "manual" ? (
          <>
            <p className="verify-hint">
              {entryMode === "barcode"
                ? "Align the barcode on the back of the RVCE student ID card inside the frame."
                : "Hold the printed Student ID on the front of the card steady inside the guide band."}
            </p>
            <ScanTest
              cameraSession={cameraSession}
              mode={entryMode}
              onCandidateExtracted={handleCandidateExtracted}
              embedded
            />
          </>
        ) : (
          <form className="verify-panel" onSubmit={handleManualSubmit} noValidate>
            <fieldset className="verify-entry-fields">
              <div className="type-selector-group">
                <span className="type-label">Identifier type</span>
                <div className="radio-options">
                  <label className="radio-label">
                    <input
                      type="radio"
                      name="identifierType"
                      value="usn"
                      checked={manualType === "usn"}
                      onChange={() => {
                        setManualType("usn");
                        setManualError(null);
                      }}
                    />
                    <span>USN</span>
                  </label>
                  <label className="radio-label">
                    <input
                      type="radio"
                      name="identifierType"
                      value="student_id"
                      checked={manualType === "student_id"}
                      onChange={() => {
                        setManualType("student_id");
                        setManualError(null);
                      }}
                    />
                    <span>Card ID</span>
                  </label>
                </div>
              </div>

              <div className="form-group">
                <label className="input-field-label" htmlFor={manualFieldId}>
                  {manualType === "usn"
                    ? "University Seat Number (USN)"
                    : "College card Student ID"}
                </label>
                <input
                  id={manualFieldId}
                  className={`text-input ${manualError ? "input-error" : ""}`}
                  type="text"
                  maxLength={64}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder={manualType === "usn" ? "e.g. 1RV24IS001" : "e.g. RVCE24BIS001"}
                  value={manualValue}
                  onChange={(event) => {
                    setManualValue(event.target.value);
                    if (manualError) setManualError(null);
                  }}
                  aria-invalid={Boolean(manualError)}
                  aria-describedby={manualError ? manualErrorId : undefined}
                />
                {manualError && (
                  <p id={manualErrorId} className="error-message" role="alert">
                    {manualError}
                  </p>
                )}
              </div>

              <button type="submit" className="sx-primary verify-submit">
                {attendanceMode ? "Look up student" : "Check enrollment & schedule"}
              </button>
            </fieldset>
          </form>
        )}

        <section className="result-container" aria-live="polite" aria-atomic="true">
          {attendanceMode ? (
            <AttendanceOutcomeCard
              outcome={attendanceOutcome}
              onConfirm={(rev) =>
                void confirmRecordAttendance(rev.identifier, rev.reviewToken, rev.name)
              }
              onRetryUnconfirmed={(id, tok, label) => void confirmRecordAttendance(id, tok, label)}
              onReset={() => setAttendanceOutcome({ kind: "idle" })}
            />
          ) : (
            <PublicVerifyOutcomeCard outcome={verifyOutcome} />
          )}
        </section>

        <footer className="verify-college">
          <p className="verify-footer-note">
            {attendanceMode ? (
              <>
                Attendance is saved only after confirming the student above.{" "}
                <Link className="sx-link" href="/verify">
                  Public ID check
                </Link>
              </>
            ) : (
              <>
                Faculty member?{" "}
                <Link className="sx-link" href="/faculty">
                  Open faculty portal
                </Link>
              </>
            )}
          </p>
        </footer>
      </div>
    </div>
  );
}

function PublicVerifyOutcomeCard({ outcome }: { outcome: VerifyOutcome }) {
  if (outcome.kind === "idle") return null;

  if (outcome.kind === "submitting") {
    return (
      <div className="verify-result is-waiting">
        <p className="result-heading">Checking student schedule…</p>
      </div>
    );
  }

  if (outcome.kind === "unavailable") {
    return (
      <div className="verify-result is-waiting verify-unavailable" role="alert">
        <div>
          <span className="status-badge">Unavailable</span>
          <p className="result-heading">{outcome.message}</p>
          {outcome.requestId && <p className="request-id-tag">Request {outcome.requestId}</p>}
        </div>
      </div>
    );
  }

  if (outcome.kind === "not-found") {
    return (
      <AsciiReveal preset="terminal" as="div" className="verify-result is-waiting is-nomatch">
        <span className="status-badge">Not found</span>
        <p className="result-heading">No enrolled student record matched that USN or Card ID.</p>
        <p className="result-subtext">
          Verify the exact characters on the RVCE ID card or ask course faculty to check the roster.
        </p>
      </AsciiReveal>
    );
  }

  const { data } = outcome;
  const active = data.studentStatus === "enrolled";
  return (
    <AsciiReveal
      preset="terminal"
      as="div"
      className={`verify-result is-waiting ${active ? "is-active" : "is-alumni"}`}
    >
      <div className="verify-confirmation">
        <span className="status-badge">{active ? "Enrolled student" : "Inactive status"}</span>
        <span className="request-id-tag">
          {[
            data.department,
            data.semester ? `Sem ${data.semester}` : null,
            data.section ? `Sec ${data.section}` : null,
          ]
            .filter(Boolean)
            .join(" · ") || "Department not assigned"}
        </span>
      </div>

      {data.courses.length > 0 && (
        <div className="timetable-section">
          <h2 className="timetable-heading">Weekly classes ({data.courses.length})</h2>
          <ul className="timetable-list">
            {data.courses.map((course: StudentCourseSchedule) => (
              <li key={course.id} className="timetable-item">
                <span className="timetable-item-title">
                  {course.code} — {course.title}
                </span>
                <span className="timetable-item-meta">
                  {formatDaysOfWeek(course.daysOfWeek)} · {course.startTime}–{course.endTime} IST ·{" "}
                  {course.room ?? "Room TBA"} · {course.facultyName}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {data.upcomingClasses.length > 0 ? (
        <div className="timetable-section">
          <h2 className="timetable-heading">Upcoming sessions</h2>
          <ul className="timetable-list">
            {data.upcomingClasses.map((session: StudentUpcomingClass) => (
              <li key={session.id} className="timetable-item">
                <span className="timetable-item-title">
                  {session.courseCode &&
                  !session.title.toUpperCase().startsWith(session.courseCode.toUpperCase())
                    ? `${session.courseCode}: `
                    : ""}
                  {session.title}
                </span>
                <span className="timetable-item-meta">
                  {IST_DATE.format(new Date(session.startsAt))} ·{" "}
                  {IST_TIME.format(new Date(session.startsAt))}–
                  {IST_TIME.format(new Date(session.endsAt))} IST · {session.room ?? "Room TBA"} ·{" "}
                  {session.state === "open" ? "Attendance open" : "Scheduled"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="result-subtext">
          {data.courses.length === 0
            ? "No course schedules are linked to this student yet."
            : "No upcoming class sessions scheduled in the current window."}
        </p>
      )}
    </AsciiReveal>
  );
}

function AttendanceOutcomeCard({
  outcome,
  onConfirm,
  onRetryUnconfirmed,
  onReset,
}: {
  outcome: AttendanceOutcome;
  onConfirm: (review: AttendanceReview) => void;
  onRetryUnconfirmed: (identifier: AttendeeIdentifier, reviewToken: string, label: string) => void;
  onReset: () => void;
}) {
  if (outcome.kind === "idle") return null;

  if (outcome.kind === "submitting") {
    return (
      <div className="verify-result is-waiting">
        <p className="result-heading">Checking {outcome.label}…</p>
      </div>
    );
  }

  if (outcome.kind === "review") {
    const { review } = outcome;
    return (
      <div className="verify-result is-waiting is-active event-attendance-action">
        <div className="verify-confirmation">
          <span className="status-badge">Ready to mark present</span>
          {review.enrolledInCourse !== null && (
            <span className="request-id-tag">
              {review.enrolledInCourse ? "Enrolled in course" : "Not on course roster"}
            </span>
          )}
        </div>
        <p className="result-member-name">{review.name}</p>
        <p className="result-subtext">
          {[
            review.usn ?? review.studentId,
            review.department,
            review.semester ? `Sem ${review.semester}` : null,
            review.section ? `Sec ${review.section}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <div className="verify-result-actions">
          <button
            type="button"
            className="sx-primary verify-submit"
            onClick={() => onConfirm(review)}
          >
            <CheckCircleIcon size={18} aria-hidden />
            Mark present
          </button>
          <button type="button" className="sx-secondary" onClick={onReset}>
            Cancel
          </button>
        </div>
      </div>
    );
  }

  if (outcome.kind === "confirmed") {
    const labelMap = {
      recorded: "Attendance recorded",
      "already-recorded": "Already marked present",
      voided: "Previously voided",
    } as const;
    return (
      <div
        className={`verify-result is-waiting ${outcome.status === "voided" ? "is-alumni" : "is-active"}`}
      >
        <div className="verify-confirmation">
          <span className="status-badge">{labelMap[outcome.status]}</span>
          <span className="request-id-tag">{outcome.label}</span>
        </div>
        <p className="result-member-name">{outcome.name}</p>
        <p className="result-subtext">
          {outcome.status === "voided"
            ? "This attendance row was voided by faculty and cannot be re-recorded by scanner retries."
            : "Durable save confirmed in PostgreSQL."}
        </p>
      </div>
    );
  }

  if (outcome.kind === "rejected") {
    const reasonText = {
      "not-found": "No student matched that identifier.",
      ineligible: "Student status is inactive — ask faculty before admitting.",
      "review-changed": "Student status changed during check-in. Re-scan to verify.",
      "class-closed": "Attendance is now closed for this class.",
    }[outcome.reason];
    return (
      <div className="verify-result is-waiting is-nomatch" role="alert">
        <div className="verify-confirmation">
          <span className="status-badge">Check-in rejected</span>
          <span className="request-id-tag">{outcome.label}</span>
        </div>
        <p className="result-heading">{reasonText}</p>
      </div>
    );
  }

  return (
    <div className="verify-result is-waiting is-alumni verify-unavailable" role="alert">
      <div>
        <span className="status-badge">
          <WarningIcon size={14} aria-hidden /> Unconfirmed
        </span>
        <p className="result-heading">{outcome.message}</p>
        {outcome.retryIdentifier && outcome.retryReviewToken && (
          <button
            type="button"
            className="sx-primary verify-submit"
            onClick={() =>
              onRetryUnconfirmed(
                outcome.retryIdentifier!,
                outcome.retryReviewToken!,
                outcome.retryIdentifier!.value,
              )
            }
          >
            Retry attendance check-in
          </button>
        )}
      </div>
    </div>
  );
}
