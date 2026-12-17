import { isIP } from "node:net";

// Enable only behind a proxy that overwrites this header on every request.
export function trustedClientIp(headers: Headers): string | null {
  const name = process.env.VERIFICATION_TRUSTED_CLIENT_IP_HEADER?.trim();
  const ip = name && headers.get(name)?.trim();
  return ip && isIP(ip) ? ip : null;
}
