import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/api";

function monthCount(start: Date, end: Date) {
  return Math.max(0, (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1);
}

export async function GET() {
  try {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const yearStart = new Date(now.getFullYear(), 0, 1);
    const [activeStudents, allStudents, monthPayments, yearPayments, allSppPayments, otherPayments, students] = await Promise.all([
      prisma.student.count({ where: { status: "ACTIVE" } }),
      prisma.student.count(),
      prisma.payment.aggregate({ where: { paidAt: { gte: monthStart }, category: "SPP" }, _sum: { amount: true } }),
      prisma.payment.aggregate({ where: { paidAt: { gte: yearStart } }, _sum: { amount: true } }),
      prisma.payment.aggregate({ where: { category: "SPP" }, _sum: { amount: true } }),
      prisma.payment.aggregate({ where: { category: "OTHER" }, _sum: { amount: true } }),
      prisma.student.findMany({ where: { status: "ACTIVE" }, include: { payments: { where: { category: "SPP" }, select: { amount: true } } } }),
    ]);
    const currentMonthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const balances = students.map((s) => {
      const end = s.endDate && s.endDate < currentMonthEnd ? s.endDate : currentMonthEnd;
      const months = end < s.entryDate ? 0 : monthCount(s.entryDate, end);
      const due = months * s.monthlyFee;
      const paid = s.payments.reduce((sum, p) => sum + p.amount, 0);
      return { id: s.id, name: s.name, level: s.level, className: s.className, due, paid, arrears: Math.max(0, due - paid) };
    });
    const owing = balances.filter((s) => s.arrears > 0).sort((a, b) => b.arrears - a.arrears).slice(0, 5);
    const monthly = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
      return { label: date.toLocaleDateString("id-ID", { month: "short" }), amount: 0, year: date.getFullYear(), month: date.getMonth() };
    });
    const payments = await prisma.payment.findMany({ where: { paidAt: { gte: new Date(now.getFullYear(), now.getMonth() - 5, 1) } }, select: { paidAt: true, amount: true } });
    for (const payment of payments) {
      const point = monthly.find((m) => m.year === payment.paidAt.getFullYear() && m.month === payment.paidAt.getMonth());
      if (point) point.amount += payment.amount;
    }
    return NextResponse.json({
      students: allStudents,
      activeStudents,
      incomeMonth: monthPayments._sum.amount ?? 0,
      incomeYear: yearPayments._sum.amount ?? 0,
      sppIncome: allSppPayments._sum.amount ?? 0,
      otherIncome: otherPayments._sum.amount ?? 0,
      owingCount: balances.filter((s) => s.arrears > 0).length,
      arrearsTotal: balances.reduce((sum, s) => sum + s.arrears, 0),
      monthly,
      owing,
    });
  } catch (error) { return apiError(error); }
}
