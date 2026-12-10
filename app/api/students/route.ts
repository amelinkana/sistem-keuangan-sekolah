import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, badRequest } from "@/lib/api";
import { prisma } from "@/lib/prisma";

const studentSchema = z.object({
  nis: z.string().trim().min(1, "NIS wajib diisi"),
  nisn: z.string().trim().optional().nullable(),
  name: z.string().trim().min(1, "Nama wajib diisi"),
  gender: z.string().optional().nullable(),
  level: z.enum(["SD", "SMP"]),
  className: z.string().trim().min(1, "Kelas wajib diisi"),
  entryDate: z.string().min(1, "Tanggal masuk wajib diisi"),
  guardianName: z.string().optional().nullable(),
  guardianPhone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  monthlyFee: z.coerce.number().int().min(0),
  status: z.enum(["ACTIVE", "GRADUATED", "TRANSFERRED", "LEFT"]).default("ACTIVE"),
  endDate: z.string().optional().nullable(),
});

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim();
    const level = searchParams.get("level");
    const status = searchParams.get("status");
    const students = await prisma.student.findMany({
      where: {
        ...(q ? { OR: [{ name: { contains: q } }, { nis: { contains: q } }, { className: { contains: q } }] } : {}),
        ...(level === "SD" || level === "SMP" ? { level } : {}),
        ...(status && ["ACTIVE", "GRADUATED", "TRANSFERRED", "LEFT"].includes(status) ? { status: status as "ACTIVE" | "GRADUATED" | "TRANSFERRED" | "LEFT" } : {}),
      },
      orderBy: [{ level: "asc" }, { className: "asc" }, { name: "asc" }],
      include: { _count: { select: { payments: true } } },
    });
    return NextResponse.json({ students });
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request) {
  try {
    const parsed = studentSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Data siswa tidak valid");
    const data = parsed.data;
    const student = await prisma.student.create({
      data: {
        ...data,
        nisn: data.nisn || null,
        entryDate: new Date(data.entryDate),
        endDate: data.endDate ? new Date(data.endDate) : null,
        guardianName: data.guardianName || null,
        guardianPhone: data.guardianPhone || null,
        address: data.address || null,
        gender: data.gender || null,
      },
    });
    return NextResponse.json({ student }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return badRequest("NIS atau NISN sudah terdaftar.");
    return apiError(error);
  }
}
