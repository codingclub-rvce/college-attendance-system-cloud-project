import { z } from "zod";

export const AttendanceState = z.enum(["recorded", "voided"]);
export const CorrectionInput = z
  .object({
    state: AttendanceState,
    reason: z
      .string()
      .refine((v) => !/[\u0000-\u001f\u007f]/.test(v), "Control characters are not allowed.")
      .transform((v) => v.trim())
      .pipe(z.string().min(1, "Enter a reason.").max(500, "Use at most 500 characters.")),
    editToken: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
export type CorrectionInput = z.infer<typeof CorrectionInput>;
export const CorrectionResult = z.object({ state: AttendanceState, changed: z.boolean() });
