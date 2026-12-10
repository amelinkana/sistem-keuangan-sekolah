import { NextResponse, type NextRequest } from "next/server";

const COOKIE = "school_session";
type Role = "ADMIN" | "TREASURER" | "VIEWER";

async function validSession(token: string, secret: string): Promise<{ role: Role; exp: number } | null> {
  try {
    const [payload, signature] = token.split(".");
    if (!payload || !signature) return null;
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const decode = (value: string) => Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - value.length % 4) % 4)), (char) => char.charCodeAt(0));
    const valid = await crypto.subtle.verify("HMAC", key, decode(signature), new TextEncoder().encode(payload));
    if (!valid) return null;
    const session = JSON.parse(new TextDecoder().decode(decode(payload))) as { role: Role; exp: number };
    if (!Number.isFinite(session.exp) || session.exp <= Date.now() || !["ADMIN", "TREASURER", "VIEWER"].includes(session.role)) return null;
    return session;
  } catch { return null; }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/login" || pathname.startsWith("/api/auth/")) return NextResponse.next();
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "AUTH_SECRET belum dikonfigurasi (minimal 32 karakter)." }, { status: 503 });
    return NextResponse.redirect(new URL("/login?configuration=required", request.url));
  }
  const session = await validSession(request.cookies.get(COOKIE)?.value ?? "", secret);
  if (!session) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Sesi tidak valid atau telah berakhir. Silakan masuk kembali." }, { status: 401 });
    const login = new URL("/login", request.url); login.searchParams.set("next", pathname);
    return NextResponse.redirect(login);
  }
  if ((pathname.startsWith("/api/users") || pathname === "/pengaturan" || pathname.startsWith("/pengaturan/")) && session.role !== "ADMIN") {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Akses khusus administrator." }, { status: 403 });
    return NextResponse.redirect(new URL("/", request.url));
  }
  if (request.method === "DELETE" && session.role !== "ADMIN") return NextResponse.json({ error: "Penghapusan hanya dapat dilakukan administrator." }, { status: 403 });
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && session.role === "VIEWER") return NextResponse.json({ error: "Akun hanya dapat melihat data." }, { status: 403 });
  const response = NextResponse.next();
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
