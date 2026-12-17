import { apiError } from "@/lib/api/response";
import { getModelMeta, readModelBytes } from "@/features/student-id-ocr/model-files";

export const runtime = "nodejs";

/**
 * The public, Apache-2.0 recogniser model file, so the phone can run it locally.
 * The ?v= value is the content hash from /model/meta, which makes the response safe to cache forever.
 */
export async function GET(request: Request) {
  if (process.env.STUDENT_ID_OCR_ENABLED !== "true") {
    return apiError({ code: "NOT_FOUND", message: "Student ID recognition is not enabled." }, 404);
  }
  try {
    const meta = await getModelMeta();
    const etag = `"${meta.version}"`;
    if (request.headers.get("if-none-match") === etag) {
      return new Response(null, { status: 304, headers: { ETag: etag } });
    }
    const versioned = new URL(request.url).searchParams.get("v") === meta.version;
    const bytes = await readModelBytes();
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(bytes.length),
        ETag: etag,
        "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "no-cache",
      },
    });
  } catch {
    return apiError({ code: "INTERNAL_ERROR", message: "The model has not been fetched." }, 503);
  }
}
