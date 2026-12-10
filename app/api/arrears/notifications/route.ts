import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, badRequest } from "@/lib/api";
import { prisma } from "@/lib/prisma";

const noticeSchema = z.object({ studentId: z.string().trim().min(1), channel: z.literal("WHATSAPP").default("WHATSAPP") });

function monthCount(start: Date, end: Date) {
  return Math.max(0, (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1);
}

export async function GET() {
  try {
    const notifications = await prisma.arrearsNotification.findMany({
      orderBy: { sentAt: "desc" }, take: 100,
      select: { id: true, studentId: true, studentName: true, guardianPhone: true, message: true, channel: true, sentAt: true },
    });
    return NextResponse.json({ notifications });
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request) {
  try {
    const parsed = noticeSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Data notifikasi tidak valid.");
    const student = await prisma.student.findUnique({
      where: { id: parsed.data.studentId },
      select: { id: true, name: true, guardianName: true, guardianPhone: true, entryDate: true, endDate: true, monthlyFee: true, status: true, payments: { where: { category: "SPP" }, select: { amount: true } } },
    });
    if (!student || student.status !== "ACTIVE") return NextResponse.json({ error: "Siswa aktif tidak ditemukan." }, { status: 404 });
    if (!student.guardianPhone?.trim()) return badRequest("Nomor telepon wali belum tersedia.");

    const now = new Date();
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const end = student.endDate && student.endDate < monthEnd ? student.endDate : monthEnd;
    const due = (end < student.entryDate ? 0 : monthCount(student.entryDate, end)) * student.monthlyFee;
    const paid = student.payments.reduce((sum, payment) => sum + payment.amount, 0);
    const arrears = Math.max(0, due - paid);
    if (arrears <= 0) return badRequest("Siswa ini tidak memiliki tunggakan SPP saat ini.");

    const format = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
    const recipient = student.guardianName?.trim() || "Bapak/Ibu Wali";
    const message = `Yth. ${recipient}, kami informasikan bahwa SPP ${student.name} saat ini memiliki tunggakan sebesar ${format.format(arrears)}. Mohon dapat melakukan pengecekan dan menghubungi pihak sekolah jika pembayaran telah dilakukan. Terima kasih.`;
    const notification = await prisma.arrearsNotification.create({
      data: { studentId: student.id, studentName: student.name, guardianPhone: student.guardianPhone.trim(), message, channel: parsed.data.channel },
      select: { id: true, studentId: true, studentName: true, guardianPhone: true, message: true, channel: true, sentAt: true },
    });
    return NextResponse.json({ notification }, { status: 201 });
  } catch (error) { return apiError(error); }
}
