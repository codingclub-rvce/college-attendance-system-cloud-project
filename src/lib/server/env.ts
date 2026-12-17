import "server-only";
import { z } from "zod";

/**
 * Server-side environment validation.
 * Imported only by server modules. Missing or invalid values fail clearly.
 * Do not import this module from client components or browser-safe modules.
 */
const serverEnvSchema = z.object({
  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL is required")
    .refine(
      (url) => url.startsWith("postgresql://") || url.startsWith("postgres://"),
      "DATABASE_URL must be a valid PostgreSQL connection URL",
    ),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(25).default(10),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

const serverResult = serverEnvSchema.safeParse(process.env);
if (!serverResult.success) {
  console.error("Invalid server environment variables:");
  console.error(serverResult.error.flatten().fieldErrors);
  throw new Error("Server environment validation failed. Check your .env.local file.");
}

export const env = serverResult.data;
