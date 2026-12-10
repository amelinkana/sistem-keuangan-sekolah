"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Search } from "lucide-react";

type Payment = {
  id: string; receiptNo: string; category: "SPP" | "OTHER"; label: string; amount: number; paidAt: string;
  periodMonth: number | null; periodYear: number | null; method: string; note: string | null;
  student: { id: string; nis: string; name: string; className: string; level: "SD" | "SMP" };
};
type TransactionData = { payments: Payment[]; summary: { count: number; total: number; spp: number; other: number } };
const idr = (amount: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount);
const monthName = (month: number) => new Intl.DateTimeFormat("id-ID", { month: "long" }).format(new Date(2024, month - 1, 1));

export default function TransaksiPage() {
  const [data, setData] = useState<TransactionData | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [method, setMethod] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (category) params.set("category", category);
    if (method) params.set("method", method);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    setLoading(true);
    fetch(`/api/transactions?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Gagal memuat transaksi.");
        setData(result); setError("");
      })
      .catch((cause) => { if (cause.name !== "AbortError") setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, category, method, from, to]);

  const csv = useMemo(() => {
    const rows = [["Tanggal", "No. Kuitansi", "Kategori", "Keterangan", "NIS", "Nama siswa", "Kelas", "Periode", "Metode", "Nominal", "Catatan"], ...(data?.payments ?? []).map((p) => [new Date(p.paidAt).toLocaleDateString("id-ID"), p.receiptNo, p.category, p.label, p.student.nis, p.student.name, `${p.student.level} ${p.student.className}`, p.periodMonth && p.periodYear ? `${monthName(p.periodMonth)} ${p.periodYear}` : "", p.method, p.amount, p.note ?? ""] )];
    return rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\r\n");
  }, [data]);

  function downloadCsv() {
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `transaksi-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click(); URL.revokeObjectURL(url);
  }

  return <main className="main-content">
    <header className="topbar"><div><div className="eyebrow">RIWAYAT KEUANGAN SEKOLAH</div><h1>Transaksi</h1><p>Telusuri seluruh pemasukan pembayaran siswa.</p></div><button className="button primary transaction-export" onClick={downloadCsv} disabled={!data || !data.payments.length}><Download size={16}/> Unduh CSV</button></header>
    {error && <div className="notice error" role="alert">{error}</div>}
    <section className="transaction-summary">
      <article className="stat-card"><div className="stat-icon blue">#</div><div><span>Jumlah Transaksi</span><strong>{data?.summary.count.toLocaleString("id-ID") ?? "—"}</strong><small>Maksimal 500 hasil terbaru</small></div></article>
      <article className="stat-card"><div className="stat-icon green">Rp</div><div><span>Total Pemasukan</span><strong>{data ? idr(data.summary.total) : "—"}</strong><small>Untuk filter yang dipilih</small></div></article>
      <article className="stat-card"><div className="stat-icon purple">S</div><div><span>Pemasukan SPP</span><strong>{data ? idr(data.summary.spp) : "—"}</strong><small>Pembayaran SPP</small></div></article>
      <article className="stat-card"><div className="stat-icon orange">L</div><div><span>Pemasukan Lainnya</span><strong>{data ? idr(data.summary.other) : "—"}</strong><small>Pembayaran non-SPP</small></div></article>
    </section>
    <section className="panel table-panel transaction-panel">
      <div className="panel-heading transaction-heading"><div><h2>Daftar Transaksi</h2><p>Cari dan filter transaksi berdasarkan kategori, metode, atau tanggal.</p></div>
        <div className="transaction-filters"><label className="search-box"><Search size={16}/><input aria-label="Cari transaksi" placeholder="Cari siswa, NIS, kuitansi..." value={query} onChange={(event) => setQuery(event.target.value)}/></label>
          <select aria-label="Filter kategori" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">Semua kategori</option><option value="SPP">SPP</option><option value="OTHER">Lainnya</option></select>
          <select aria-label="Filter metode" value={method} onChange={(event) => setMethod(event.target.value)}><option value="">Semua metode</option><option value="TUNAI">Tunai</option><option value="TRANSFER">Transfer</option><option value="QRIS">QRIS</option></select>
          <label className="date-filter">Dari<input aria-label="Tanggal awal" type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)}/></label>
          <label className="date-filter">Sampai<input aria-label="Tanggal akhir" type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)}/></label>
        </div>
      </div>
      <div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>No. Kuitansi</th><th>Siswa</th><th>Kategori / Periode</th><th>Metode</th><th>Nominal</th></tr></thead><tbody>
        {data?.payments.map((payment) => <tr key={payment.id}><td>{new Date(payment.paidAt).toLocaleDateString("id-ID")}</td><td><strong>{payment.receiptNo}</strong></td><td>{payment.student.name}<small className="table-subtext">{payment.student.nis} · {payment.student.level} {payment.student.className}</small></td><td><strong>{payment.category === "SPP" ? "SPP" : payment.label}</strong><small className="table-subtext">{payment.periodMonth && payment.periodYear ? `${monthName(payment.periodMonth)} ${payment.periodYear}` : payment.note || "—"}</small></td><td>{payment.method}</td><td className="amount-cell">{idr(payment.amount)}</td></tr>)}
        {loading && <tr><td colSpan={6} className="empty-row">Memuat transaksi...</td></tr>}
        {!loading && data?.payments.length === 0 && <tr><td colSpan={6} className="empty-row">Tidak ada transaksi untuk filter ini.</td></tr>}
      </tbody></table></div>
    </section>
    <footer className="page-footer"><span>© {new Date().getFullYear()} SD & SMP Plus Sali Al-Aitaam</span><span>Transaksi</span></footer>
  </main>;
}
