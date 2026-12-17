"use client";

import Link from "next/link";

export default function FacultyError({ reset }: { reset: () => void }) {
  return (
    <main className="auth-shell">
      <h1>Faculty portal is unavailable</h1>
      <p>We could not load this page. Try again, or sign in again if your session has ended.</p>
      <button className="auth-submit" type="button" onClick={reset}>
        Try again
      </button>
      <Link className="auth-back" href="/faculty/login">
        Faculty sign-in
      </Link>
    </main>
  );
}
