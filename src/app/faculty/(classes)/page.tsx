import { FacultyWorkspace } from "../faculty-workspace";
import { RefreshFaculty, Reveal } from "../faculty-feedback";
import { ButtonLink } from "@/features/faculty-ui/button";
import { Pagination } from "@/features/faculty-ui/pagination";
import { TabNav } from "@/features/faculty-ui/tabs";
import {
  CalendarBlankIcon,
  ListChecksIcon,
  PencilSimpleIcon,
  ScanIcon,
  UsersThreeIcon,
} from "@/features/faculty-ui/icons";
import { CreateClassDrawer } from "@/features/classes/create-class-drawer";
import { DeleteClass } from "@/features/classes/delete-class";
import { ClassScannerControls } from "@/features/scanner-access/class-scanner-controls";
import { listClassSessions } from "@/features/classes/classes.server";
import { InvalidRequestError } from "@/features/classes/classes.server";
import { listCourses } from "@/features/courses/courses.server";
import { addDaysYmd, todayIstYmd } from "@/features/courses/schedule";
import { ScheduleCourseDrawer } from "@/features/courses/schedule-course-drawer";
import { WeeklyCalendar } from "@/features/courses/weekly-calendar";
import { formatDaysOfWeek } from "@/lib/college-fields";
import { facultyPageSession } from "@/lib/server/faculty-page";

export const dynamic = "force-dynamic";

const classWhen = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

function mondayOfWeekYmd(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const utc = new Date(Date.UTC(y!, m! - 1, d!));
  const day = utc.getUTCDay();
  const delta = day === 0 ? -6 : 1 - day;
  return addDaysYmd(ymd, delta);
}

const labels = {
  scheduled: "Scheduled",
  open: "Attendance open",
  closed: "Closed",
  archived: "Archived",
} as const;

