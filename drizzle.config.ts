import { defineConfig } from "drizzle-kit";

// drizzle.config.ts is only used by drizzle-kit CLI (db:generate, db:migrate, db:studio).
// The runtime DB connection lives in src/lib/server/db/index.ts.
// DATABASE_URL must be set in your .env.local for migration commands.

export default defineConfig({
  schema: "./src/lib/server/db/schema.ts",
  out: "./drizzle/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  verbose: true,
  strict: true,
});
