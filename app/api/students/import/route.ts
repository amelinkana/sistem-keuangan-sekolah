import { NextResponse } from "next/server";
import { apiError, badRequest } from "@/lib/api";
import { prisma } from "@/lib/prisma";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const headers = ["nis", "nisn", "name", "gender", "level", "className", "entryDate", "guardianName", "guardianPhone", "address", "monthlyFee", "status", "endDate"] as const;

function validDate(value: unknown, optional = false) {
  if ((value === "" || value === null || value === undefined) && optional) return true;
  if (typeof value !== "string" || !datePattern.test(value)) return false;
  const date = new Date(`${value}T12:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateRow(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "Data baris tidak valid.";
  const row = value as Record<string, unknown>;
  const nis = typeof row.nis === "string" ? row.nis.trim() : "";
  const name = typeof row.name === "string" ? row.name.trim() : "";
  const className = typeof row.className === "string" ? row.className.trim() : "";
  if (!nis) return "NIS wajib diisi.";
  if (!name) return "Nama wajib diisi.";
  if (!className) return "Kelas wajib diisi.";
  if (row.level !== "SD" && row.level !== "SMP") return "Jenjang harus SD atau SMP.";
  if (!validDate(row.entryDate)) return "Tanggal masuk harus berformat YYYY-MM-DD dan valid.";
  if (row.endDate && !validDate(row.endDate, true)) return "Tanggal akhir tidak valid.";
  const fee = Number(row.monthlyFee);
  if (!Number.isSafeInteger(fee) || fee < 0) return "Tarif SPP harus bilangan bulat nol atau lebih.";
  const statuses = ["ACTIVE", "GRADUATED", "TRANSFERRED", "LEFT"];
  if (row.status && !statuses.includes(String(row.status))) return "Status tidak valid.";
  for (const field of ["nis", "nisn", "name", "gender", "className", "guardianName", "guardianPhone", "address"]) {
    if (row[field] != null && typeof row[field] !== "string") return `Kolom ${field} harus berupa teks.`;
  }
  return null;
}

function studentData(row: Record<string, unknown>) {
  return {
    nis: String(row.nis).trim(),
    nisn: typeof row.nisn === "string" && row.nisn.trim() ? row.nisn.trim() : null,
    name: String(row.name).trim(),
    gender: typeof row.gender === "string" && row.gender.trim() ? row.gender.trim() : null,
    level: row.level as "SD" | "SMP",
    className: String(row.className).trim(),
    entryDate: new Date(`${row.entryDate}T12:00:00.000Z`),
    guardianName: typeof row.guardianName === "string" && row.guardianName.trim() ? row.guardianName.trim() : null,
    guardianPhone: typeof row.guardianPhone === "string" && row.guardianPhone.trim() ? row.guardianPhone.trim() : null,
    address: typeof row.address === "string" && row.address.trim() ? row.address.trim() : null,
    monthlyFee: Number(row.monthlyFee),
    status: (row.status || "ACTIVE") as "ACTIVE" | "GRADUATED" | "TRANSFERRED" | "LEFT",
    endDate: typeof row.endDate === "string" && row.endDate ? new Date(`${row.endDate}T12:00:00.000Z`) : null,
  };
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!body || !Array.isArray(body.rows)) return badRequest("Data impor harus berisi daftar rows.");
    if (body.rows.length === 0) return badRequest("File tidak berisi baris siswa.");
    if (body.rows.length > 5000) return badRequest("Maksimal 5.000 baris per impor.");
    if (body.headers && (!Array.isArray(body.headers) || headers.some((header) => !body.headers.includes(header)))) {
      return badRequest(`Header CSV wajib mencakup: ${headers.join(", ")}.`);
    }

    const issues: Array<{ row: number; message: string }> = [];
    const candidates: Array<{ row: number; value: Record<string, unknown> }> = [];
    const seenNis = new Set<string>();
    const seenNisn = new Set<string>();
    for (let index = 0; index < body.rows.length; index += 1) {
      const value = body.rows[index];
      const error = validateRow(value);
      if (error) { issues.push({ row: index + 2, message: error }); continue; }
      const row = value as Record<string, unknown>;
      const nis = String(row.nis).trim();
      const nisn = typeof row.nisn === "string" ? row.nisn.trim() : "";
      if (seenNis.has(nis)) { issues.push({ row: index + 2, message: `NIS ${nis} duplikat di dalam file.` }); continue; }
      if (nisn && seenNisn.has(nisn)) { issues.push({ row: index + 2, message: `NISN ${nisn} duplikat di dalam file.` }); continue; }
      seenNis.add(nis); if (nisn) seenNisn.add(nisn);
      candidates.push({ row: index + 2, value: row });
    }

    const [existingNis, existingNisn] = await Promise.all([
      prisma.student.findMany({ where: { nis: { in: candidates.map((item) => String(item.value.nis).trim()) } }, select: { nis: true } }),
      prisma.student.findMany({ where: { nisn: { in: candidates.map((item) => String(item.value.nisn ?? "").trim()).filter(Boolean) } }, select: { nisn: true } }),
    ]);
    const knownNis = new Set(existingNis.map((student) => student.nis));
    const knownNisn = new Set(existingNisn.map((student) => student.nisn).filter((value): value is string => value !== null));
    const accepted = candidates.filter(({ row, value }) => {
      const nis = String(value.nis).trim();
      const nisn = typeof value.nisn === "string" ? value.nisn.trim() : "";
      if (knownNis.has(nis)) { issues.push({ row, message: `NIS ${nis} sudah terdaftar.` }); return false; }
      if (nisn && knownNisn.has(nisn)) { issues.push({ row, message: `NISN ${nisn} sudah terdaftar.` }); return false; }
      knownNis.add(nis); if (nisn) knownNisn.add(nisn);
      return true;
    });

    if (body.commit !== true) return NextResponse.json({ preview: true, total: body.rows.length, valid: accepted.length, errors: issues, students: accepted.slice(0, 20).map(({ row, value }) => ({ row, nis: value.nis, name: value.name, level: value.level, className: value.className })) });
    if (accepted.length === 0) return NextResponse.json({ imported: 0, failed: issues.length, errors: issues });

    const created = await prisma.$transaction(async (tx) => {
      const result = [];
      for (const item of accepted) result.push(await tx.student.create({ data: studentData(item.value), select: { id: true } }));
      return result;
    });
    return NextResponse.json({ imported: created.length, failed: issues.length, errors: issues });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return NextResponse.json({ error: "NIS/NISN duplikat terdeteksi. Tidak ada data impor yang disimpan; muat ulang pratinjau." }, { status: 409 });
    return apiError(error);
  }
}
