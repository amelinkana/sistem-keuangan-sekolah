import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, badRequest } from "@/lib/api";
import { prisma } from "@/lib/prisma";

const entrySchema = z.object({
  direction: z.enum(["INCOME", "EXPENSE"]),
  label: z.string().trim().min(2, "Keterangan minimal 2 karakter").max(100),
  amount: z.coerce.number().int().positive("Nominal harus lebih dari Rp0"),
  paidAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal transaksi tidak valid"),
  method: z.enum(["TUNAI", "TRANSFER", "QRIS"]).default("TUNAI"),
  studentId: z.string().trim().optional().nullable(),
  note: z.string().trim().max(500).optional().nullable(),
});

export async function POST(request: Request) {
  try {
    const parsed = entrySchema.safeParse(await request.json());
    if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Data transaksi tidak valid");
    const data = parsed.data;
    const paidAt = new Date(`${data.paidAt}T12:00:00.000Z`);
    if (Number.isNaN(paidAt.getTime()) || paidAt.toISOString().slice(0, 10) !== data.paidAt) return badRequest("Tanggal transaksi tidak valid.");

    if (data.studentId) {
      const student = await prisma.student.findUnique({ where: { id: data.studentId }, select: { id: true } });
      if (!student) return NextResponse.json({ error: "Siswa tidak ditemukan." }, { status: 404 });
    }

    const prefix = data.direction === "INCOME" ? "IN" : "OUT";
    const receiptNo = `${prefix}-${data.paidAt.replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
    const entry = await prisma.financeEntry.create({
      data: { receiptNo, direction: data.direction, label: data.label, amount: data.amount, paidAt, method: data.method, studentId: data.studentId || null, note: data.note || null },
      include: { student: { select: { id: true, nis: true, name: true, className: true, level: true } } },
    });
    return NextResponse.json({ entry }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "Nomor transaksi bentrok. Silakan ulangi pencatatan." }, { status: 409 });
    }
    return apiError(error);
  }
}
