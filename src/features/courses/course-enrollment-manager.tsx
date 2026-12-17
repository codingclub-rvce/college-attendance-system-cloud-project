"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/features/faculty-ui/button";
import { ALLOWED_DEPARTMENTS, SEMESTERS } from "@/lib/college-fields";
import {
  CalendarPlusIcon,
  MagnifyingGlassIcon,
  TrashIcon,
  UserPlusIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react";

interface EnrolledStudent {
  id: string;
  fullName: string;
  usn: string | null;
  studentId: string;
  department: string | null;
  semester: number | null;
  section: string | null;
  status: string;
}

interface SearchStudent {
  id: string;
  fullName: string;
  usn: string | null;
  studentId: string;
  department: string | null;
  semester: number | null;
  section: string | null;
}

export function CourseEnrollmentManager({
  courseId,
  defaultDepartment,
  defaultSemester,
  defaultSection,
  enrolled,
  archived,
}: {
  courseId: string;
  defaultDepartment: string | null;
  defaultSemester: number | null;
  defaultSection: string | null;
  enrolled: EnrolledStudent[];
  archived: boolean;
}) {
  const router = useRouter();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [dept, setDept] = useState(defaultDepartment ?? "");
  const [sem, setSem] = useState(defaultSemester ? String(defaultSemester) : "");
  const [sec, setSec] = useState(defaultSection ?? "");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchStudent[]>([]);
  const enrolledIds = new Set(enrolled.map((s) => s.id));

  async function postEnroll(
    payload: Record<string, unknown>,
    successText: (changed: number) => string,
  ) {
    if (busy.current || archived) return;
    busy.current = true;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/v1/faculty/courses/${courseId}/enrollments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not update enrollment.");
      setMessage(successText(Number(body.data.changed ?? 0)));
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update enrollment.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function searchStudents() {
    if (!query.trim()) {
      setResults([]);
      return;
    }
    setPending(true);
    setError("");
    try {
      const qs = new URLSearchParams({ q: query.trim() });
      const response = await fetch(`/api/v1/faculty/students?${qs}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Search failed.");
      setResults((body.data.items ?? []) as SearchStudent[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Search failed.");
    } finally {
      setPending(false);
    }
  }

  async function regenerateSessions() {
    if (busy.current || archived) return;
    busy.current = true;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/v1/faculty/courses/${courseId}/generate`, {
        method: "POST",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not generate classes.");
      setMessage(`Added ${body.data.created} missing class session(s) for this course.`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not generate classes.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <div className="course-manage-stack">
      {!archived && (
        <section className="website-panel website-form">
          <h2>Enroll students by cohort or search</h2>
          <p className="website-muted">
            Match students by department, semester, and section, or search individually by USN or
            name.
          </p>
          <div className="website-time-fields">
            <label>
              Department
              <select value={dept} onChange={(e) => setDept(e.target.value)} disabled={pending}>
                <option value="">Any department</option>
                {ALLOWED_DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Semester
              <select value={sem} onChange={(e) => setSem(e.target.value)} disabled={pending}>
                <option value="">Any semester</option>
                {SEMESTERS.map((s) => (
                  <option key={s} value={String(s)}>
                    Semester {s}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Section
              <input
                value={sec}
                onChange={(e) => setSec(e.target.value)}
                placeholder="e.g. A"
                maxLength={10}
                autoCapitalize="characters"
                disabled={pending}
              />
            </label>
          </div>
          <div className="website-scanner-actions">
            <Button
              variant="primary"
              type="button"
              icon={UsersThreeIcon}
              busy={pending}
              disabled={pending}
              onClick={() =>
                void postEnroll(
                  {
                    action: "enroll-matching",
                    department: dept || null,
                    semester: sem ? Number(sem) : null,
                    section: sec.trim() ? sec.trim().toUpperCase() : null,
                  },
                  (changed) => `Enrolled ${changed} matching student(s).`,
                )
              }
            >
              Enroll matching students
            </Button>
            <Button
              type="button"
              icon={CalendarPlusIcon}
              disabled={pending}
              onClick={() => void regenerateSessions()}
            >
              Generate missing weekly classes
            </Button>
          </div>

          <div className="scanner-password-row">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void searchStudents();
                }
              }}
              placeholder="Search student by name, USN, or ID to add"
              disabled={pending}
            />
            <Button
              type="button"
              icon={MagnifyingGlassIcon}
              disabled={pending}
              onClick={() => void searchStudents()}
            >
              Search
            </Button>
          </div>

          {results.length > 0 && (
            <ul className="course-search-results">
              {results.map((student) => {
                const already = enrolledIds.has(student.id);
                return (
                  <li key={student.id}>
                    <div>
                      <strong>{student.fullName}</strong>
                      <small>
                        {student.usn ?? student.studentId}
                        {student.semester ? ` · Sem ${student.semester}` : ""}
                        {student.section ? ` Sec ${student.section}` : ""}
                      </small>
                    </div>
                    <Button
                      type="button"
                      icon={UserPlusIcon}
                      disabled={pending || already}
                      onClick={() =>
                        void postEnroll(
                          { action: "add", studentIds: [student.id] },
                          () => `Enrolled ${student.fullName}.`,
                        )
                      }
                    >
                      {already ? "Enrolled" : "Enroll"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}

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
        </section>
      )}

      <section className="website-panel website-form">
        <h2>Enrolled students ({enrolled.length})</h2>
        {enrolled.length === 0 ? (
          <p className="website-muted">
            No students enrolled in this course yet. Use the matching controls or search above.
          </p>
        ) : (
          <div
            className="website-table-scroll"
            tabIndex={0}
            role="region"
            aria-label="Enrolled students"
          >
            <table className="website-table compact-admin-table">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Identifiers</th>
                  <th scope="col">Cohort</th>
                  {!archived && <th scope="col">Action</th>}
                </tr>
              </thead>
              <tbody>
                {enrolled.map((student) => (
                  <tr key={student.id}>
                    <td>{student.fullName}</td>
                    <td>
                      {student.usn ?? "—"}
                      <small>{student.studentId}</small>
                    </td>
                    <td>
                      {student.department ?? "—"}
                      <small>
                        {student.semester ? `Sem ${student.semester}` : ""}
                        {student.section ? ` · Sec ${student.section}` : ""}
                      </small>
                    </td>
                    {!archived && (
                      <td>
                        <button
                          type="button"
                          className="roster-action"
                          disabled={pending}
                          onClick={() =>
                            void postEnroll(
                              { action: "remove", studentIds: [student.id] },
                              () => `Removed ${student.fullName} from this course.`,
                            )
                          }
                        >
                          <TrashIcon size={14} aria-hidden /> Remove
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
