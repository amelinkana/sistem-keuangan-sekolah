import { NextResponse } from "next/server";
import { z } from "zod";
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

    const dateFilter = {
      ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
      ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
    };
    const payments = await prisma.payment.findMany({
      where: {
        ...(category === "SPP" || category === "OTHER" ? { category } : {}),
        ...(method && ["TUNAI", "TRANSFER", "QRIS"].includes(method) ? { method } : {}),
        ...(from || to ? { paidAt: dateFilter } : {}),
        ...(q ? { OR: [
          { receiptNo: { contains: q } },
          { label: { contains: q } },
          { student: { name: { contains: q } } },
          { student: { nis: { contains: q } } },
        ] } : {}),
      },
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
      take: 500,
      include: { student: { select: { id: true, nis: true, name: true, className: true, level: true } } },
    });
    return NextResponse.json({
      payments,
      summary: {
        count: payments.length,
        total: payments.reduce((sum, payment) => sum + payment.amount, 0),
        spp: payments.filter((payment) => payment.category === "SPP").reduce((sum, payment) => sum + payment.amount, 0),
        other: payments.filter((payment) => payment.category === "OTHER").reduce((sum, payment) => sum + payment.amount, 0),
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
