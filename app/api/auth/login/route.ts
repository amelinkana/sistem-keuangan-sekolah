import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, badRequest } from "@/lib/api";
import { cookieOptions, createSession, verifyPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const loginSchema = z.object({ username: z.string().trim().min(1), password: z.string().min(1).max(128) });

export async function POST(request: Request) {
  try {
    const parsed = loginSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest("Nama pengguna atau kata sandi tidak valid.");
    const user = await prisma.user.findUnique({ where: { username: parsed.data.username } });
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) return NextResponse.json({ error: "Nama pengguna atau kata sandi salah." }, { status: 401 });
    const response = NextResponse.json({ user: { id: user.id, name: user.name, role: user.role } });
    response.cookies.set("school_session", createSession(user), cookieOptions());
    return response;
  } catch (error) { return apiError(error); }
}
