import { notFound } from "next/navigation";
import { ButtonLink } from "@/features/faculty-ui/button";
import { isValidUuid } from "@/features/classes/contracts";
import { facultyPageSession } from "@/lib/server/faculty-page";
import { FacultyOperationError } from "@/lib/server/faculty-route";
import { getStudent, studentHistory } from "@/features/students/students.server";
import { StudentForm } from "@/features/students/student-form";
import { DeleteStudent } from "@/features/students/delete-student";
import type { StudentRecord } from "@/features/students/contracts";
import { FacultyWorkspace } from "../../faculty-workspace";
import { ArrowLeftIcon, ListChecksIcon, PencilSimpleIcon } from "@/features/faculty-ui/icons";

export const dynamic = "force-dynamic";

function profileGroups(student: StudentRecord): { title: string; rows: [string, string][] }[] {
  const none = "Not recorded";
  return [
    {
      title: "Identity",
      rows: [
        ["USN", student.usn ?? none],
        ["College Student ID", student.studentId],
        ["Department", student.department ?? none],
      ],
    },
    {
      title: "Academics",
      rows: [
        ["Status", student.status === "enrolled" ? "Enrolled" : "Inactive"],
        ["Semester", student.semester ? `Semester ${student.semester}` : none],
        ["Section", student.section ?? none],
        ["Graduation year", student.graduationYear?.toString() ?? none],
      ],
    },
    {
      title: "Contact",
      rows: [
        ["Email", student.email ?? none],
        ["Phone", student.phone ?? none],
      ],
    },
  ];
}

export default async function StudentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await facultyPageSession();
  const { studentId } = await params;
  const editing = (await searchParams).edit === "1";
  if (!isValidUuid(studentId)) notFound();

  let student;
  try {
    student = await getStudent(token, studentId);
  } catch (error) {
    if (error instanceof FacultyOperationError && error.status === 404) notFound();
    throw error;
  }

  const history = await studentHistory(token, studentId);
  const time = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });
  const editable = editing && !student.archivedAt;
  const profile = `/faculty/students/${studentId}`;

  if (editable) {
    return (
      <FacultyWorkspace title="Edit student" section="students" shape="form">
        <div className="website-toolbar">
          <ButtonLink href={profile} icon={ArrowLeftIcon} fx="left">
            Back to profile
          </ButtonLink>
        </div>
        <p className="website-muted">
          Updates preserve this student’s attendance history. Record a reason for each edit.
        </p>
        <section className="website-panel">
          <StudentForm student={student} />
        </section>
      </FacultyWorkspace>
    );
  }

  return (
    <FacultyWorkspace title="Student record" section="students" shape="profile">
      <div className="website-toolbar">
        <ButtonLink href="/faculty/students" icon={ArrowLeftIcon} fx="left">
          Back to students
        </ButtonLink>
        <div className="website-toolbar-actions">
          <ButtonLink
            href={{ pathname: "/faculty/reports", query: { studentId } }}
            icon={ListChecksIcon}
            fx="pop"
          >
            View attendance
          </ButtonLink>
          {!student.archivedAt && (
            <ButtonLink
              variant="primary"
              href={{ pathname: profile, query: { edit: "1" } }}
              icon={PencilSimpleIcon}
              fx="wiggle"
            >
              Edit student
            </ButtonLink>
          )}
        </div>
      </div>

      <section className="website-panel member-card" aria-labelledby="student-name">
        <header className="member-card-head">
          <h2 id="student-name">{student.fullName}</h2>
          <span className={`member-pill${student.archivedAt ? " member-pill-muted" : ""}`}>
            {student.archivedAt
              ? "Archived"
              : student.status === "enrolled"
                ? "Enrolled"
                : "Inactive"}
          </span>
        </header>
        {student.archivedAt && (
          <p className="website-muted">
            Verification and new check-ins are disabled. Identifiers and attendance remain saved.
          </p>
        )}
        <div className="member-groups">
          {profileGroups(student).map((group) => (
            <section key={group.title}>
              <h3>{group.title}</h3>
              <dl className="member-profile">
                {group.rows.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </section>

      <section className="website-panel" aria-labelledby="student-history-title">
        <h2 id="student-history-title">Recent changes</h2>
        <p className="website-muted">
          Latest 20 changes, shown in IST. Earlier history is retained.
        </p>
        {history.items.length ? (
          <ol className="member-history">
            {history.items.map((item) => (
              <li key={item.id}>
                <p>
                  <strong>{item.action}</strong> ·{" "}
                  <time dateTime={item.at}>{time.format(new Date(item.at))}</time> · {item.actor}
                </p>
                {item.reason && <p className="member-history-reason">{item.reason}</p>}
                {item.fields.length > 0 && (
                  <details>
                    <summary>View changed fields</summary>
                    <dl>
                      {item.fields.map((field) => (
                        <div key={field.label}>
                          <dt>{field.label}</dt>
                          <dd>
                            {field.before} → {field.after}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="website-muted">No change entries were recorded for this student.</p>
        )}
      </section>

      <DeleteStudent key={student.editToken} studentId={student.id} />
    </FacultyWorkspace>
  );
}
