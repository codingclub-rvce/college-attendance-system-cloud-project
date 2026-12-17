import Link from "next/link";
import { FacultyWorkspace } from "../faculty-workspace";
import { RefreshFaculty, Reveal } from "../faculty-feedback";
import { FilterBar } from "@/features/faculty-ui/filter-bar";
import { Pagination } from "@/features/faculty-ui/pagination";
import { ReportDate, ReportSelect } from "@/features/reports/report-fields";
import { ExportReport } from "@/features/reports/export-report";
import { DownloadDatabaseBackup } from "@/features/reports/download-database-backup";
import { AttendanceCorrection } from "@/features/attendance/attendance-correction";
import { ALLOWED_DEPARTMENTS, SEMESTERS } from "@/lib/college-fields";
import { facultyPageSession } from "@/lib/server/faculty-page";
import { FacultyOperationError } from "@/lib/server/faculty-route";
import {
  parseReportQuery,
  REPORT_SOURCES,
  ReportFilters,
  type AttendanceReport,
} from "@/features/reports/contracts";
import { attendanceReport, reportFilterOptions } from "@/features/reports/reports.server";

export const dynamic = "force-dynamic";

const checkInFormat = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await facultyPageSession();
  const params = await searchParams;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      for (const item of Array.isArray(value) ? value : [value]) search.append(key, item);
    }
  }

  const parsed = parseReportQuery(search);
  const options = await reportFilterOptions(token);

  let report: AttendanceReport | null = null;
  let invalidPage = false;
  if (parsed.success) {
    try {
      report = await attendanceReport(token, parsed.data);
    } catch (error) {
      if (error instanceof FacultyOperationError && error.status === 400) invalidPage = true;
      else throw error;
    }
  }

  const links = Object.fromEntries(
    Object.entries(params).filter(([, value]) => typeof value === "string" && value !== ""),
  ) as Record<string, string>;
  const text = (key: string) => (typeof params[key] === "string" ? params[key] : "");

  const applied = Object.fromEntries(
    [
      "courseId",
      "classSessionId",
      "department",
      "semester",
      "section",
      "graduationYear",
      "from",
      "to",
      "state",
    ]
      .map((key) => [key, text(key)])
      .filter(([, value]) => value),
  ) as Record<string, string>;

  const without = (key: string) => {
    const next = new URLSearchParams(links);
    next.delete(key);
    next.delete("cursor");
    const qs = next.toString();
    return qs ? `/faculty/reports?${qs}` : "/faculty/reports";
  };

  const courseName = new Map(options.courses.map((c) => [c.id, `${c.code} · ${c.title}`]));
  const className = new Map(options.classes.map((c) => [c.id, `${c.title} (${c.date})`]));

  const chips = [
    applied.courseId && {
      label: courseName.get(applied.courseId) ?? "Course",
      href: without("courseId"),
    },
    applied.classSessionId && {
      label: className.get(applied.classSessionId) ?? "Class",
      href: without("classSessionId"),
    },
    applied.department && { label: applied.department, href: without("department") },
    applied.semester && { label: `Sem ${applied.semester}`, href: without("semester") },
    applied.section && { label: `Sec ${applied.section.toUpperCase()}`, href: without("section") },
    applied.graduationYear && {
      label: `Batch ${applied.graduationYear}`,
      href: without("graduationYear"),
    },
    applied.from && { label: `From ${applied.from.replace("T", " ")}`, href: without("from") },
    applied.to && { label: `To ${applied.to.replace("T", " ")}`, href: without("to") },
    applied.state === "all" && { label: "Including voided", href: without("state") },
  ].filter((chip): chip is { label: string; href: string } => Boolean(chip));

  const filterKey = JSON.stringify(applied);
  const currentFilters = parsed.success
    ? ReportFilters.parse(
        Object.fromEntries(Object.entries(parsed.data).filter(([key]) => key !== "cursor")),
      )
    : undefined;

  return (
    <FacultyWorkspace title="Reports" section="reports">
      <div className="website-toolbar">
        <p className="website-muted">
          Filter attendance by course, class session, branch cohort, or date window (IST).
        </p>
        <div className="website-toolbar-actions">
          <RefreshFaculty />
          <DownloadDatabaseBackup />
        </div>
      </div>

      <FilterBar
        key={filterKey}
        path="/faculty/reports"
        keep={{}}
        applied={applied}
        query={text("q")}
        placeholder="Search by student name or USN"
        searchLabel="Student name or USN"
        chips={chips}
        clearHref="/faculty/reports"
        extra={currentFilters && !invalidPage ? <ExportReport filters={currentFilters} /> : null}
      >
        <section className="filter-section filter-section-single">
          <h3>Course &amp; class session</h3>
          <ReportSelect
            label="Course"
            name="courseId"
            defaultValue={applied.courseId ?? ""}
            options={[
              { value: "", label: "All courses" },
              ...options.courses.map((c) => ({ value: c.id, label: `${c.code} · ${c.title}` })),
            ]}
          />
          <ReportSelect
            label="Class session"
            name="classSessionId"
            defaultValue={applied.classSessionId ?? ""}
            options={[
              { value: "", label: "All class sessions" },
              ...options.classes.map((c) => ({
                value: c.id,
                label: `${c.title} (${c.date})`,
              })),
            ]}
          />
        </section>

        <section className="filter-section">
          <h3>Student cohort</h3>
          <ReportSelect
            label="Department"
            name="department"
            defaultValue={applied.department ?? ""}
            options={[
              { value: "", label: "All departments" },
              ...ALLOWED_DEPARTMENTS.map((dept) => ({ value: dept, label: dept })),
            ]}
          />
          <div className="filter-pair">
            <ReportSelect
              label="Semester"
              name="semester"
              defaultValue={applied.semester ?? ""}
              options={[
                { value: "", label: "All semesters" },
                ...SEMESTERS.map((s) => ({ value: String(s), label: `Semester ${s}` })),
              ]}
            />
            <label>
              Section
              <input
                name="section"
                type="text"
                maxLength={10}
                placeholder="e.g. A"
                defaultValue={applied.section ?? ""}
              />
            </label>
            <label>
              Graduation year
              <input
                name="graduationYear"
                type="number"
                min={1}
                max={32767}
                placeholder="e.g. 2028"
                defaultValue={applied.graduationYear ?? ""}
              />
            </label>
          </div>
        </section>

        <section className="filter-section">
          <h3>Check-in window (IST) &amp; state</h3>
          <div className="filter-pair">
            <ReportDate
              label="From"
              name="from"
              inputType="datetime-local"
              defaultValue={applied.from ?? ""}
            />
            <ReportDate
              label="To"
              name="to"
              inputType="datetime-local"
              notBefore="from"
              defaultValue={applied.to ?? ""}
            />
          </div>
          <div className="radio-chips" role="radiogroup" aria-label="Attendance state">
            {[
              ["recorded", "Recorded only"],
              ["all", "Include voided"],
            ].map(([value, label]) => (
              <label className="radio-chip" key={value}>
                <input
                  type="radio"
                  name="state"
                  value={value}
                  defaultChecked={(applied.state || "recorded") === value}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </section>
      </FilterBar>

      {(!parsed.success || invalidPage) && (
        <p className="website-error" role="alert">
          Check the report filters or return to the first page.
        </p>
      )}

      {report && (
        <>
          <Reveal className="report-metrics">
            <div>
              <span>Check-ins</span>
              <strong className="num">{report.totals.checkIns}</strong>
            </div>
            <div>
              <span>Unique students</span>
              <strong className="num">{report.totals.uniqueStudents}</strong>
            </div>
            <div>
              <span>Class sessions</span>
              <strong className="num">{report.totals.classes}</strong>
            </div>
          </Reveal>

          {report.items.length === 0 ? (
            <div className="website-panel website-empty">
              <h2>No attendance records match these filters</h2>
              <p>Try widening the date range or switching back to all courses.</p>
            </div>
          ) : (
            <Reveal>
              <div
                className="website-table-scroll"
                tabIndex={0}
                role="region"
                aria-label="Attendance report records"
              >
                <table className="website-table compact-admin-table">
                  <caption>
                    Attendance check-ins ordered by most recent first. Up to 50 records per page.
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Student</th>
                      <th scope="col">Class</th>
                      <th scope="col">Cohort</th>
                      <th scope="col">Checked in (IST)</th>
                      <th scope="col">Method</th>
                      <th scope="col">State</th>
                      <th scope="col">Correction</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.items.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <Link href={`/faculty/students/${row.studentId}`}>{row.studentName}</Link>
                          <small>{row.usn ?? "No USN"}</small>
                        </td>
                        <td>
                          <Link href={`/faculty/classes/${row.classSessionId}/attendance`}>
                            {row.classTitle}
                          </Link>
                          <small>
                            Class {row.classAttendance} · Student {row.studentAttendance}
                          </small>
                        </td>
                        <td>
                          {row.department ?? "Not set"}
                          <small>
                            {row.semester ? `Sem ${row.semester}` : "Sem —"}
                            {row.section ? ` · Sec ${row.section}` : ""}
                          </small>
                        </td>
                        <td>{checkInFormat.format(new Date(row.checkedInAt))}</td>
                        <td>{REPORT_SOURCES[row.inputMethod]}</td>
                        <td>
                          <span
                            className={`event-badge event-badge-${row.state === "recorded" ? "open" : "closed"}`}
                          >
                            {row.state}
                          </span>
                        </td>
                        <td>
                          <AttendanceCorrection
                            id={row.id}
                            state={row.state}
                            editToken={row.editToken}
                            student={row.studentName}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Reveal>
          )}

          <Pagination
            label="Report pages"
            first={
              params.cursor
                ? { pathname: "/faculty/reports", query: { ...links, cursor: undefined } }
                : undefined
            }
            previous={
              report.previousCursor
                ? {
                    pathname: "/faculty/reports",
                    query: { ...links, cursor: report.previousCursor },
                  }
                : undefined
            }
            next={
              report.nextCursor
                ? { pathname: "/faculty/reports", query: { ...links, cursor: report.nextCursor } }
                : undefined
            }
          />
        </>
      )}
    </FacultyWorkspace>
  );
}
