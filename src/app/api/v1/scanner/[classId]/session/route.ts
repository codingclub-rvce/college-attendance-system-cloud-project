import { trustedClientIp } from "@/lib/server/trusted-client-ip";
import { NextRequest } from "next/server";
import { z } from "zod";
import { verifyScannerRequest } from "@/features/scanner-access/scanner-request.server";
import { apiError, apiSuccess } from "@/lib/api/response";
import { isValidUuid } from "@/features/classes/contracts";
import { isJsonContentType, readBoundedJson } from "@/lib/server/faculty-route";
import {
  scannerCookieName,
  unlockClassScanner,
} from "@/features/scanner-access/scanner-access.server";

const inputSchema = z
  .object({
    operatorLabel: z.string().trim().min(1).max(64),
    password: z.string().trim().min(1).max(128),
  })
  .strict();

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ classId: string }> },
) {
  const origin = verifyScannerRequest(request);
  if (!origin.ok) return origin.response;
  const { secure } = origin;

  const { classId } = await params;
  if (!isValidUuid(classId)) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid class link." }, 400);
  }
  if (!isJsonContentType(request.headers.get("content-type"))) {
    return apiError({ code: "UNSUPPORTED_MEDIA_TYPE", message: "Send a JSON request." }, 415);
  }

  const body = await readBoundedJson(request, 2048);
  if (body.kind === "too-large") {
    return apiError({ code: "PAYLOAD_TOO_LARGE", message: "Request is too large." }, 413);
  }
  const input = inputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!input.success) {
    return apiError(
      { code: "INVALID_REQUEST", message: "Enter your faculty ID/name and the class password." },
      400,
    );
  }

  try {
    const result = await unlockClassScanner(
      classId,
      input.data.operatorLabel.trim(),
      input.data.password,
      trustedClientIp(request.headers),
    );
    if (result.status === "denied") {
      return apiError(
        {
          code: "UNAUTHORIZED",
          message:
            "Could not unlock this class scanner. Check the password and ensure attendance is open.",
        },
        401,
      );
    }
    if (result.status === "limited") {
      return apiError(
        {
          code: "RATE_LIMITED",
          message: "Too many unlock attempts for this class. Try again shortly.",
        },
        429,
        { "Retry-After": String(result.retryAfterSeconds) },
      );
    }
    const response = apiSuccess({ classTitle: result.classTitle, expiresAt: result.expiresAt });
    response.cookies.set(scannerCookieName(secure, classId), result.token, {
      path: "/",
      httpOnly: true,
      sameSite: "strict",
      secure,
      expires: new Date(result.expiresAt),
    });
    return response;
  } catch {
    return apiError(
      { code: "INTERNAL_ERROR", message: "Scanner access is temporarily unavailable." },
      503,
    );
  }
}
