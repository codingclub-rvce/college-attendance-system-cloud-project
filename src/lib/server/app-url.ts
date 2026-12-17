import "server-only";

export function getRuntimeAppUrl(): string | undefined {
  // Next.js replaces direct NEXT_PUBLIC_ reads with their build-time values.
  const value: unknown = Reflect.get(process.env, "NEXT_PUBLIC_APP_URL");
  return typeof value === "string" ? value : undefined;
}
