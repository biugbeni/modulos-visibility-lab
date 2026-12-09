import { createHash, timingSafeEqual } from "node:crypto";

export function isAdmin(request: Request): boolean {
  const expected = process.env.ADMIN_API_TOKEN;
  if (!expected) return false;
  const supplied = request.headers.get("x-admin-token") || "";
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(supplied), hash(expected));
}
