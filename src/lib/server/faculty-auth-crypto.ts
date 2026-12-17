import { createHash, pbkdf2 as pbkdf2Callback, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derivePassword = promisify(pbkdf2Callback);
const ITERATIONS = 600_000;

export function secretDigest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(18).toString("base64url");
  const derived = await derivePassword(
    password,
    Buffer.from(salt, "base64url"),
    ITERATIONS,
    32,
    "sha256",
  );
  return `pbkdf2-sha256$${ITERATIONS}$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2-sha256" || parts[1] !== String(ITERATIONS)) {
    return false;
  }
  const salt = Buffer.from(parts[2]!, "base64url");
  const expected = Buffer.from(parts[3]!, "hex");
  if (salt.length < 12 || expected.length !== 32) return false;
  const actual = await derivePassword(password, salt, ITERATIONS, 32, "sha256");
  return timingSafeEqual(actual, expected);
}
