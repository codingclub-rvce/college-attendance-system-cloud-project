import { pbkdf2 as pbkdf2Callback, randomBytes } from "node:crypto";
import { promisify } from "node:util";

const derivePassword = promisify(pbkdf2Callback);
const ITERATIONS = 600_000;

const password = process.argv[2] ?? process.env.FACULTY_PASSWORD;
if (!password || password.length < 8) {
  console.error("Usage: npm run faculty:hash-password -- '<password-min-8-chars>'");
  process.exit(1);
}

const salt = randomBytes(18).toString("base64url");
const derived = await derivePassword(
  password,
  Buffer.from(salt, "base64url"),
  ITERATIONS,
  32,
  "sha256",
);

console.log(`pbkdf2-sha256$${ITERATIONS}$${salt}$${derived.toString("hex")}`);