export default async function FacultyClassesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await facultyPageSession();
  const params = await searchParams;
  const view =
    params.view === "list" || params.view === "courses" || params.view === "archived"
      ? params.view
      : "calendar";
  const cursor = typeof params.cursor === "string" ? params.cursor : undefined;
  const activeCourses = await listCourses(token, view === "archived");

  const weekStartYmd = mondayOfWeekYmd(todayIstYmd());
  const weekEndYmd = addDaysYmd(weekStartYmd, 7);

  let classPage: Awaited<ReturnType<typeof listClassSessions>> = {
    items: [],
    nextCursor: null,
  };
  let invalidPage = false;

  if (view === "calendar") {
    classPage = await listClassSessions(token, {
      from: new Date(`${weekStartYmd}T00:00:00+05:30`),
      to: new Date(`${weekEndYmd}T00:00:00+05:30`),
      limit: 100,
    });
  } else if (view === "list" || view === "archived") {
    try {
      classPage = await listClassSessions(token, {
        ...(view === "archived" ? { state: "archived" as const } : {}),
        limit: 50,
        ...(cursor ? { cursor } : {}),
      });
    } catch (error) {
      if (error instanceof InvalidRequestError) invalidPage = true;
      else throw error;
    }
  }

  const courseOptions = activeCourses
    .filter((course) => !course.archivedAt)
    .map((course) => ({ id: course.id, code: course.code, title: course.title }));

  return (
    <FacultyWorkspace title="Classes" section="classes">
      <div className="website-toolbar">
        <TabNav
          label="Schedule views"
          items={[
            { href: "/faculty", label: "Calendar", active: view === "calendar" },
            { href: "/faculty?view=list", label: "All classes", active: view === "list" },
            { href: "/faculty?view=courses", label: "Courses", active: view === "courses" },
            { href: "/faculty?view=archived", label: "Archived", active: view === "archived" },
          ]}
        />
        <div className="website-toolbar-actions">
          <RefreshFaculty />
          <ScheduleCourseDrawer />
          <CreateClassDrawer courses={courseOptions} />
        </div>
      </div>

      {view === "calendar" && (
        <WeeklyCalendar
          initialItems={classPage.items}
          initialWeekStart={weekStartYmd}
          courses={courseOptions}
        />
      )}

      {view === "courses" && (
        <>
          {courseOptions.length === 0 ? (
            <div className="website-panel website-empty">
              <h2>No active courses yet</h2>
              <p>
                Schedule a weekly course to generate recurring class sessions across the semester
                and enroll a department cohort in one step.
              </p>
            </div>
          ) : (
            <Reveal className="event-grid">
              {activeCourses
                .filter((course) => !course.archivedAt)
                .map((course) => (
                  <article key={course.id} className="event-card">
                    <div className="event-card-head">
                      <div>
                        <p className="website-muted">{course.code}</p>
                        <h2>{course.title}</h2>
                      </div>
                      <span className="event-badge">
                        {formatDaysOfWeek(course.daysOfWeek)} · {course.startTime}–{course.endTime}
                      </span>
                    </div>
                    <dl className="event-meta">
                      <div>
                        <dt>Cohort</dt>
                        <dd>
                          {course.department ?? "All branches"}
                          {course.semester ? ` · Sem ${course.semester}` : ""}
                          {course.section ? ` · Sec ${course.section}` : ""}
                        </dd>
                      </div>
                      <div>
                        <dt>Room &amp; faculty</dt>
                        <dd>
                          {course.room ?? "TBA"} · {course.facultyName}
                        </dd>
                      </div>
                      <div>
                        <dt>Schedule &amp; roster</dt>
                        <dd>
                          <span className="num">{course.enrolledCount}</span> enrolled ·{" "}
                          <span className="num">{course.upcomingSessionsCount}</span> upcoming (
                          <span className="num">{course.totalSessionsCount}</span> total)
                        </dd>
                      </div>
                    </dl>
                    <div className="event-card-actions">
                      <ButtonLink
                        href={`/faculty/courses/${course.id}`}
                        variant="primary"
                        icon={UsersThreeIcon}
                      >
                        Manage course &amp; roster
                      </ButtonLink>
                    </div>
                  </article>
                ))}
            </Reveal>
          )}
        </>
      )}

      {(view === "list" || view === "archived") && (
        <>
          {invalidPage ? (
            <div className="website-panel">
              <h2>Invalid page cursor</h2>
              <p>Return to the first page to continue browsing classes.</p>
              <ButtonLink href={`/faculty?view=${view}`} variant="primary">
                First page
              </ButtonLink>
            </div>
          ) : classPage.items.length === 0 ? (
            <div className="website-panel website-empty">
              <h2>{view === "archived" ? "No archived classes" : "No classes scheduled yet"}</h2>
              <p>
                {view === "archived"
                  ? "Archived class sessions are kept here for attendance record history."
                  : "Schedule a weekly course or create a single class session to start taking attendance."}
              </p>
              {view === "archived" && (
                <ButtonLink href="/faculty" icon={CalendarBlankIcon}>
                  Back to calendar
                </ButtonLink>
              )}
            </div>
          ) : (
            <Reveal className="event-grid">
              {classPage.items.map((item) => {
                const start = classWhen.format(new Date(item.startsAt));
                const end = new Intl.DateTimeFormat("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: true,
                  timeZone: "Asia/Kolkata",
                }).format(new Date(item.endsAt));
                return (
                  <article
                    key={item.id}
                    className={`event-card ${item.state === "archived" ? "event-card-archived" : ""}`}
                  >
                    <div className="event-card-head">
                      <div>
                        {item.courseCode && <p className="website-muted">{item.courseCode}</p>}
                        <h2>{item.title}</h2>
                      </div>
                      <span className={`event-badge event-badge-${item.state}`}>
                        {labels[item.state]}
                      </span>
                    </div>
                    <dl className="event-meta">
                      <div>
                        <dt>When (IST)</dt>
                        <dd>
                          {start} – {end}
                        </dd>
                      </div>
                      <div>
                        <dt>Room</dt>
                        <dd>{item.room ?? "Not set"}</dd>
                      </div>
                      <div>
                        <dt>Attendance</dt>
                        <dd>
                          <span className="num">{item.presentCount ?? 0}</span>
                          {item.enrolledCount !== null && item.enrolledCount !== undefined && (
                            <> / {item.enrolledCount} enrolled</>
                          )}
                        </dd>
                      </div>
                    </dl>
                    <div className="event-card-actions">
                      {item.state !== "archived" && (
                        <ButtonLink href={`/scan/${item.id}`} variant="primary" icon={ScanIcon}>
                          Take attendance
                        </ButtonLink>
                      )}
                      <ButtonLink
                        href={`/faculty/classes/${item.id}/attendance`}
                        icon={ListChecksIcon}
                      >
                        Attendance
                      </ButtonLink>
                      {item.state !== "archived" && (
                        <>
                          <ButtonLink
                            href={`/faculty/classes/${item.id}/edit`}
                            icon={PencilSimpleIcon}
                          >
                            Edit
                          </ButtonLink>
                          <ClassScannerControls classId={item.id} state={item.state} />
                          <DeleteClass classId={item.id} title={item.title} iconOnly />
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </Reveal>
          )}

          {(cursor || classPage.nextCursor) && (
            <Pagination
              label="Classes pages"
              first={cursor ? `/faculty?view=${view}` : undefined}
              next={
                classPage.nextCursor
                  ? `/faculty?view=${view}&cursor=${encodeURIComponent(classPage.nextCursor)}`
                  : undefined
              }
            />
          )}
        </>
      )}
    </FacultyWorkspace>
  );
}
