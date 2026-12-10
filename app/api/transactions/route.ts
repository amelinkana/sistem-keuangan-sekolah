import { NextResponse } from "next/server";
import { apiError, badRequest } from "@/lib/api";
import { prisma } from "@/lib/prisma";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim();
    const category = searchParams.get("category");
    const method = searchParams.get("method");
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    if (from && !datePattern.test(from)) return badRequest("Tanggal awal tidak valid.");
    if (to && !datePattern.test(to)) return badRequest("Tanggal akhir tidak valid.");
    if (from && to && from > to) return badRequest("Tanggal awal tidak boleh melewati tanggal akhir.");

    const paidAt = { ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}), ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}) };
    const [payments, entries] = await Promise.all([
      prisma.payment.findMany({
        where: {
          ...(category === "SPP" || category === "OTHER" ? { category } : {}),
          ...(category === "EXPENSE" ? { id: "__no_payment_matches__" } : {}),
          ...(method && ["TUNAI", "TRANSFER", "QRIS"].includes(method) ? { method } : {}),
          ...(from || to ? { paidAt } : {}),
          ...(q ? { OR: [{ receiptNo: { contains: q } }, { label: { contains: q } }, { student: { name: { contains: q } } }, { student: { nis: { contains: q } } }] } : {}),
        },
        orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }], take: 500,
        include: { student: { select: { id: true, nis: true, name: true, className: true, level: true } } },
      }),
      prisma.financeEntry.findMany({
        where: {
          ...(category === "SPP" ? { id: "__no_finance_entries_match__" } : {}),
          ...(category === "OTHER" ? { direction: "INCOME" } : {}),
          ...(category === "EXPENSE" ? { direction: "EXPENSE" } : {}),
          ...(method && ["TUNAI", "TRANSFER", "QRIS"].includes(method) ? { method } : {}),
          ...(from || to ? { paidAt } : {}),
          ...(q ? { OR: [{ receiptNo: { contains: q } }, { label: { contains: q } }, { note: { contains: q } }, { student: { name: { contains: q } } }, { student: { nis: { contains: q } } }] } : {}),
        },
        orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }], take: 500,
        include: { student: { select: { id: true, nis: true, name: true, className: true, level: true } } },
      }),
    ]);
    const rows = [
      ...payments.map((payment) => ({ ...payment, direction: "INCOME" as const, student: payment.student, source: "PAYMENT" as const })),
      ...entries.map((entry) => ({ ...entry, category: entry.direction === "INCOME" ? "OTHER" as const : "EXPENSE" as const, periodMonth: null, periodYear: null, direction: entry.direction, student: entry.student, source: "FINANCE_ENTRY" as const })),
    ].sort((a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime()).slice(0, 500);
    const income = rows.filter((row) => row.direction === "INCOME").reduce((sum, row) => sum + row.amount, 0);
    const expense = rows.filter((row) => row.direction === "EXPENSE").reduce((sum, row) => sum + row.amount, 0);
    return NextResponse.json({ payments: rows, summary: { count: rows.length, total: income, income, expense, net: income - expense, spp: rows.filter((row) => row.category === "SPP").reduce((sum, row) => sum + row.amount, 0), other: rows.filter((row) => row.category === "OTHER").reduce((sum, row) => sum + row.amount, 0) } });
  } catch (error) {
    return apiError(error);
  }
}
