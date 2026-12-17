import "server-only";
import type { NextRequest } from "next/server";
import { apiError } from "@/lib/api/response";
import { getFacultyAuthConfig } from "@/lib/server/faculty-auth-config";

export function verifyScannerRequest(request: NextRequest) {
  let app: URL;
  try {
    app = new URL(getFacultyAuthConfig().NEXT_PUBLIC_APP_URL);
  } catch {
    return {
      ok: false as const,
      response: apiError(
        { code: "INTERNAL_ERROR", message: "Scanner access is unavailable." },
        503,
      ),
    };
  }
  const secure = app.protocol === "https:";
  if (
    !secure &&
    !(app.protocol === "http:" && (app.hostname === "localhost" || app.hostname === "127.0.0.1"))
  ) {
    return {
      ok: false as const,
      response: apiError(
        { code: "INTERNAL_ERROR", message: "Scanner access requires HTTPS." },
        503,
      ),
    };
  }
  const fetchSite = request.headers.get("sec-fetch-site");
  if (request.headers.get("origin") !== app.origin || (fetchSite && fetchSite !== "same-origin")) {
    return {
      ok: false as const,
      response: apiError(
        { code: "CSRF_REJECTED", message: "Request origin could not be verified." },
        403,
      ),
    };
  }
  return { ok: true as const, secure };
}
