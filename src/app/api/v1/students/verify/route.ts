import { trustedClientIp } from "@/lib/server/trusted-client-ip";
import { NextRequest } from "next/server";
import { apiSuccess, apiError } from "@/lib/api/response";
import { StudentVerificationRequestSchema } from "@/features/student-verification/contracts";
import { normalizeIdentifier } from "@/features/student-verification/normalization";
import { verifyStudent } from "@/features/student-verification/verify.server";
import { getSharedRateLimiter } from "@/features/student-verification/limiter.server";

const MAX_BODY_BYTES = 1024;

export async function POST(request: NextRequest) {
  const contentType = request.headers.get("content-type");
  if (!contentType || contentType.split(";", 1)[0]?.trim().toLowerCase() !== "application/json") {
    return apiError(
      { code: "UNSUPPORTED_MEDIA_TYPE", message: "Content-Type must be application/json." },
      415,
    );
  }

  const declaredLength = request.headers.get("content-length");
  if (
    declaredLength !== null &&
    (!/^\d+$/.test(declaredLength) || Number(declaredLength) > MAX_BODY_BYTES)
  ) {
    return apiError(
      {
        code: "PAYLOAD_TOO_LARGE",
        message: `Payload too large. Maximum body size is ${MAX_BODY_BYTES} bytes.`,
      },
      413,
    );
  }

  let rawBody: string;
  try {
    const reader = request.body?.getReader();
    if (!reader) throw new Error("Missing request body");
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_BODY_BYTES) {
          try {
            await reader.cancel();
          } catch {
            /* ignore */
          }
          return apiError(
            {
              code: "PAYLOAD_TOO_LARGE",
              message: `Payload too large. Maximum body size is ${MAX_BODY_BYTES} bytes.`,
            },
            413,
          );
        }
        chunks.push(value);
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        /* ignore */
      }
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    rawBody = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return apiError({ code: "INVALID_REQUEST", message: "Failed to read request body." }, 400);
  }

  let bodyJson: unknown;
  try {
    bodyJson = JSON.parse(rawBody);
  } catch {
    return apiError({ code: "INVALID_REQUEST", message: "Malformed JSON payload." }, 400);
  }

  const parseResult = StudentVerificationRequestSchema.safeParse(bodyJson);
  if (!parseResult.success) {
    const fields = parseResult.error.issues.map((issue) => {
      const customCode = (issue as typeof issue & { params?: { code?: unknown } }).params?.code;
      return {
        path: issue.path.join("."),
        code: typeof customCode === "string" ? customCode : issue.code,
        message: issue.message,
      };
    });
    return apiError(
      { code: "INVALID_REQUEST", message: "Provide one supported identifier.", fields },
      400,
    );
  }

  const { type, value } = parseResult.data.identifier;
  const normalizedValue = normalizeIdentifier(value);

  const limiter = getSharedRateLimiter();
  if (!limiter) {
    return apiError(
      {
        code: "VERIFICATION_UNAVAILABLE",
        message: "Verification service is temporarily unavailable. Please try again later.",
      },
      503,
    );
  }
  try {
    const limitResult = await limiter.checkLimit(trustedClientIp(request.headers) ?? "shared");
    if (!limitResult.allowed) {
      const retryAfter = limitResult.retryAfterSeconds
        ? String(limitResult.retryAfterSeconds)
        : "60";
      return apiError(
        {
          code: "RATE_LIMITED",
          message: "Verification limit reached. Please wait before retrying.",
        },
        429,
        { "Retry-After": retryAfter },
      );
    }
  } catch {
    return apiError(
      {
        code: "VERIFICATION_UNAVAILABLE",
        message: "Verification service is temporarily unavailable. Please try again later.",
      },
      503,
    );
  }

  try {
    const data = await verifyStudent({ type, value: normalizedValue });
    return apiSuccess(data, 200);
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code ?? "")
        : "";
    const isDbUnavailable =
      /^(08[0-9A-Z]{3}|57P\d{2}|53300|ETIMEDOUT|ENOTFOUND|ECONNREFUSED|ECONNRESET|CONNECT_TIMEOUT|CONNECTION_CLOSED)$/.test(
        code,
      );
    if (isDbUnavailable) {
      return apiError(
        {
          code: "VERIFICATION_UNAVAILABLE",
          message: "Verification service is temporarily unavailable. Please try again later.",
        },
        503,
      );
    }
    return apiError(
      { code: "INTERNAL_ERROR", message: "An internal error occurred during verification." },
      500,
    );
  }
}

function methodNotAllowed() {
  return apiError({ code: "METHOD_NOT_ALLOWED", message: "Method not allowed. Use POST." }, 405, {
    Allow: "POST",
  });
}

export const GET = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
