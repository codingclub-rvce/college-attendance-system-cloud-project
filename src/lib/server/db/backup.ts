import "server-only";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { env } from "@/lib/server/env";

const exec = promisify(execFile);
const MAX_BACKUP_BYTES = 64 * 1024 * 1024;

export async function dumpDatabase(signal: AbortSignal) {
  const connection = new URL(env.DATABASE_URL);
  const password =
    connection.searchParams.get("password") ?? decodeURIComponent(connection.password);
  connection.password = "";
  connection.searchParams.delete("password");

  const { stdout } = await exec(
    "pg_dump",
    ["--format=custom", "--no-password", "--dbname", connection.href],
    {
      encoding: "buffer",
      env: {
        ...process.env,
        DATABASE_URL: undefined,
        PGPASSWORD: password,
        PGCONNECT_TIMEOUT: "10",
      },
      maxBuffer: MAX_BACKUP_BYTES,
      timeout: 60_000,
      signal,
      windowsHide: true,
    },
  );
  if (stdout.subarray(0, 5).toString() !== "PGDMP") throw new Error("Invalid backup archive");
  return stdout;
}
