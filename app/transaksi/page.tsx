"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Download, Plus, Search, X, Ban } from "lucide-react";
import "./transactions.css";

type Student = { id: string; nis: string; name: string; className: string; level: "SD" | "SMP" };
type Payment = {
  id: string; receiptNo: string; category: "SPP" | "OTHER" | "EXPENSE"; label: string; amount: number; paidAt: string;
  periodMonth: number | null; periodYear: number | null; method: string; note: string | null; direction: "INCOME" | "EXPENSE";
  student: Student | null; source: "PAYMENT" | "FINANCE_ENTRY"; voidedAt: string | null;
};
type TransactionData = { payments: Payment[]; summary: { count: number; total: number; income: number; expense: number; net: number; balance: number; spp: number; other: number } };
const idr = (amount: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount);
const monthName = (month: number) => new Intl.DateTimeFormat("id-ID", { month: "long" }).format(new Date(2024, month - 1, 1));
const today = new Date().toISOString().slice(0, 10);

export default function TransaksiPage() {
  const [data, setData] = useState<TransactionData | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [method, setMethod] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [direction, setDirection] = useState<"INCOME" | "EXPENSE">("INCOME");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [paidAt, setPaidAt] = useState(today);
  const [entryMethod, setEntryMethod] = useState("TUNAI");
  const [studentId, setStudentId] = useState("");
  const [note, setNote] = useState("");
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadTransactions(signal?: AbortSignal) {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (category) params.set("category", category);
    if (method) params.set("method", method);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const response = await fetch(`/api/transactions?${params}`, { signal });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Gagal memuat transaksi.");
    setData(result);
  }

  useEffect(() => {
    const controller = new AbortController(); setLoading(true);
    loadTransactions(controller.signal).catch((cause) => { if (cause.name !== "AbortError") setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, category, method, from, to]);

  useEffect(() => {
    fetch("/api/students?status=ACTIVE").then((response) => response.json()).then((result) => {
      const items = Array.isArray(result) ? result : result.students ?? [];
      setStudents(items.map((item: Student) => ({ id: item.id, nis: item.nis, name: item.name, className: item.className, level: item.level })));
    }).catch(() => setStudents([]));
  }, []);

  const csv = useMemo(() => {
    const rows = [["Tanggal", "No. Transaksi", "Arah", "Kategori", "Keterangan", "NIS", "Nama siswa", "Kelas", "Periode", "Metode", "Nominal", "Catatan"], ...(data?.payments ?? []).map((p) => [new Date(p.paidAt).toLocaleDateString("id-ID"), p.receiptNo, p.direction === "INCOME" ? "Pemasukan" : "Pengeluaran", p.category, p.label, p.student?.nis ?? "", p.student?.name ?? "", p.student ? `${p.student.level} ${p.student.className}` : "", p.periodMonth && p.periodYear ? `${monthName(p.periodMonth)} ${p.periodYear}` : "", p.method, p.amount, p.note ?? ""] )];
    return rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\r\n");
  }, [data]);

  function downloadCsv() {
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `transaksi-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click(); URL.revokeObjectURL(url);
  }

  async function submitEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSuccess("");
    const numericAmount = Number(amount);
    if (direction === "EXPENSE" && numericAmount > (data?.summary.balance ?? 0)) {
      setError(`Saldo tidak mencukupi. Saldo tersedia ${idr(data?.summary.balance ?? 0)}.`); return;
    }
    const verb = direction === "INCOME" ? "pemasukan" : "pengeluaran";
    if (!window.confirm(`Konfirmasi pencatatan ${verb} sebesar ${idr(numericAmount)}?${direction === "EXPENSE" ? ` Saldo sesudah transaksi: ${idr((data?.summary.balance ?? 0) - numericAmount)}.` : ""}`)) return;
    setBusy(true);
    try {
      const response = await fetch("/api/finance-entries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ direction, label, amount, paidAt, method: entryMethod, studentId: studentId || null, note }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Transaksi gagal disimpan.");
      setSuccess(`${direction === "INCOME" ? "Pemasukan" : "Pengeluaran"} dicatat. Nomor transaksi: ${result.entry.receiptNo}`);
      setLabel(""); setAmount(""); setStudentId(""); setNote(""); setShowForm(false);
      await loadTransactions();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Transaksi gagal disimpan."); }
    finally { setBusy(false); }
  }

  async function cancelEntry(payment: Payment) {
    if (!window.confirm(`Batalkan transaksi ${payment.receiptNo} (${idr(payment.amount)})? Transaksi akan ditandai batal dan tetap tersimpan dalam audit riwayat.`)) return;
    setError(""); setSuccess("");
    try {
      const response = await fetch(`/api/finance-entries/${payment.id}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Transaksi tidak dapat dibatalkan.");
      setSuccess(`Transaksi ${payment.receiptNo} berhasil dibatalkan.`);
      await loadTransactions();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Transaksi tidak dapat dibatalkan."); }
  }

  return <main className="main-content">
    <header className="topbar"><div><div className="eyebrow">RIWAYAT KEUANGAN SEKOLAH</div><h1>Transaksi</h1><p>Catat pemasukan dan pengeluaran, termasuk transaksi non-SPP.</p></div><div className="transaction-actions"><button className="button primary" onClick={() => setShowForm(true)}><Plus size={16}/> Catat Transaksi</button><button className="button transaction-download" onClick={downloadCsv} disabled={!data || !data.payments.length}><Download size={16}/> Unduh CSV</button></div></header>
    {error && <div className="notice error" role="alert">{error}</div>}{success && <div className="notice success" role="status">{success}</div>}
    <section className="transaction-summary"><article className="stat-card"><div className="stat-icon blue">#</div><div><span>Jumlah Transaksi</span><strong>{data?.summary.count.toLocaleString("id-ID") ?? "—"}</strong><small>Untuk filter yang dipilih</small></div></article><article className="stat-card"><div className="stat-icon green">+</div><div><span>Total Pemasukan</span><strong>{data ? idr(data.summary.income) : "—"}</strong><small>Untuk filter yang dipilih</small></div></article><article className="stat-card"><div className="stat-icon orange">−</div><div><span>Total Pengeluaran</span><strong>{data ? idr(data.summary.expense) : "—"}</strong><small>Untuk filter yang dipilih</small></div></article><article className="stat-card"><div className="stat-icon purple">↔</div><div><span>Saldo Tersedia</span><strong>{data ? idr(data.summary.balance) : "—"}</strong><small>Seluruh pemasukan dikurangi pengeluaran</small></div></article></section>
    <section className="panel table-panel transaction-panel"><div className="panel-heading transaction-heading"><div><h2>Daftar Transaksi</h2><p>Cari dan filter berdasarkan kategori, metode, atau tanggal.</p></div><div className="transaction-filters"><label className="search-box"><Search size={16}/><input aria-label="Cari transaksi" placeholder="Cari siswa, NIS, kuitansi..." value={query} onChange={(event) => setQuery(event.target.value)}/></label><select aria-label="Filter kategori" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">Semua kategori</option><option value="SPP">SPP</option><option value="OTHER">Pemasukan non-SPP</option><option value="EXPENSE">Pengeluaran</option></select><select aria-label="Filter metode" value={method} onChange={(event) => setMethod(event.target.value)}><option value="">Semua metode</option><option value="TUNAI">Tunai</option><option value="TRANSFER">Transfer</option><option value="QRIS">QRIS</option></select><label className="date-filter">Dari<input aria-label="Tanggal awal" type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)}/></label><label className="date-filter">Sampai<input aria-label="Tanggal akhir" type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)}/></label></div></div>
      <div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>No. Transaksi</th><th>Siswa / Pihak</th><th>Kategori / Periode</th><th>Metode</th><th>Arah</th><th>Nominal</th><th>Aksi</th></tr></thead><tbody>{data?.payments.map((payment) => <tr key={`${payment.source}-${payment.id}`}><td>{new Date(payment.paidAt).toLocaleDateString("id-ID")}</td><td><strong>{payment.receiptNo}</strong></td><td>{payment.student?.name ?? "Sekolah / Umum"}<small className="table-subtext">{payment.student ? `${payment.student.nis} · ${payment.student.level} ${payment.student.className}` : payment.note || "—"}</small></td><td><strong>{payment.category === "SPP" ? "SPP" : payment.category === "EXPENSE" ? "Pengeluaran" : payment.label}</strong><small className="table-subtext">{payment.periodMonth && payment.periodYear ? `${monthName(payment.periodMonth)} ${payment.periodYear}` : payment.category === "SPP" ? "—" : payment.note || "Non-SPP"}</small></td><td>{payment.method}</td><td><span className={`direction-badge ${payment.direction.toLowerCase()}`}>{payment.direction === "INCOME" ? "Pemasukan" : "Pengeluaran"}</span></td><td className={payment.direction === "EXPENSE" ? "expense-cell" : "amount-cell"}>{payment.direction === "EXPENSE" ? "− " : "+ "}{idr(payment.amount)}</td><td>{payment.source === "FINANCE_ENTRY" ? <button className="cancel-entry" title="Batalkan transaksi" aria-label={`Batalkan ${payment.receiptNo}`} onClick={() => cancelEntry(payment)}><Ban size={15}/> Batalkan</button> : "—"}</td></tr>)}{loading && <tr><td colSpan={8} className="empty-row">Memuat transaksi...</td></tr>}{!loading && data?.payments.length === 0 && <tr><td colSpan={8} className="empty-row">Tidak ada transaksi untuk filter ini.</td></tr>}</tbody></table></div>
    </section><footer className="page-footer"><span>© {new Date().getFullYear()} SD & SMP Plus Sali Al-Aitaam</span><span>Saldo memperhitungkan seluruh catatan aktif.</span></footer>
    {showForm && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowForm(false); }}><section className="panel transaction-modal" role="dialog" aria-modal="true" aria-labelledby="transaction-modal-title"><div className="panel-heading"><div><h2 id="transaction-modal-title">Catat Transaksi Non-SPP</h2><p>Saldo tersedia: <strong>{idr(data?.summary.balance ?? 0)}</strong></p></div><button className="modal-close" aria-label="Tutup" onClick={() => setShowForm(false)}><X size={18}/></button></div><form className="entry-form" onSubmit={submitEntry}><label>Arah transaksi<select value={direction} onChange={(event) => setDirection(event.target.value as "INCOME" | "EXPENSE")}><option value="INCOME">Pemasukan non-SPP</option><option value="EXPENSE">Pengeluaran</option></select></label><label>Keterangan<input required minLength={2} maxLength={100} value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Contoh: Dana kegiatan atau pembelian alat tulis"/></label><div className="entry-form-row"><label>Nominal (Rp)<input required type="number" min="1" max={direction === "EXPENSE" ? data?.summary.balance : undefined} step="1" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0"/></label><label>Tanggal<input required type="date" max={today} value={paidAt} onChange={(event) => setPaidAt(event.target.value)}/></label></div>{direction === "EXPENSE" && <p className="balance-hint">Saldo setelah transaksi: {idr((data?.summary.balance ?? 0) - Number(amount || 0))}</p>}<div className="entry-form-row"><label>Metode<select value={entryMethod} onChange={(event) => setEntryMethod(event.target.value)}><option value="TUNAI">Tunai</option><option value="TRANSFER">Transfer</option><option value="QRIS">QRIS</option></select></label><label>Siswa terkait (opsional)<select value={studentId} onChange={(event) => setStudentId(event.target.value)}><option value="">Tidak terkait siswa</option>{students.map((student) => <option key={student.id} value={student.id}>{student.nis} · {student.name}</option>)}</select></label></div><label>Catatan (opsional)<textarea rows={2} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Catatan tambahan"/></label><div className="entry-actions"><button type="button" className="button transaction-cancel" onClick={() => setShowForm(false)}>Batal</button><button type="submit" className="button primary" disabled={busy || (direction === "EXPENSE" && Number(amount) > (data?.summary.balance ?? 0))}>{busy ? "Menyimpan..." : "Simpan Transaksi"}</button></div></form></section></div>}
  </main>;
}
