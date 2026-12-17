import Link from "next/link";
import { ButtonLink } from "@/features/faculty-ui/button";
import { FilterBar } from "@/features/faculty-ui/filter-bar";
import { Pagination } from "@/features/faculty-ui/pagination";
import { TabNav } from "@/features/faculty-ui/tabs";
import { ReportSelect } from "@/features/reports/report-fields";
import { facultyPageSession } from "@/lib/server/faculty-page";
import { ALLOWED_DEPARTMENTS, SEMESTERS } from "@/lib/college-fields";
import { nonemptyParams, StudentFilters, StudentQuery } from "@/features/students/contracts";
import { ExportStudents } from "@/features/students/export-students";
import { listStudents } from "@/features/students/students.server";
import { FacultyOperationError } from "@/lib/server/faculty-route";
import { FacultyWorkspace } from "../faculty-workspace";
import { RefreshFaculty, Reveal } from "../faculty-feedback";
import { UploadSimpleIcon, UserPlusIcon } from "@/features/faculty-ui/icons";

export const dynamic = "force-dynamic";

export default async function StudentsPage({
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
  const query = StudentQuery.safeParse(nonemptyParams(search));
  const filterKey = JSON.stringify(
    Object.keys(StudentFilters.shape).map((key) => params[key] ?? ""),
  );
  let result: Awaited<ReturnType<typeof listStudents>> | null = null;
  let invalidPage = false;
  if (query.success) {
    try {
      result = await listStudents(token, query.data);
    } catch (error) {
      if (error instanceof FacultyOperationError && error.status === 400) invalidPage = true;
      else throw error;
    }
  }
  const links = Object.fromEntries(
    Object.entries(params).filter(([, value]) => typeof value === "string" && value !== ""),
  ) as Record<string, string>;
  const text = (key: string) => (typeof params[key] === "string" ? params[key] : "");
  const view = params.view === "archived" ? "archived" : "current";
  const applied = Object.fromEntries(
    ["status", "department", "semester", "section", "graduationYear"]
      .map((key) => [key, text(key)])
      .filter(([, value]) => value),
  ) as Record<string, string>;

  const without = (key: string) => {
    const next = new URLSearchParams(links);
    next.delete(key);
    next.delete("cursor");
    const qs = next.toString();
    return qs ? `/faculty/students?${qs}` : "/faculty/students";
  };
  const chips = [
    applied.status && {
      label: applied.status === "enrolled" ? "Enrolled" : "Inactive",
      href: without("status"),
    },
    applied.department && { label: applied.department, href: without("department") },
    applied.semester && { label: `Sem ${applied.semester}`, href: without("semester") },
    applied.section && { label: `Sec ${applied.section.toUpperCase()}`, href: without("section") },
    applied.graduationYear && {
      label: `Graduates ${applied.graduationYear}`,
      href: without("graduationYear"),
    },
  ].filter((chip): chip is { label: string; href: string } => Boolean(chip));

  return (
    <FacultyWorkspace title="Students" section="students">
      <div className="website-toolbar">
        <TabNav
          label="Student lists"
          items={[
            {
              href: "/faculty/students",
              label: "Current students",
              active: params.view !== "archived",
            },
            {
              href: "/faculty/students?view=archived",
              label: "Archived students",
              active: params.view === "archived",
            },
          ]}
        />
        <div className="website-toolbar-actions">
          <RefreshFaculty />
          <ButtonLink href="/faculty/students/import" icon={UploadSimpleIcon} fx="up">
            Import CSV
          </ButtonLink>
          <ButtonLink variant="primary" href="/faculty/students/new" icon={UserPlusIcon} fx="pop">
            Add student
          </ButtonLink>
        </div>
      </div>

      <FilterBar
        key={filterKey}
        path="/faculty/students"
        keep={view === "archived" ? { view } : {}}
        applied={applied}
        query={text("q")}
        placeholder="Search by name, USN or Student ID"
        searchLabel="Name, USN or Student ID"
        chips={chips}
        clearHref={view === "archived" ? "/faculty/students?view=archived" : "/faculty/students"}
        extra={
          query.success && !invalidPage ? (
            <ExportStudents
              filters={StudentFilters.parse(
                Object.fromEntries(Object.entries(query.data).filter(([key]) => key !== "cursor")),
              )}
            />
          ) : null
        }
      >
        <section className="filter-section">
          <h3>Status</h3>
          <div className="radio-chips" role="radiogroup" aria-label="Status">
            {[
              ["", "All students"],
              ["enrolled", "Enrolled"],
              ["inactive", "Inactive"],
            ].map(([value, label]) => (
              <label className="radio-chip" key={value}>
                <input
                  type="radio"
                  name="status"
                  value={value}
                  defaultChecked={(applied.status ?? "") === value}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </section>
        <section className="filter-section filter-section-single">
          <h3>Department</h3>
          <ReportSelect
            label="Department"
            name="department"
            defaultValue={applied.department ?? ""}
            options={[
              { value: "", label: "All departments" },
              ...ALLOWED_DEPARTMENTS.map((value) => ({ value, label: value })),
            ]}
          />
        </section>
        <section className="filter-section">
          <h3>Academic cohort</h3>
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
      </FilterBar>

      {(!query.success || invalidPage) && (
        <p className="website-error" role="alert">
          Check the filters or return to the first page.
        </p>
      )}
      {result &&
        (result.items.length === 0 ? (
          <p className="website-muted">No students match these filters.</p>
        ) : (
          <Reveal>
            <div
              className="website-table-scroll"
              tabIndex={0}
              role="region"
              aria-label="Student records"
            >
              <table className="website-table compact-admin-table">
                <caption>
                  Students matching these filters, ordered by name. Up to 50 records per page.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    <th scope="col">Identifiers</th>
                    <th scope="col">Department</th>
                    <th scope="col">Status</th>
                    <th scope="col">Cohort</th>
                  </tr>
                </thead>
                <tbody>
                  {result.items.map((student) => (
                    <tr key={student.id}>
                      <td>
                        <Link href={`/faculty/students/${student.id}`}>{student.fullName}</Link>
                      </td>
                      <td>
                        {student.usn ?? "—"}
                        <small>Student ID {student.studentId}</small>
                      </td>
                      <td>{student.department ?? "—"}</td>
                      <td>
                        <span className="website-badge">
                          {student.status === "enrolled" ? "Enrolled" : "Inactive"}
                        </span>
                      </td>
                      <td>
                        <small>
                          {student.semester ? `Sem ${student.semester}` : "Sem —"}
                          {student.section ? ` · Sec ${student.section}` : ""}
                        </small>
                        <small>
                          {student.graduationYear ? `Batch ${student.graduationYear}` : "—"}
                        </small>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Reveal>
        ))}

      <Pagination
        label="Student pages"
        first={
          params.cursor
            ? { pathname: "/faculty/students", query: { ...links, cursor: undefined } }
            : undefined
        }
        next={
          result?.nextCursor
            ? { pathname: "/faculty/students", query: { ...links, cursor: result.nextCursor } }
            : undefined
        }
      />
    </FacultyWorkspace>
  );
}
