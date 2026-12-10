import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, badRequest } from "@/lib/api";
import { prisma } from "@/lib/prisma";

const paymentSchema = z.object({
  studentId: z.string().trim().min(1, "Siswa wajib dipilih"),
  amount: z.coerce.number().int().positive("Nominal harus lebih dari Rp0"),
  paidAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal pembayaran tidak valid"),
  periodMonth: z.coerce.number().int().min(1).max(12),
  periodYear: z.coerce.number().int().min(2000).max(2100),
  method: z.enum(["TUNAI", "TRANSFER", "QRIS"]).default("TUNAI"),
  note: z.string().trim().max(500).optional().nullable(),
});

export async function GET() {
  try {
    const [payments, students] = await Promise.all([
      prisma.payment.findMany({
        where: { category: "SPP" },
        orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
        take: 100,
        include: { student: { select: { id: true, nis: true, name: true, className: true, level: true } } },
      }),
      prisma.student.findMany({
        where: { status: "ACTIVE" },
        orderBy: [{ level: "asc" }, { className: "asc" }, { name: "asc" }],
        select: { id: true, nis: true, name: true, className: true, level: true, monthlyFee: true },
      }),
    ]);
    return NextResponse.json({ payments, students });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const parsed = paymentSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Data pembayaran tidak valid");
    const data = parsed.data;
    const date = new Date(`${data.paidAt}T12:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== data.paidAt) return badRequest("Tanggal pembayaran tidak valid");

    const result = await prisma.$transaction(async (tx) => {
      const student = await tx.student.findUnique({ where: { id: data.studentId } });
      if (!student || student.status !== "ACTIVE") return { error: "Siswa aktif tidak ditemukan.", status: 404 };
      if (student.monthlyFee <= 0) return { error: "Nominal SPP siswa belum diatur.", status: 400 };

      const periodStart = Date.UTC(data.periodYear, data.periodMonth - 1, 1);
      const entryMonth = Date.UTC(student.entryDate.getUTCFullYear(), student.entryDate.getUTCMonth(), 1);
      const now = new Date();
      const currentMonth = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
      const endMonth = student.endDate ? Date.UTC(student.endDate.getUTCFullYear(), student.endDate.getUTCMonth(), 1) : null;
      if (periodStart < entryMonth) return { error: "Periode pembayaran tidak boleh sebelum tanggal masuk siswa.", status: 400 };
      if (periodStart > currentMonth) return { error: "Pembayaran untuk periode mendatang belum dapat dicatat.", status: 400 };
      if (endMonth !== null && periodStart > endMonth) return { error: "Periode pembayaran melewati tanggal akhir siswa.", status: 400 };

      const previous = await tx.payment.aggregate({
        where: { studentId: student.id, category: "SPP", periodMonth: data.periodMonth, periodYear: data.periodYear },
        _sum: { amount: true },
      });
      const remaining = student.monthlyFee - (previous._sum.amount ?? 0);
      if (remaining <= 0) return { error: "SPP untuk periode ini sudah lunas.", status: 409 };
      if (data.amount > remaining) return { error: `Nominal melebihi sisa tagihan sebesar Rp${remaining.toLocaleString("id-ID")}.`, status: 400 };

      const receiptNo = `SPP-${data.paidAt.replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
      const payment = await tx.payment.create({
        data: {
          receiptNo,
          studentId: student.id,
          category: "SPP",
          label: "SPP",
          amount: data.amount,
          paidAt: date,
          periodMonth: data.periodMonth,
          periodYear: data.periodYear,
          method: data.method,
          note: data.note || null,
        },
        include: { student: { select: { id: true, nis: true, name: true, className: true, level: true } } },
      });
      return { payment };
    });

    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ payment: result.payment }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "Nomor kuitansi bentrok. Silakan ulangi pencatatan." }, { status: 409 });
    }
    return apiError(error);
  }
}
