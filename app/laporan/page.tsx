"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, Printer } from "lucide-react";
import "./reports.css";

type Student = { id: string; nis: string; name: string; className: string; level: "SD" | "SMP" };
type Payment = {
  id: string; receiptNo: string; category: "SPP" | "OTHER"; label: string; amount: number; paidAt: string;
  periodMonth: number | null; periodYear: number | null; method: string; note: string | null;
  student: Student;
};
type ReportData = { payments: Payment[]; students: Student[]; summary: { count: number; total: number; spp: number; other: number } };
const idr = (amount: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount);
const monthName = (month: number) => new Intl.DateTimeFormat("id-ID", { month: "long" }).format(new Date(2024, month - 1, 1));

export default function LaporanPage() {
  const [data, setData] = useState<ReportData | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [studentId, setStudentId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (studentId) params.set("studentId", studentId);
    setLoading(true);
    fetch(`/api/reports?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Gagal memuat laporan.");
        setData(result); setError("");
      })
      .catch((cause) => { if (cause.name !== "AbortError") setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [from, to, studentId]);

  const csv = useMemo(() => {
    const rows = [["Tanggal", "Nomor kuitansi", "NIS", "Nama siswa", "Jenjang", "Kelas", "Kategori", "Keterangan", "Periode SPP", "Metode", "Nominal", "Catatan"], ...(data?.payments ?? []).map((p) => [new Date(p.paidAt).toLocaleDateString("id-ID"), p.receiptNo, p.student.nis, p.student.name, p.student.level, p.student.className, p.category, p.label, p.periodMonth && p.periodYear ? `${monthName(p.periodMonth)} ${p.periodYear}` : "", p.method, p.amount, p.note ?? ""] )];
    return rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\r\n");
  }, [data]);

  function downloadExcel() {
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `laporan-keuangan-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click(); URL.revokeObjectURL(url);
  }

  const selectedStudent = data?.students.find((student) => student.id === studentId);
  const periodLabel = from || to ? `${from ? new Date(`${from}T00:00:00`).toLocaleDateString("id-ID") : "Awal"} – ${to ? new Date(`${to}T00:00:00`).toLocaleDateString("id-ID") : "Sekarang"}` : "Semua periode";

  return <main className="main-content report-page">
    <header className="topbar report-topbar"><div><div className="eyebrow">LAPORAN KEUANGAN SEKOLAH</div><h1>Laporan</h1><p>Ringkasan pemasukan dan rincian transaksi sesuai filter.</p></div><div className="report-actions"><button className="button report-excel" onClick={downloadExcel} disabled={!data || !data.payments.length}><FileSpreadsheet size={16}/> Unduh Excel (CSV)</button><button className="button primary" onClick={() => window.print()} disabled={!data || !data.payments.length}><Printer size={16}/> Cetak / PDF</button></div></header>
    {error && <div className="notice error" role="alert">{error}</div>}
    <section className="panel report-filters"><div className="report-filter"><label htmlFor="report-from">Tanggal awal</label><input id="report-from" type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)}/></div><div className="report-filter"><label htmlFor="report-to">Tanggal akhir</label><input id="report-to" type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)}/></div><div className="report-filter report-student-filter"><label htmlFor="report-student">Siswa</label><select id="report-student" value={studentId} onChange={(event) => setStudentId(event.target.value)}><option value="">Semua siswa</option>{data?.students.map((student) => <option key={student.id} value={student.id}>{student.nis} · {student.name} — {student.level} {student.className}</option>)}</select></div><button className="button report-reset" onClick={() => { setFrom(""); setTo(""); setStudentId(""); }}>Reset filter</button></section>
    <section className="report-summary"><article className="stat-card"><div className="stat-icon blue">#</div><div><span>Jumlah Transaksi</span><strong>{data?.summary.count.toLocaleString("id-ID") ?? "—"}</strong><small>{selectedStudent ? selectedStudent.name : "Semua siswa"}</small></div></article><article className="stat-card"><div className="stat-icon green">Rp</div><div><span>Total Pemasukan</span><strong>{data ? idr(data.summary.total) : "—"}</strong><small>{periodLabel}</small></div></article><article className="stat-card"><div className="stat-icon purple">S</div><div><span>Pemasukan SPP</span><strong>{data ? idr(data.summary.spp) : "—"}</strong><small>Pembayaran SPP</small></div></article><article className="stat-card"><div className="stat-icon orange">L</div><div><span>Pemasukan Lainnya</span><strong>{data ? idr(data.summary.other) : "—"}</strong><small>Pembayaran non-SPP</small></div></article></section>
    <section className="panel report-table"><div className="panel-heading"><div><h2>Rincian Transaksi</h2><p>{loading ? "Memuat laporan..." : `${data?.payments.length.toLocaleString("id-ID") ?? 0} transaksi · ${periodLabel}`}</p></div></div><div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>No. Kuitansi</th><th>Siswa</th><th>Kategori / Periode</th><th>Metode</th><th>Nominal</th></tr></thead><tbody>
      {data?.payments.map((payment) => <tr key={payment.id}><td>{new Date(payment.paidAt).toLocaleDateString("id-ID")}</td><td><strong>{payment.receiptNo}</strong></td><td>{payment.student.name}<small className="table-subtext">{payment.student.nis} · {payment.student.level} {payment.student.className}</small></td><td><strong>{payment.category === "SPP" ? "SPP" : payment.label}</strong><small className="table-subtext">{payment.periodMonth && payment.periodYear ? `${monthName(payment.periodMonth)} ${payment.periodYear}` : payment.note || "—"}</small></td><td>{payment.method}</td><td className="amount-cell">{idr(payment.amount)}</td></tr>)}
      {!loading && data?.payments.length === 0 && <tr><td colSpan={6} className="empty-row">Tidak ada transaksi untuk filter yang dipilih.</td></tr>}
    </tbody></table></div></section>
    <footer className="page-footer"><span>© {new Date().getFullYear()} SD & SMP Plus Sali Al-Aitaam</span><span>Laporan keuangan · {periodLabel}</span></footer>
  </main>;
}
