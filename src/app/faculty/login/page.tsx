import Link from "next/link";
import { LoginForm } from "@/features/faculty-access/login-form";
import { CollegeMark } from "@/features/brand/brand";
import { getFacultyAuthConfig } from "@/lib/server/faculty-auth-config";

export const dynamic = "force-dynamic";

export default async function FacultyLoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const rawNext = typeof sp.next === "string" ? sp.next : undefined;
  const nextPath =
    rawNext && (rawNext.startsWith("/scan/") || rawNext.startsWith("/faculty"))
      ? rawNext
      : "/faculty";

  let configured = false;
  try {
    getFacultyAuthConfig();
    configured = true;
  } catch {
    // Public sign-in page shows fallback message if misconfigured.
  }

  return (
    <main className="website-shell website-entry">
      <div className="website-panel website-entry-card">
        <CollegeMark size="lg" />
        <p className="sx-eyebrow">RV College of Engineering</p>
        <h1>Faculty sign-in</h1>
        {configured ? (
          <>
            <p className="website-muted">
              Sign in with your faculty account to manage courses, class schedules, and student
              attendance.
            </p>
            <LoginForm nextPath={nextPath} />
          </>
        ) : (
          <p role="alert">Faculty sign-in is currently unavailable. Check server configuration.</p>
        )}
        <Link className="website-link" href="/">
          Back to home
        </Link>
      </div>
    </main>
  );
}
