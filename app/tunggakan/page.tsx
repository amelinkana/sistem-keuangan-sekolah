"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, MessageCircle, Search, Send, History } from "lucide-react";
import "./arrears.css";

type ArrearsStudent = {
  id: string; nis: string; name: string; level: "SD" | "SMP"; className: string;
  guardianName: string | null; guardianPhone: string | null; monthlyFee: number; due: number; paid: number; arrears: number; monthsOwing: number;
};
type Notification = { id: string; studentId: string | null; studentName: string; guardianPhone: string; message: string; channel: string; sentAt: string };
type ArrearsData = { asOf: string; summary: { owingCount: number; arrearsTotal: number }; students: ArrearsStudent[] };
const idr = (amount: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount);

function whatsappUrl(phone: string, message: string) {
  let normalized = phone.replace(/[^\d+]/g, "");
  if (normalized.startsWith("+")) normalized = normalized.slice(1);
  if (normalized.startsWith("0")) normalized = `62${normalized.slice(1)}`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export default function TunggakanPage() {
  const [data, setData] = useState<ArrearsData | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("");
  const [className, setClassName] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (level) params.set("level", level);
    setLoading(true);
    fetch(`/api/arrears?${params}`, { signal: controller.signal })
      .then(async (response) => { const result = await response.json(); if (!response.ok) throw new Error(result.error ?? "Gagal memuat data tunggakan."); setData(result); setError(""); })
      .catch((cause) => { if (cause.name !== "AbortError") setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, level]);

  useEffect(() => {
    fetch("/api/arrears/notifications").then(async (response) => { const result = await response.json(); if (response.ok) setNotifications(result.notifications ?? []); }).catch(() => undefined);
  }, []);

  const classes = useMemo(() => Array.from(new Set(data?.students.map((student) => student.className) ?? [])).sort((a, b) => a.localeCompare(b, "id-ID")), [data]);
  const visibleStudents = (data?.students ?? []).filter((student) => !className || student.className === className);
  const csv = useMemo(() => {
    const rows = [["NIS", "Nama siswa", "Jenjang", "Kelas", "Wali", "Telepon wali", "Tagihan", "Dibayar", "Tunggakan", "Bulan tertunggak"], ...visibleStudents.map((student) => [student.nis, student.name, student.level, student.className, student.guardianName ?? "", student.guardianPhone ?? "", student.due, student.paid, student.arrears, student.monthsOwing])];
    return rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\r\n");
  }, [visibleStudents]);

  function downloadCsv() {
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `monitoring-tunggakan-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click(); URL.revokeObjectURL(url);
  }

  async function markSent(student: ArrearsStudent) {
    setBusyId(student.id); setError(""); setNotice("");
    try {
      const response = await fetch("/api/arrears/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ studentId: student.id, channel: "WHATSAPP" }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Riwayat notifikasi gagal disimpan.");
      setNotifications((current) => [result.notification, ...current].slice(0, 100));
      setNotice(`Notifikasi untuk ${student.name} dicatat. Pesan WhatsApp terbuka pada tab baru; tandai terkirim hanya setelah pesan benar-benar dikirim.`);
      window.open(whatsappUrl(result.notification.guardianPhone, result.notification.message), "_blank", "noopener,noreferrer");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Notifikasi gagal disiapkan."); }
    finally { setBusyId(""); }
  }

  const historyByStudent = new Map<string, Notification>();
  for (const item of notifications) if (item.studentId && !historyByStudent.has(item.studentId)) historyByStudent.set(item.studentId, item);

  return <main className="main-content">
    <header className="topbar"><div><div className="eyebrow">PEMANTAUAN KEWAJIBAN SPP</div><h1>Monitoring Tunggakan</h1><p>Periksa tunggakan dan siapkan pengingat WhatsApp untuk wali siswa.</p></div><button className="button student-secondary" onClick={downloadCsv} disabled={!visibleStudents.length}><Download size={16}/> Unduh CSV</button></header>
    {error && <div className="notice error" role="alert">{error}</div>}{notice && <div className="notice success" role="status">{notice}</div>}
    <section className="arrears-summary"><article className="stat-card"><div className="stat-icon orange">Rp</div><div><span>Total Tunggakan</span><strong>{data ? idr(visibleStudents.reduce((sum, student) => sum + student.arrears, 0)) : "—"}</strong><small>Untuk filter yang dipilih</small></div></article><article className="stat-card"><div className="stat-icon blue">!</div><div><span>Siswa Menunggak</span><strong>{data ? visibleStudents.length.toLocaleString("id-ID") : "—"}</strong><small>Perhitungan hingga bulan berjalan</small></div></article><article className="stat-card"><div className="stat-icon green"><Send size={18}/></div><div><span>Pengingat Dicatat</span><strong>{notifications.length.toLocaleString("id-ID")}</strong><small>100 catatan terbaru</small></div></article></section>
    <section className="panel table-panel arrears-panel"><div className="panel-heading arrears-heading"><div><h2>Daftar Tunggakan</h2><p>{data ? `Diperbarui ${new Date(data.asOf).toLocaleString("id-ID")}` : "Memuat ringkasan..."}</p></div><div className="arrears-filters"><label className="search-box"><Search size={16}/><input aria-label="Cari siswa" placeholder="Cari nama, NIS, kelas..." value={query} onChange={(event) => setQuery(event.target.value)}/></label><select aria-label="Filter jenjang" value={level} onChange={(event) => { setLevel(event.target.value); setClassName(""); }}><option value="">Semua jenjang</option><option value="SD">SD</option><option value="SMP">SMP</option></select><select aria-label="Filter kelas" value={className} onChange={(event) => setClassName(event.target.value)}><option value="">Semua kelas</option>{classes.map((item) => <option key={item} value={item}>{item}</option>)}</select></div></div>
      <div className="table-wrap"><table><thead><tr><th>Siswa</th><th>Kelas</th><th>Wali / Kontak</th><th>Tagihan</th><th>Dibayar</th><th>Bulan*</th><th>Tunggakan</th><th>Pengingat</th></tr></thead><tbody>
        {visibleStudents.map((student) => { const sent = historyByStudent.get(student.id); const message = `Yth. ${student.guardianName || "Bapak/Ibu Wali"}, kami informasikan bahwa SPP ${student.name} saat ini memiliki tunggakan sebesar ${idr(student.arrears)}. Mohon dapat melakukan pengecekan dan menghubungi pihak sekolah jika pembayaran telah dilakukan. Terima kasih.`; return <tr key={student.id}><td><strong>{student.name}</strong><small className="table-subtext">{student.nis} · {student.level}</small></td><td>{student.className}</td><td>{student.guardianName || "—"}<small className="table-subtext">{student.guardianPhone || "Nomor belum tersedia"}</small></td><td>{idr(student.due)}</td><td>{idr(student.paid)}</td><td>{student.monthsOwing}</td><td><strong className="arrears-amount">{idr(student.arrears)}</strong></td><td className="reminder-actions">{student.guardianPhone ? <><a className="whatsapp-link" href={whatsappUrl(student.guardianPhone, message)} target="_blank" rel="noopener noreferrer" aria-label={`Buka WhatsApp untuk ${student.name}`}><MessageCircle size={15}/> WhatsApp</a><button className="mark-sent" disabled={busyId === student.id} onClick={() => markSent(student)}>{busyId === student.id ? "Mencatat..." : "Catat kirim"}</button>{sent && <small className="table-subtext">Terakhir: {new Date(sent.sentAt).toLocaleDateString("id-ID")}</small>}</> : <span className="table-subtext">Kontak tidak ada</span>}</td></tr>; })}
        {loading && <tr><td colSpan={8} className="empty-row">Memuat data tunggakan...</td></tr>}{!loading && visibleStudents.length === 0 && <tr><td colSpan={8} className="empty-row">Tidak ada siswa dengan tunggakan untuk filter ini.</td></tr>}
      </tbody></table></div><div className="arrears-footnote">*Perkiraan jumlah bulan berdasarkan sisa tunggakan dibagi tarif SPP bulanan. Perhitungan tagihan dimulai dari bulan masuk sampai bulan berjalan. Catatan pengiriman dibuat saat tombol “Catat kirim” digunakan; pengiriman WhatsApp tetap dilakukan manual.</div></section>
    <section className="panel notification-history"><div className="panel-heading"><div><h2><History size={17}/> Riwayat pengingat</h2><p>Catatan 100 tindakan terbaru.</p></div></div><div className="table-wrap"><table><thead><tr><th>Waktu</th><th>Nama siswa</th><th>Nomor wali</th><th>Saluran</th><th>Pesan</th></tr></thead><tbody>{notifications.map((item) => <tr key={item.id}><td>{new Date(item.sentAt).toLocaleString("id-ID")}</td><td>{item.studentName}</td><td>{item.guardianPhone}</td><td>{item.channel}</td><td className="notification-message">{item.message}</td></tr>)}{notifications.length === 0 && <tr><td colSpan={5} className="empty-row">Belum ada catatan pengingat.</td></tr>}</tbody></table></div></section>
    <footer className="page-footer"><span>© {new Date().getFullYear()} SD & SMP Plus Sali Al-Aitaam</span><span>Monitoring Tunggakan</span></footer>
  </main>;
}
