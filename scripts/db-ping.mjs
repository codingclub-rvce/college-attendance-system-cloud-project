import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is required. Copy .env.example to .env.local and set it first.");
  process.exit(1);
}
if (!url.startsWith("postgresql://") && !url.startsWith("postgres://")) {
  console.error("DATABASE_URL must begin with postgresql:// or postgres://.");
  process.exit(1);
}

const sql = postgres(url, { max: 1, connect_timeout: 5 });
try {
  await sql`SELECT 1`;
  console.log("PostgreSQL connection succeeded (SELECT 1).");
} catch {
  console.error(
    "Could not connect to PostgreSQL. Check that the server is running and DATABASE_URL is correct.",
  );
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 1 });
}
