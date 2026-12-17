import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url("NEXT_PUBLIC_APP_URL must be a valid URL"),
});

const publicResult = publicEnvSchema.safeParse({
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
});
if (!publicResult.success) {
  console.error("Invalid public environment variables:");
  console.error(publicResult.error.flatten().fieldErrors);
  throw new Error("Public environment validation failed. Check your .env.local file.");
}

/** Environment values safe to import from browser and server modules. */
export const publicEnv = publicResult.data;
