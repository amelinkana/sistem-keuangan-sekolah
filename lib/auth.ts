import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "school_session";
export type UserRole = "ADMIN" | "TREASURER" | "VIEWER";
export type Session = { sub: string; name: string; role: UserRole; exp: number };

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) throw new Error("AUTH_SECRET harus diatur dengan minimal 32 karakter.");
  return value;
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, key] = stored.split(":");
  if (!salt || !key || !/^[a-f0-9]{128}$/i.test(key)) return false;
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(key, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function createSession(user: { id: string; name: string; role: UserRole }) {
  const payload = Buffer.from(JSON.stringify({ sub: user.id, name: user.name, role: user.role, exp: Date.now() + 8 * 60 * 60 * 1000 } satisfies Session)).toString("base64url");
  const signature = createHmac("sha256", secret()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifySession(token: string): Session | null {
  try {
    const [payload, signature] = token.split(".");
    if (!payload || !signature) return null;
    const expected = createHmac("sha256", secret()).update(payload).digest();
    const actual = Buffer.from(signature, "base64url");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Session;
    if (session.exp <= Date.now() || !session.sub || !["ADMIN", "TREASURER", "VIEWER"].includes(session.role)) return null;
    return session;
  } catch { return null; }
}

export function getSession(request: Request) {
  const cookie = request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  return cookie ? verifySession(decodeURIComponent(cookie.slice(SESSION_COOKIE.length + 1))) : null;
}

export function cookieOptions() {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/", maxAge: 8 * 60 * 60 };
}
