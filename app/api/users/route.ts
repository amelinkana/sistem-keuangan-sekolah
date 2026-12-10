import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, badRequest } from "@/lib/api";
import { hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const userSchema = z.object({ name: z.string().trim().min(2).max(100), username: z.string().trim().min(3).max(50).regex(/^[a-zA-Z0-9._-]+$/), password: z.string().min(12).max(128), role: z.enum(["ADMIN", "TREASURER", "VIEWER"]) });

export async function GET() {
  try { return NextResponse.json({ users: await prisma.user.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, username: true, role: true, createdAt: true } }) }); }
  catch (error) { return apiError(error); }
}

export async function POST(request: Request) {
  try {
    const parsed = userSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Data pengguna tidak valid.");
    const user = await prisma.user.create({ data: { ...parsed.data, passwordHash: hashPassword(parsed.data.password) }, select: { id: true, name: true, username: true, role: true, createdAt: true } });
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return badRequest("Nama pengguna sudah digunakan.");
    return apiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url); const id = searchParams.get("id");
    if (!id) return badRequest("ID pengguna wajib diisi.");
    if (await prisma.user.count() <= 1) return badRequest("Pengguna admin terakhir tidak dapat dihapus.");
    await prisma.user.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) { return apiError(error); }
}
