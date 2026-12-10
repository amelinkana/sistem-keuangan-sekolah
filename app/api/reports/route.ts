import { NextResponse } from "next/server";
import { apiError, badRequest } from "@/lib/api";
import { prisma } from "@/lib/prisma";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
function parseDate(value: string | null, endOfDay = false) {
  if (!value) return null;
  if (!datePattern.test(value)) return undefined;
  const date = new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? undefined : date;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const fromValue = searchParams.get("from");
    const toValue = searchParams.get("to");
    const studentId = searchParams.get("studentId")?.trim();
    const from = parseDate(fromValue);
    const to = parseDate(toValue, true);
    if (from === undefined) return badRequest("Tanggal awal tidak valid.");
    if (to === undefined) return badRequest("Tanggal akhir tidak valid.");
    if (from && to && from > to) return badRequest("Tanggal awal tidak boleh melewati tanggal akhir.");

    const [payments, students] = await Promise.all([
      prisma.payment.findMany({
        where: {
          ...(from || to ? { paidAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
          ...(studentId ? { studentId } : {}),
        },
        orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
        include: { student: { select: { id: true, nis: true, name: true, className: true, level: true } } },
      }),
      prisma.student.findMany({
        orderBy: [{ level: "asc" }, { className: "asc" }, { name: "asc" }],
        select: { id: true, nis: true, name: true, className: true, level: true },
      }),
    ]);
    return NextResponse.json({
      payments,
      students,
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
