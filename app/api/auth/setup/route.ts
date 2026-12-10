import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, badRequest } from "@/lib/api";
import { cookieOptions, createSession, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const setupSchema = z.object({ name: z.string().trim().min(2).max(100), username: z.string().trim().min(3).max(50).regex(/^[a-zA-Z0-9._-]+$/), password: z.string().min(12).max(128) });

export async function POST(request: Request) {
  try {
    const parsed = setupSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Data administrator tidak valid.");
    const user = await prisma.$transaction(async (tx) => {
      if (await tx.user.count() > 0) return null;
      return tx.user.create({ data: { ...parsed.data, passwordHash: hashPassword(parsed.data.password), role: "ADMIN" }, select: { id: true, name: true, role: true } });
    });
    if (!user) return NextResponse.json({ error: "Administrator awal sudah dibuat. Silakan masuk." }, { status: 409 });
    const response = NextResponse.json({ user });
    response.cookies.set("school_session", createSession(user), cookieOptions());
    return response;
  } catch (error) { return apiError(error); }
}
