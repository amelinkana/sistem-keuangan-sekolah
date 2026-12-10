"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { CircleDollarSign, LoaderCircle, ReceiptText } from "lucide-react";

type Student = { id: string; nis: string; name: string; className: string; level: "SD" | "SMP"; monthlyFee: number };
type Payment = {
  id: string; receiptNo: string; amount: number; paidAt: string; periodMonth: number | null; periodYear: number | null; method: string;
  student: { id: string; nis: string; name: string; className: string; level: "SD" | "SMP" };
};
type PaymentData = { payments: Payment[]; students: Student[] };

const idr = (amount: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount);
const monthName = (month: number) => new Intl.DateTimeFormat("id-ID", { month: "long" }).format(new Date(2024, month - 1, 1));
const today = new Date().toISOString().slice(0, 10);

export default function PembayaranPage() {
  const [data, setData] = useState<PaymentData>({ payments: [], students: [] });
  const [studentId, setStudentId] = useState("");
  const [amount, setAmount] = useState("");
  const [paidAt, setPaidAt] = useState(today);
  const [periodMonth, setPeriodMonth] = useState(String(new Date().getMonth() + 1));
  const [periodYear, setPeriodYear] = useState(String(new Date().getFullYear()));
  const [method, setMethod] = useState("TUNAI");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = useCallback(async () => {
    const response = await fetch("/api/payments");
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Gagal memuat data pembayaran.");
    setData(result);
  }, []);

  useEffect(() => { loadData().catch((cause) => setError(cause.message)); }, [loadData]);

  const selectedStudent = data.students.find((student) => student.id === studentId);
  const paidForPeriod = data.payments
    .filter((payment) => payment.student.id === studentId && payment.periodMonth === Number(periodMonth) && payment.periodYear === Number(periodYear))
    .reduce((sum, payment) => sum + payment.amount, 0);
  const remaining = Math.max(0, (selectedStudent?.monthlyFee ?? 0) - paidForPeriod);

  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, amount, paidAt, periodMonth, periodYear, method, note }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Pembayaran gagal disimpan.");
      setSuccess(`Pembayaran tersimpan. Nomor kuitansi: ${result.payment.receiptNo}`);
      setAmount(""); setNote("");
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pembayaran gagal disimpan.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="main-content">
    <header className="topbar"><div><div className="eyebrow">ADMINISTRASI KEUANGAN</div><h1>Pembayaran SPP</h1><p>Catat pembayaran bulanan dan pantau sisa tagihan siswa.</p></div></header>
    {error && <div className="notice error" role="alert">{error}</div>}
    {success && <div className="notice success" role="status">{success}</div>}
    <section className="payment-layout">
      <article className="panel payment-form-panel">
        <div className="panel-heading"><div><h2>Catat Pembayaran</h2><p>Setiap pembayaran menghasilkan nomor kuitansi.</p></div><div className="round-icon"><CircleDollarSign size={20}/></div></div>
        <form className="payment-form" onSubmit={submitPayment}>
          <label>Siswa aktif<select required value={studentId} onChange={(event) => setStudentId(event.target.value)}><option value="">Pilih siswa</option>{data.students.map((student) => <option key={student.id} value={student.id}>{student.nis} · {student.name} — {student.level} {student.className}</option>)}</select></label>
          {selectedStudent && <div className="payment-balance"><span>Tagihan bulanan</span><strong>{idr(selectedStudent.monthlyFee)}</strong><span>Sisa periode terpilih</span><strong>{idr(remaining)}</strong></div>}
          <div className="payment-fields"><label>Bulan tagihan<select value={periodMonth} onChange={(event) => setPeriodMonth(event.target.value)}>{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{monthName(index + 1)}</option>)}</select></label><label>Tahun tagihan<input required type="number" min="2000" max="2100" value={periodYear} onChange={(event) => setPeriodYear(event.target.value)}/></label></div>
          <div className="payment-fields"><label>Nominal dibayar<input required type="number" min="1" step="1" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Contoh: 150000"/></label><label>Tanggal pembayaran<input required type="date" value={paidAt} onChange={(event) => setPaidAt(event.target.value)}/></label></div>
          <label>Metode pembayaran<select value={method} onChange={(event) => setMethod(event.target.value)}><option value="TUNAI">Tunai</option><option value="TRANSFER">Transfer</option><option value="QRIS">QRIS</option></select></label>
          <label>Catatan (opsional)<textarea rows={2} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Catatan pembayaran"/></label>
          <button className="button primary payment-submit" type="submit" disabled={busy || !studentId || remaining <= 0}>{busy ? <><LoaderCircle size={16} className="spin"/> Menyimpan...</> : <><ReceiptText size={16}/> Simpan Pembayaran</>}</button>
        </form>
      </article>
      <article className="panel payment-info"><div className="round-icon"><ReceiptText size={20}/></div><h2>Informasi pencatatan</h2><p>Pembayaran dicatat ke periode yang dipilih. Sistem akan menolak nominal yang melebihi sisa tagihan dan mencegah pencatatan pada periode mendatang.</p><div><strong>{data.payments.length}</strong><span> transaksi SPP terbaru ditampilkan</span></div></article>
    </section>
    <section className="panel table-panel payment-history"><div className="panel-heading"><div><h2>Riwayat Pembayaran SPP</h2><p>Menampilkan hingga 100 transaksi terbaru.</p></div></div>
      <div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>No. Kuitansi</th><th>Siswa</th><th>Periode</th><th>Metode</th><th>Nominal</th></tr></thead><tbody>
        {data.payments.map((payment) => <tr key={payment.id}><td>{new Date(payment.paidAt).toLocaleDateString("id-ID")}</td><td><strong>{payment.receiptNo}</strong></td><td>{payment.student.name}<small className="table-subtext">{payment.student.nis} · {payment.student.className}</small></td><td>{payment.periodMonth && payment.periodYear ? `${monthName(payment.periodMonth)} ${payment.periodYear}` : "—"}</td><td>{payment.method}</td><td className="amount-cell">{idr(payment.amount)}</td></tr>)}
        {!data.payments.length && <tr><td colSpan={6} className="empty-row">Belum ada transaksi pembayaran SPP.</td></tr>}
      </tbody></table></div>
    </section>
    <footer className="page-footer"><span>© {new Date().getFullYear()} SD & SMP Plus Sali Al-Aitaam</span><span>Modul pembayaran SPP</span></footer>
  </main>;
}
