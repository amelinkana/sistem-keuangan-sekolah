"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Search } from "lucide-react";

type ArrearsStudent = {
  id: string; nis: string; name: string; level: "SD" | "SMP"; className: string;
  guardianName: string | null; guardianPhone: string | null; monthlyFee: number; due: number; paid: number; arrears: number; monthsOwing: number;
};
type ArrearsData = { asOf: string; summary: { owingCount: number; arrearsTotal: number }; students: ArrearsStudent[] };
const idr = (amount: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount);

export default function TunggakanPage() {
  const [data, setData] = useState<ArrearsData | null>(null);
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (level) params.set("level", level);
    setLoading(true);
    fetch(`/api/arrears?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Gagal memuat data tunggakan.");
        setData(result); setError("");
      })
      .catch((cause) => { if (cause.name !== "AbortError") setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, level]);

  const csv = useMemo(() => {
    if (!data) return "";
    const rows = [["NIS", "Nama siswa", "Jenjang", "Kelas", "Wali", "Telepon wali", "Tagihan", "Dibayar", "Tunggakan", "Bulan tertunggak"], ...data.students.map((s) => [s.nis, s.name, s.level, s.className, s.guardianName ?? "", s.guardianPhone ?? "", s.due, s.paid, s.arrears, s.monthsOwing])];
    return rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\r\n");
  }, [data]);

  function downloadCsv() {
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `monitoring-tunggakan-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click(); URL.revokeObjectURL(url);
  }

  return <main className="main-content">
    <header className="topbar"><div><div className="eyebrow">PEMANTAUAN KEWAJIBAN SPP</div><h1>Monitoring Tunggakan</h1><p>Ringkasan kewajiban SPP siswa aktif hingga bulan berjalan.</p></div><button className="button primary arrears-export" onClick={downloadCsv} disabled={!data || data.students.length === 0}><Download size={16}/> Unduh CSV</button></header>
    {error && <div className="notice error" role="alert">{error}</div>}
    <section className="arrears-summary">
      <article className="stat-card"><div className="stat-icon orange">Rp</div><div><span>Total Tunggakan</span><strong>{data ? idr(data.summary.arrearsTotal) : "—"}</strong><small>Akumulasi seluruh siswa tertunggak</small></div></article>
      <article className="stat-card"><div className="stat-icon blue">!</div><div><span>Siswa Menunggak</span><strong>{data ? data.summary.owingCount.toLocaleString("id-ID") : "—"}</strong><small>Siswa aktif dengan sisa tagihan</small></div></article>
    </section>
    <section className="panel table-panel arrears-panel">
      <div className="panel-heading arrears-heading"><div><h2>Daftar Tunggakan</h2><p>{data ? `Diperbarui ${new Date(data.asOf).toLocaleString("id-ID")}` : "Memuat ringkasan..."}</p></div>
        <div className="arrears-filters"><label className="search-box"><Search size={16}/><input aria-label="Cari siswa" placeholder="Cari nama, NIS, kelas..." value={query} onChange={(event) => setQuery(event.target.value)}/></label><select aria-label="Filter jenjang" value={level} onChange={(event) => setLevel(event.target.value)}><option value="">Semua jenjang</option><option value="SD">SD</option><option value="SMP">SMP</option></select></div>
      </div>
      <div className="table-wrap"><table><thead><tr><th>Siswa</th><th>Kelas</th><th>Wali / Kontak</th><th>Tagihan</th><th>Dibayar</th><th>Bulan*</th><th>Tunggakan</th></tr></thead><tbody>
        {data?.students.map((student) => <tr key={student.id}><td><strong>{student.name}</strong><small className="table-subtext">{student.nis} · {student.level}</small></td><td>{student.className}</td><td>{student.guardianName || "—"}<small className="table-subtext">{student.guardianPhone || ""}</small></td><td>{idr(student.due)}</td><td>{idr(student.paid)}</td><td>{student.monthsOwing}</td><td className="amount-cell">{idr(student.arrears)}</td></tr>)}
        {loading && <tr><td colSpan={7} className="empty-row">Memuat data tunggakan...</td></tr>}
        {!loading && data?.students.length === 0 && <tr><td colSpan={7} className="empty-row">Tidak ada siswa dengan tunggakan untuk filter ini.</td></tr>}
      </tbody></table></div>
      <div className="arrears-footnote">*Perkiraan jumlah bulan berdasarkan sisa tunggakan dibagi tarif SPP bulanan. Perhitungan tagihan dimulai dari bulan masuk sampai bulan berjalan.</div>
    </section>
    <footer className="page-footer"><span>© {new Date().getFullYear()} SD & SMP Plus Sali Al-Aitaam</span><span>Monitoring Tunggakan</span></footer>
  </main>;
}
