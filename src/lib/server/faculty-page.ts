import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { facultySessionCookieName, readFacultySession } from "./faculty-auth";
import { getFacultyAuthConfig } from "./faculty-auth-config";

export async function facultyPageSession() {
  const config = getFacultyAuthConfig();
  const cookieStore = await cookies();
  const token = cookieStore.get(
    facultySessionCookieName(new URL(config.NEXT_PUBLIC_APP_URL).protocol === "https:"),
  )?.value;
  if (!token) redirect("/faculty/login");
  const session = await readFacultySession(token);
  if (!session) redirect("/faculty/login");
  return { token, session };
}

export async function optionalFacultySession() {
  try {
    const config = getFacultyAuthConfig();
    const cookieStore = await cookies();
    const token = cookieStore.get(
      facultySessionCookieName(new URL(config.NEXT_PUBLIC_APP_URL).protocol === "https:"),
    )?.value;
    if (!token) return null;
    const session = await readFacultySession(token);
    return session ? { token, session } : null;
  } catch {
    return null;
  }
}
