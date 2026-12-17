import { z } from "zod";
import { StudentInput } from "./contracts";

export const REVIEW_TOKEN_PATTERN =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.[A-Za-z0-9_-]{43}$/;

export const RosterImportInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("preview"), csv: z.string().min(1).max(240_000) }).strict(),
  z
    .object({
      action: z.literal("commit"),
      csv: z.string().min(1).max(240_000),
      reviewToken: z.string().regex(REVIEW_TOKEN_PATTERN),
      confirmed: z.literal(true),
    })
    .strict(),
]);

export interface ImportPreviewRow {
  row: number;
  status: "create" | "skip" | "error";
  name: string;
  usn: string;
  studentId: string;
  message: string;
  profile?: StudentInput;
}

export interface ImportPreview {
  rows: ImportPreviewRow[];
  reviewToken: string;
}

export interface ImportResult {
  created: number;
  skipped: number;
  failed: number;
  total: number;
}

export const ImportPreviewSchema = z.object({
  rows: z
    .array(
      z.object({
        row: z.number().int(),
        status: z.enum(["create", "skip", "error"]),
        name: z.string(),
        usn: z.string(),
        studentId: z.string(),
        message: z.string(),
        profile: StudentInput.optional(),
      }),
    )
    .max(500),
  reviewToken: z.string().regex(REVIEW_TOKEN_PATTERN),
});

export const ImportResultSchema = z.object({
  created: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
});
