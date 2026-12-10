import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, badRequest } from "@/lib/api";
import { prisma } from "@/lib/prisma";

const updateSchema = z.object({
  nis: z.string().trim().min(1), nisn: z.string().trim().optional().nullable(), name: z.string().trim().min(1),
  gender: z.string().optional().nullable(), level: z.enum(["SD", "SMP"]), className: z.string().trim().min(1),
  entryDate: z.string().min(1), guardianName: z.string().optional().nullable(), guardianPhone: z.string().optional().nullable(),
  address: z.string().optional().nullable(), monthlyFee: z.coerce.number().int().min(0),
  status: z.enum(["ACTIVE", "GRADUATED", "TRANSFERRED", "LEFT"]), endDate: z.string().optional().nullable(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Data tidak valid");
    const d = parsed.data;
    const student = await prisma.student.update({ where: { id }, data: {
      ...d, nisn: d.nisn || null, entryDate: new Date(d.entryDate), endDate: d.endDate ? new Date(d.endDate) : null,
      guardianName: d.guardianName || null, guardianPhone: d.guardianPhone || null, address: d.address || null, gender: d.gender || null,
    } });
    return NextResponse.json({ student });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025") return NextResponse.json({ error: "Siswa tidak ditemukan." }, { status: 404 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return badRequest("NIS atau NISN sudah digunakan.");
    return apiError(error);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await prisma.student.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025") return NextResponse.json({ error: "Siswa tidak ditemukan." }, { status: 404 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2003") return badRequest("Siswa memiliki riwayat transaksi dan tidak dapat dihapus.");
    return apiError(error);
  }
}
