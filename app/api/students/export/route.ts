import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";

const csvCell = (value: string | number | null) => `"${String(value ?? "").replaceAll('"', '""')}"`;

export async function GET() {
  try {
    const students = await prisma.student.findMany({ orderBy: [{ level: "asc" }, { className: "asc" }, { name: "asc" }] });
    const headers = ["nis", "nisn", "name", "gender", "level", "className", "entryDate", "guardianName", "guardianPhone", "address", "monthlyFee", "status", "endDate"];
    const rows = students.map((student) => [student.nis, student.nisn, student.name, student.gender, student.level, student.className, student.entryDate.toISOString().slice(0, 10), student.guardianName, student.guardianPhone, student.address, student.monthlyFee, student.status, student.endDate?.toISOString().slice(0, 10) ?? null]);
    const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    return new NextResponse(`\uFEFF${csv}`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="siswa-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" } });
  } catch (error) {
    return apiError(error);
  }
}
