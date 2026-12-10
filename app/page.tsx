"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, CircleDollarSign, Download, GraduationCap, ReceiptText, Users, Wallet } from "lucide-react";

type DashboardData = { students: number; activeStudents: number; incomeMonth: number; incomeYear: number; sppIncome: number; otherIncome: number; owingCount: number; arrearsTotal: number; monthly: { label: string; amount: number }[]; owing: { id: string; name: string; level: string; className: string; arrears: number }[] };
const idr = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { fetch("/api/dashboard").then((r) => r.json()).then(setData).catch(() => setError("Gagal memuat ringkasan.")); }, []);
  const cards = data ? [
    { label: "Total Siswa", value: data.students.toLocaleString("id-ID"), detail: `${data.activeStudents} siswa aktif`, icon: Users, tone: "blue" },
    { label: "Pemasukan Bulan Ini", value: idr(data.incomeMonth), detail: "Semua jenis pembayaran", icon: Wallet, tone: "green" },
    { label: "Pemasukan Tahun Ini", value: idr(data.incomeYear), detail: "Akumulasi tahun berjalan", icon: CircleDollarSign, tone: "purple" },
    { label: "Total Tunggakan SPP", value: idr(data.arrearsTotal), detail: `${data.owingCount} siswa memiliki tunggakan`, icon: ReceiptText, tone: "orange" },
  ] : [];
  const max = Math.max(1, ...(data?.monthly.map((item) => item.amount) ?? [1]));
  return <main className="main-content"><header className="topbar"><div><div className="eyebrow">RINGKASAN SEKOLAH</div><h1>Dashboard</h1><p>Pantau kondisi keuangan sekolah hari ini.</p></div><div className="top-actions"><span className="today-pill">{new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span><button className="button button-light" onClick={() => window.print()}><Download size={16}/> Cetak ringkasan</button></div></header>
    {error && <div className="notice error">{error}</div>}
    <section className="stat-grid">{cards.map(({ label, value, detail, icon: Icon, tone }) => <article className="stat-card" key={label}><div className={`stat-icon ${tone}`}><Icon size={20}/></div><div className="stat-label">{label}</div><div className="stat-value">{data ? value : "…"}</div><div className="stat-detail"><span className="trend-icon"><ArrowUpRight size={14}/></span>{detail}</div></article>)}</section>
    <section className="dashboard-grid"><article className="panel chart-panel"><div className="panel-heading"><div><h2>Arus Pemasukan</h2><p>Enam bulan terakhir</p></div><span className="select-chip">Semua pembayaran</span></div><div className="chart-area"><div className="chart-y"><span>Rp {Math.round(max / 1000000)} jt</span><span>Rp {Math.round(max / 2 / 1000000)} jt</span><span>Rp 0</span></div><div className="bars">{(data?.monthly ?? Array.from({ length: 6 }, (_, i) => ({ label: ["Jul", "Agu", "Sep", "Okt", "Nov", "Des"][i], amount: 0 }))).map((item, index) => <div className="bar-column" key={`${item.label}-${index}`}><div className={`bar ${index === 5 ? "bar-current" : ""}`} style={{ height: `${Math.max(item.amount > 0 ? 8 : 2, (item.amount / max) * 100)}%` }} title={idr(item.amount)} /><span>{item.label}</span></div>)}</div></div><div className="chart-legend"><span><i className="legend-dot"/> Pemasukan</span><span className="chart-total">{data ? idr(data.incomeYear) : "Memuat…"} <small>tahun ini</small></span></div></article>
      <article className="panel split-panel"><div className="panel-heading"><div><h2>Ringkasan Pembayaran</h2><p>Akumulasi seluruh transaksi</p></div><div className="round-icon"><GraduationCap size={19}/></div></div><div className="split-item"><div className="split-symbol green"><ArrowDownLeft size={17}/></div><div className="split-copy"><strong>Pembayaran SPP</strong><small>Termasuk pembayaran sebagian</small></div><b>{data ? idr(data.sppIncome) : "…"}</b></div><div className="split-item"><div className="split-symbol purple"><ArrowDownLeft size={17}/></div><div className="split-copy"><strong>Pembayaran lainnya</strong><small>Biaya selain SPP</small></div><b>{data ? idr(data.otherIncome) : "…"}</b></div><div className="split-foot"><span>Data tersimpan di database sekolah</span><span className="secure-dot"/></div></article></section>
    <section className="panel table-panel"><div className="panel-heading"><div><h2>Siswa dengan Tunggakan Terbesar</h2><p>Tagihan SPP terhitung hingga bulan berjalan</p></div><Link href="/siswa" className="text-link">Lihat semua <ArrowUpRight size={15}/></Link></div><div className="table-wrap"><table><thead><tr><th>NAMA SISWA</th><th>JENJANG</th><th>KELAS</th><th>STATUS</th><th className="align-right">TOTAL TUNGGAKAN</th></tr></thead><tbody>{data?.owing.length ? data.owing.map((student) => <tr key={student.id}><td><div className="student-cell"><div className="mini-avatar">{student.name.slice(0, 1).toUpperCase()}</div><strong>{student.name}</strong></div></td><td>{student.level}</td><td>{student.className}</td><td><span className="status status-red">Menunggak</span></td><td className="align-right amount">{idr(student.arrears)}</td></tr>) : <tr><td colSpan={5} className="empty-cell">{data ? "Belum ada data tunggakan. Tambahkan siswa untuk mulai menggunakan sistem." : "Memuat data…"}</td></tr>}</tbody></table></div></section>
    <footer className="page-footer"><span>© {new Date().getFullYear()} SD & SMP Plus Sali Al-Aitaam</span><span>Versi awal · Sistem Keuangan Sekolah</span></footer>
  </main>;
}
