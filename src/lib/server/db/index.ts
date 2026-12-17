import "server-only";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { env } from "@/lib/server/env";
import * as schema from "./schema";

/**
 * Server-only PostgreSQL connection via Drizzle ORM.
 * Guarded by "server-only" so it cannot leak into browser bundles.
 */
const client = postgres(env.DATABASE_URL, {
  max: env.DATABASE_POOL_MAX,
  connect_timeout: 10,
  idle_timeout: 20,
});

export const db = drizzle(client, { schema });

export * from "./schema";

/**
 * Test database connectivity without running migrations.
 */
export async function testDbConnection(): Promise<boolean> {
  try {
    await client`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
