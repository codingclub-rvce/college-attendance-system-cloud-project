import "server-only";
import { z } from "zod";
import { getRuntimeAppUrl } from "./app-url";

export function getFacultyAuthConfig() {
  const rawUrl =
    getRuntimeAppUrl() ??
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.NODE_ENV !== "production" ? "http://localhost:3000" : undefined);

  const parsed = z.string().url().safeParse(rawUrl);
  if (!parsed.success) {
    throw new Error("Faculty portal configuration requires a valid NEXT_PUBLIC_APP_URL.");
  }

  return {
    NEXT_PUBLIC_APP_URL: parsed.data,
  };
}
