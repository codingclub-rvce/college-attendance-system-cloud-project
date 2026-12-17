import Link from "next/link";
import {
  ArrowRightIcon,
  ChalkboardTeacherIcon,
  CloudIcon,
  IdentificationCardIcon,
} from "@phosphor-icons/react/ssr";
import { CollegeCredit, CollegeEmblem, CollegeMark } from "@/features/brand/brand";
import { ThemeToggle } from "@/features/faculty-ui/theme-toggle";
import { optionalFacultySession } from "@/lib/server/faculty-page";
import { FacultyShell } from "./faculty/faculty-shell";
import { FacultyWorkspace } from "./faculty/faculty-workspace";
import { WebsiteShell } from "./website-shell";
import "./home.css";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const facultySession = await optionalFacultySession();
  if (facultySession) {
    return (
      <FacultyShell facultyName={facultySession.session.faculty.fullName}>
        <FacultyWorkspace title="Faculty workspace" section="home">
          <section className="website-panel website-form">
            <p className="website-muted">
              Signed in as {facultySession.session.faculty.fullName} (
              {facultySession.session.faculty.email}). Manage class schedules, student enrollments,
              attendance scans, and reports.
            </p>
            <div className="website-scanner-actions">
              <Link className="sx-primary website-action" href="/faculty">
                Go to class calendar
              </Link>
              <Link className="sx-secondary website-action" href="/faculty/cloud">
                Cloud syllabus map
              </Link>
              <Link className="sx-secondary website-action" href="/faculty/settings">
                Account &amp; passwords
              </Link>
            </div>
            <Link className="website-link" href="/verify">
              Open student timetable check
            </Link>
          </section>
        </FacultyWorkspace>
      </FacultyShell>
    );
  }

  return (
    <WebsiteShell>
      <div className="website-shell home-shell">
        <header className="home-header">
          <div className="home-brand">
            <span className="home-brand-mark">
              <CollegeMark size="sm" />
            </span>
            <span>
              College Attendance <strong>RVCE</strong>
            </span>
          </div>
          <ThemeToggle />
        </header>
        <main className="home-main">
          <div className="home-intro">
            <CollegeEmblem priority />
            <p className="sx-eyebrow">Academic Attendance</p>
            <h1 className="home-title">
              Class
              <br />
              attendance.
            </h1>
            <p className="home-description">
              Weekly class scheduling, Student ID barcode and OCR scanning, and student timetables
              for RV College of Engineering.
            </p>
          </div>
          <nav className="home-access" aria-label="Attendance services">
            <Link className="home-route" href="/faculty/login">
              <span className="home-route-icon">
                <ChalkboardTeacherIcon size={24} aria-hidden />
              </span>
              <span className="home-route-copy">
                <span className="home-route-title">Faculty portal</span>
                <span className="home-route-description">
                  Schedule weekly classes, manage students, take attendance, and export reports.
                </span>
              </span>
              <ArrowRightIcon className="home-route-arrow" size={20} aria-hidden />
            </Link>
            <Link className="home-route" href="/verify">
              <span className="home-route-icon">
                <IdentificationCardIcon size={24} aria-hidden />
              </span>
              <span className="home-route-copy">
                <span className="home-route-title">Student timetable &amp; ID check</span>
                <span className="home-route-description">
                  Scan a college ID card or enter a USN to confirm enrollment and view scheduled
                  classes.
                </span>
                <span className="home-route-note">No sign-in needed</span>
              </span>
              <ArrowRightIcon className="home-route-arrow" size={20} aria-hidden />
            </Link>
            <Link className="home-route" href="/cloud">
              <span className="home-route-icon">
                <CloudIcon size={24} aria-hidden />
              </span>
              <span className="home-route-copy">
                <span className="home-route-title">Cloud syllabus map · IS355TBD</span>
                <span className="home-route-description">
                  Inspect how Units I–V, Cloudonomics, SOA APIs, and container capacity map to this
                  system.
                </span>
                <span className="home-route-note">Live telemetry &amp; SOA probe</span>
              </span>
              <ArrowRightIcon className="home-route-arrow" size={20} aria-hidden />
            </Link>
          </nav>
        </main>
        <footer className="home-footer">
          <CollegeCredit />
        </footer>
      </div>
    </WebsiteShell>
  );
}
