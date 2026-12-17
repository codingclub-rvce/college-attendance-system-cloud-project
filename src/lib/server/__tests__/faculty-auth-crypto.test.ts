import { describe, expect, it } from "vitest";
import { hashPassword, secretDigest, verifyPassword } from "../faculty-auth-crypto";

describe("faculty auth cryptography", () => {
  it("hashes and verifies PBKDF2-SHA256 passwords safely", async () => {
    const hash = await hashPassword("rvce-faculty-pass");
    expect(hash.startsWith("pbkdf2-sha256$600000$")).toBe(true);
    expect(await verifyPassword("rvce-faculty-pass", hash)).toBe(true);
    expect(await verifyPassword("wrong-password", hash)).toBe(false);
    expect(await verifyPassword("rvce-faculty-pass", "invalid-format")).toBe(false);
  });

  it("produces deterministic 64-char SHA-256 hex digests", () => {
    const d1 = secretDigest("class-scanner-password:123:DEMO-CLOUD");
    const d2 = secretDigest("class-scanner-password:123:DEMO-CLOUD");
    expect(d1).toBe(d2);
    expect(d1).toMatch(/^[a-f0-9]{64}$/);
  });
});
