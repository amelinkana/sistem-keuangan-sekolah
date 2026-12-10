import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const result = await prisma.$transaction(async (tx) => {
      const entry = await tx.financeEntry.findUnique({ where: { id } });
      if (!entry) return { error: "Transaksi tidak ditemukan.", status: 404 };
      if (entry.voidedAt) return { error: "Transaksi sudah dibatalkan.", status: 409 };

      if (entry.direction === "INCOME") {
        const [payments, income, expenses] = await Promise.all([
          tx.payment.aggregate({ _sum: { amount: true } }),
          tx.financeEntry.aggregate({ where: { direction: "INCOME", voidedAt: null }, _sum: { amount: true } }),
          tx.financeEntry.aggregate({ where: { direction: "EXPENSE", voidedAt: null }, _sum: { amount: true } }),
        ]);
        const balanceAfterCancel = (payments._sum.amount ?? 0) + (income._sum.amount ?? 0) - entry.amount - (expenses._sum.amount ?? 0);
        if (balanceAfterCancel < 0) return { error: "Pemasukan ini tidak dapat dibatalkan karena saldo sudah digunakan untuk pengeluaran. Catat transaksi penyesuaian terlebih dahulu.", status: 409 };
      }

      const canceled = await tx.financeEntry.update({ where: { id }, data: { voidedAt: new Date() } });
      return { entry: canceled };
    });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ entry: result.entry });
  } catch (error) {
    return apiError(error);
  }
}
