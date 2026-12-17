import { trustedClientIp } from "@/lib/server/trusted-client-ip";
import { apiError, apiSuccess } from "@/lib/api/response";
import {
  BAND_HEIGHT,
  MAX_BAND_WIDTH,
  MIN_BAND_WIDTH,
  recognizeBand,
} from "@/features/student-id-ocr/recognizer";

export const runtime = "nodejs";

/** Per-instance guard so a burst of requests cannot exhaust the CPU. Not a shared rate limit. */
const MAX_IN_FLIGHT = 2;
let inFlight = 0;

/** Reads at most `limit` bytes of the body; returns null when the body is larger. */
async function readCapped(request: Request, limit: number): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const out = new Uint8Array(limit);
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return out.subarray(0, n);
    if (n + value.length > limit) {
      await reader.cancel();
      return null;
    }
    out.set(value, n);
    n += value.length;
  }
}

/**
 * Reads the Student ID from one cropped, upright band image sent by the phone.
 * Body: raw RGB bytes (width x 48 x 3) as application/octet-stream. The image is processed in
 * memory only: it is never stored or logged. The result is a candidate, not proof of membership.
 *
 * Recognition and public verification use separate request budgets.
 */
export async function POST(request: Request) {
  if (process.env.STUDENT_ID_OCR_ENABLED !== "true") {
    return apiError({ code: "NOT_FOUND", message: "Student ID recognition is not enabled." }, 404);
  }
  if (!(request.headers.get("content-type") ?? "").startsWith("application/octet-stream")) {
    return apiError({ code: "UNSUPPORTED_MEDIA_TYPE", message: "Send raw RGB bytes." }, 415);
  }
  const url = new URL(request.url);
  const width = Number(url.searchParams.get("width"));
  const tryFlip = url.searchParams.get("flip") === "1";
  if (!Number.isInteger(width) || width < MIN_BAND_WIDTH || width > MAX_BAND_WIDTH) {
    return apiError(
      {
        code: "INVALID_REQUEST",
        message: "Invalid band width.",
        fields: [{ path: "width", code: "out_of_range" }],
      },
      400,
    );
  }
  const expected = width * BAND_HEIGHT * 3;
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > expected) {
    return apiError({ code: "PAYLOAD_TOO_LARGE", message: "Band image is too large." }, 413);
  }
  if (inFlight >= MAX_IN_FLIGHT) {
    return apiError(
      { code: "RATE_LIMITED", message: "Recognition is busy. Try again shortly." },
      429,
      {
        "Retry-After": "1",
      },
    );
  }
  inFlight += 1;
  try {
    const body = await readCapped(request, expected);
    if (body === null) {
      return apiError({ code: "PAYLOAD_TOO_LARGE", message: "Band image is too large." }, 413);
    }
    if (body.length !== expected) {
      return apiError(
        { code: "INVALID_REQUEST", message: "Body size does not match the band dimensions." },
        400,
      );
    }
    const [{ consumeRequestBudget }, { db }, { secretDigest }] = await Promise.all([
      import("@/lib/server/request-budget"),
      import("@/lib/server/db"),
      import("@/lib/server/faculty-auth-crypto"),
    ]);
    const budget = await consumeRequestBudget(
      db,
      secretDigest("ocr:" + (trustedClientIp(request.headers) ?? "shared")),
      120,
      60,
    );
    if (!budget.allowed)
      return apiError(
        { code: "RATE_LIMITED", message: "Recognition is busy. Try again shortly." },
        429,
        { "Retry-After": String(budget.retryAfterSeconds) },
      );
    const reading = await recognizeBand(body, width, tryFlip);
    return apiSuccess(reading);
  } catch {
    return apiError(
      {
        code: "INTERNAL_ERROR",
        message: "Recognition is unavailable. Check that the model has been fetched.",
      },
      503,
    );
  } finally {
    inFlight -= 1;
  }
}
