import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";

function monthCount(start: Date, end: Date) {
  return Math.max(0, (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1);
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q")?.trim().toLocaleLowerCase("id-ID") ?? "";
    const level = searchParams.get("level");
    const now = new Date();
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const students = await prisma.student.findMany({
      where: {
        status: "ACTIVE",
        ...(level === "SD" || level === "SMP" ? { level } : {}),
      },
      orderBy: [{ level: "asc" }, { className: "asc" }, { name: "asc" }],
      include: {
        payments: { where: { category: "SPP" }, select: { amount: true, periodMonth: true, periodYear: true } },
      },
    });
    const balances = students.map((student) => {
      const end = student.endDate && student.endDate < monthEnd ? student.endDate : monthEnd;
      const months = end < student.entryDate ? 0 : monthCount(student.entryDate, end);
      const due = months * student.monthlyFee;
      const paid = student.payments.reduce((sum, payment) => sum + payment.amount, 0);
      const arrears = Math.max(0, due - paid);
      return {
        id: student.id, nis: student.nis, name: student.name, level: student.level, className: student.className,
        guardianName: student.guardianName, guardianPhone: student.guardianPhone, monthlyFee: student.monthlyFee,
        due, paid, arrears, monthsOwing: student.monthlyFee > 0 ? Math.ceil(arrears / student.monthlyFee) : 0,
      };
    }).filter((student) => student.arrears > 0 && (!query || `${student.name} ${student.nis} ${student.className} ${student.guardianName ?? ""}`.toLocaleLowerCase("id-ID").includes(query)));
    balances.sort((a, b) => b.arrears - a.arrears || a.name.localeCompare(b.name, "id-ID"));
    return NextResponse.json({
      asOf: now.toISOString(),
      summary: { owingCount: balances.length, arrearsTotal: balances.reduce((sum, student) => sum + student.arrears, 0) },
      students: balances,
    });
  } catch (error) {
    return apiError(error);
  }
}
