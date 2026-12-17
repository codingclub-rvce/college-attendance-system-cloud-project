import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import { facultyJson, facultyOperationError, facultyRequest } from "@/lib/server/faculty-route";
import { RosterImportInput } from "@/features/students/import-contracts";
import { commitRoster, previewRoster } from "@/features/students/import.server";

export async function POST(request: NextRequest) {
  const auth = await facultyRequest(request, true);
  if (!auth.ok) return auth.response;
  const body = await facultyJson(request, 1_500_000);
  if (!body.ok) return body.response;
  const input = RosterImportInput.safeParse(body.value);
  if (!input.success) {
    return apiError(
      {
        code: "INVALID_REQUEST",
        message: "Select a CSV, preview it, and confirm before importing.",
      },
      400,
    );
  }
  try {
    return apiSuccess(
      input.data.action === "preview"
        ? await previewRoster(auth.token, input.data.csv)
        : await commitRoster(
            auth.token,
            input.data.csv,
            input.data.reviewToken,
            input.data.confirmed,
          ),
    );
  } catch (error) {
    return facultyOperationError(error);
  }
}
