import { z } from "zod";

export const DeleteClassInput = z
  .object({
    title: z.string().min(1).max(160),
    confirmation: z.literal("delete"),
  })
  .strict();
