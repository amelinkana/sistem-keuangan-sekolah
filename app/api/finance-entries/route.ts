import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, badRequest } from "@/lib/api";
import { prisma } from "@/lib/prisma";

const entrySchema = z.object({
  direction: z.enum(["INCOME", "EXPENSE"]),
  label: z.string().trim().min(2, "Keterangan minimal 2 karakter").max(100),
  amount: z.coerce.number().int().positive("Nominal harus lebih dari Rp0").max(Number.MAX_SAFE_INTEGER),
  paidAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal transaksi tidak valid"),
  method: z.enum(["TUNAI", "TRANSFER", "QRIS"]).default("TUNAI"),
  studentId: z.string().trim().optional().nullable(),
  note: z.string().trim().max(500).optional().nullable(),
});

function isValidDate(value: string) {
  const date = new Date(`${value}T12:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function GET() {
  try {
    const [payments, income, expenses] = await Promise.all([
      prisma.payment.aggregate({ _sum: { amount: true } }),
      prisma.financeEntry.aggregate({ where: { direction: "INCOME", voidedAt: null }, _sum: { amount: true } }),
      prisma.financeEntry.aggregate({ where: { direction: "EXPENSE", voidedAt: null }, _sum: { amount: true } }),
    ]);
    const totalIncome = (payments._sum.amount ?? 0) + (income._sum.amount ?? 0);
    const totalExpenses = expenses._sum.amount ?? 0;
    return NextResponse.json({ balance: totalIncome - totalExpenses, income: totalIncome, expenses: totalExpenses });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const parsed = entrySchema.safeParse(await request.json());
    if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Data transaksi tidak valid");
    const data = parsed.data;
    if (!isValidDate(data.paidAt)) return badRequest("Tanggal transaksi tidak valid.");
    if (data.paidAt > new Date().toISOString().slice(0, 10)) return badRequest("Tanggal transaksi tidak boleh di masa depan.");

    const result = await prisma.$transaction(async (tx) => {
      if (data.studentId) {
        const student = await tx.student.findUnique({ where: { id: data.studentId }, select: { id: true } });
        if (!student) return { error: "Siswa tidak ditemukan.", status: 404 };
      }

      if (data.direction === "EXPENSE") {
        const [payments, income, expenses] = await Promise.all([
          tx.payment.aggregate({ _sum: { amount: true } }),
          tx.financeEntry.aggregate({ where: { direction: "INCOME", voidedAt: null }, _sum: { amount: true } }),
          tx.financeEntry.aggregate({ where: { direction: "EXPENSE", voidedAt: null }, _sum: { amount: true } }),
        ]);
        const balance = (payments._sum.amount ?? 0) + (income._sum.amount ?? 0) - (expenses._sum.amount ?? 0);
        if (data.amount > balance) return { error: `Saldo tidak mencukupi. Saldo tersedia ${new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(balance)}.`, status: 409 };
      }

      const prefix = data.direction === "INCOME" ? "IN" : "OUT";
      const receiptNo = `${prefix}-${data.paidAt.replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
      const entry = await tx.financeEntry.create({
        data: { receiptNo, direction: data.direction, label: data.label, amount: data.amount, paidAt: new Date(`${data.paidAt}T12:00:00.000Z`), method: data.method, studentId: data.studentId || null, note: data.note || null },
        include: { student: { select: { id: true, nis: true, name: true, className: true, level: true } } },
      });
      return { entry };
    });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ entry: result.entry }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "Nomor transaksi bentrok. Silakan ulangi pencatatan." }, { status: 409 });
    }
    return apiError(error);
  }
}
