import { notFound } from "next/navigation";
import { FacultyWorkspace } from "@/app/faculty/faculty-workspace";
import { Reveal } from "@/app/faculty/faculty-feedback";
import { ButtonLink } from "@/features/faculty-ui/button";
import {
  ArrowLeftIcon,
  ListChecksIcon,
  PencilSimpleIcon,
  ScanIcon,
} from "@/features/faculty-ui/icons";
import { isValidUuid } from "@/features/classes/contracts";
import { CourseActions } from "@/features/courses/course-actions";
import { CourseEnrollmentManager } from "@/features/courses/course-enrollment-manager";
import { getCourseDetail } from "@/features/courses/courses.server";
import { formatDaysOfWeek } from "@/lib/college-fields";
import { facultyPageSession } from "@/lib/server/faculty-page";
import { FacultyOperationError } from "@/lib/server/faculty-route";

export const dynamic = "force-dynamic";

const sessionDate = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

const sessionTime = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { token } = await facultyPageSession();
  const { courseId } = await params;
  if (!isValidUuid(courseId)) notFound();

  let detail;
  try {
    detail = await getCourseDetail(token, courseId);
  } catch (error) {
    if (error instanceof FacultyOperationError && error.status === 404) notFound();
    throw error;
  }

  const { course, enrolledStudents, sessions } = detail;

  return (
    <FacultyWorkspace title={`${course.code}: ${course.title}`} section="classes">
      <div className="website-toolbar">
        <ButtonLink href="/faculty?view=courses" icon={ArrowLeftIcon} fx="left">
          All courses
        </ButtonLink>
        <CourseActions courseId={course.id} archived={Boolean(course.archivedAt)} />
      </div>

      <Reveal className="website-panel stack-grid">
        <div className="event-card-head">
          <div>
            <p className="website-muted">{course.code}</p>
            <h2>Weekly schedule summary</h2>
          </div>
          <span
            className={`event-badge ${course.archivedAt ? "event-badge-archived" : "event-badge-open"}`}
          >
            {course.archivedAt ? "Archived" : "Active course"}
          </span>
        </div>
        <dl className="event-meta">
          <div>
            <dt>Weekly timetable</dt>
            <dd>
              {formatDaysOfWeek(course.daysOfWeek)} · {course.startTime}–{course.endTime} IST
            </dd>
          </div>
          <div>
            <dt>Term dates</dt>
            <dd>
              {course.termStartDate} to {course.termEndDate}
            </dd>
          </div>
          <div>
            <dt>Default cohort</dt>
            <dd>
              {course.department ?? "All branches"}
              {course.semester ? ` · Sem ${course.semester}` : ""}
              {course.section ? ` · Sec ${course.section}` : ""}
            </dd>
          </div>
          <div>
            <dt>Room &amp; lead faculty</dt>
            <dd>
              {course.room ?? "TBA"} · {course.facultyName}
            </dd>
          </div>
        </dl>
      </Reveal>

      <CourseEnrollmentManager
        courseId={course.id}
        defaultDepartment={course.department}
        defaultSemester={course.semester}
        defaultSection={course.section}
        enrolled={enrolledStudents}
        archived={Boolean(course.archivedAt)}
      />

      <Reveal className="website-panel stack-grid">
        <div>
          <h2>Scheduled class sessions ({sessions.length})</h2>
          <p className="website-muted">
            Each occurrence supports faculty 1-tap attendance or sharing the session QR and
            password.
          </p>
        </div>
        {sessions.length === 0 ? (
          <p className="website-muted">
            No sessions exist for this course yet. Use &ldquo;Sync weekly sessions&rdquo; or create
            a single session from the Classes toolbar.
          </p>
        ) : (
          <div
            className="website-table-scroll"
            tabIndex={0}
            role="region"
            aria-label="Course sessions"
          >
            <table className="website-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Time (IST)</th>
                  <th>Room</th>
                  <th>Status</th>
                  <th>Present</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((session) => (
                  <tr key={session.id}>
                    <td>{sessionDate.format(new Date(session.startsAt))}</td>
                    <td>
                      {sessionTime.format(new Date(session.startsAt))} –{" "}
                      {sessionTime.format(new Date(session.endsAt))}
                    </td>
                    <td>{session.room ?? "TBA"}</td>
                    <td>
                      <span className={`event-badge event-badge-${session.state}`}>
                        {session.state}
                      </span>
                    </td>
                    <td className="num">{session.presentCount ?? 0}</td>
                    <td>
                      <div className="website-inline-actions">
                        <ButtonLink href={`/scan/${session.id}`} icon={ScanIcon} variant="primary">
                          Scanner
                        </ButtonLink>
                        <ButtonLink
                          href={`/faculty/classes/${session.id}/attendance`}
                          icon={ListChecksIcon}
                        >
                          Roster
                        </ButtonLink>
                        <ButtonLink
                          href={`/faculty/classes/${session.id}/edit`}
                          icon={PencilSimpleIcon}
                        >
                          Edit
                        </ButtonLink>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Reveal>
    </FacultyWorkspace>
  );
}
