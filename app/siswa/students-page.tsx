"use client";

import { ChangeEvent, useEffect, useRef, useState } from "react";
import { Download, FileUp, FileSpreadsheet, LoaderCircle, Search, Users } from "lucide-react";
import "./students.css";

type Student = { id: string; nis: string; nisn: string | null; name: string; gender: string | null; level: "SD" | "SMP"; className: string; entryDate: string; guardianName: string | null; guardianPhone: string | null; address: string | null; monthlyFee: number; status: string; endDate: string | null };
type ImportRow = Record<string, string>;
const csvHeaders = ["nis", "nisn", "name", "gender", "level", "className", "entryDate", "guardianName", "guardianPhone", "address", "monthlyFee", "status", "endDate"];
const idr = (amount: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount);

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { cell += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(cell); cell = ""; }
    else if (char === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += char;
  }
  if (quoted) throw new Error("CSV memiliki tanda kutip yang tidak berpasangan.");
  if (cell.length || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  return rows.filter((item) => item.some((value) => value.trim() !== ""));
}

function downloadBlob(content: string, name: string) {
  const url = URL.createObjectURL(new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = name; anchor.click(); URL.revokeObjectURL(url);
}

export default function StudentsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ rows: ImportRow[]; valid: number; errors: Array<{ row: number; message: string }>; total: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function loadStudents() {
    setLoading(true);
    try {
      const params = new URLSearchParams(); if (query.trim()) params.set("q", query.trim());
      const response = await fetch(`/api/students?${params}`); const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Gagal memuat siswa.");
      setStudents(result.students ?? []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Gagal memuat siswa."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void loadStudents(); }, [query]);

  function downloadTemplate() {
    downloadBlob(`${csvHeaders.join(",")}\r\n, , , ,SD,1,${new Date().toISOString().slice(0, 10)},,,,,0,ACTIVE,`, "template-impor-siswa.csv");
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = "";
    if (!file) return;
    setError(""); setNotice(""); setPreview(null); setBusy(true);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("Ukuran file maksimal 5 MB.");
      const matrix = parseCsv((await file.text()).replace(/^\uFEFF/, ""));
      if (matrix.length < 2) throw new Error("CSV harus memiliki header dan minimal satu baris siswa.");
      const headers = matrix[0].map((header) => header.trim());
      const missing = csvHeaders.filter((header) => !headers.includes(header));
      if (missing.length) throw new Error(`Kolom wajib tidak ditemukan: ${missing.join(", ")}. Unduh template untuk format yang benar.`);
      const rows = matrix.slice(1).map((cells) => Object.fromEntries(headers.map((header, index) => [header, cells[index]?.trim() ?? ""])));
      const response = await fetch("/api/students/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ headers, rows }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Pratinjau impor gagal.");
      setPreview({ rows: result.students ?? [], valid: result.valid, errors: result.errors, total: result.total });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "File gagal diproses."); }
    finally { setBusy(false); }
  }

  async function commitImport() {
    if (!preview || preview.valid === 0) return;
    if (!window.confirm(`Impor ${preview.valid} siswa baru? Data dengan NIS/NISN yang sudah terdaftar akan dilewati.`)) return;
    setBusy(true); setError("");
    try {
      const rows = (preview as typeof preview & { allRows?: ImportRow[] }).allRows;
      if (!rows) throw new Error("Silakan pilih ulang file untuk menjalankan impor.");
      const response = await fetch("/api/students/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ headers: csvHeaders, rows, commit: true }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Impor gagal.");
      setNotice(`Impor selesai: ${result.imported} berhasil, ${result.failed} gagal.`);
      setPreview(null); await loadStudents();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impor gagal."); }
    finally { setBusy(false); }
  }

  async function previewCsv(file: File) {
    const matrix = parseCsv((await file.text()).replace(/^\uFEFF/, ""));
    const headers = matrix[0].map((header) => header.trim());
    return { headers, rows: matrix.slice(1).map((cells) => Object.fromEntries(headers.map((header, index) => [header, cells[index]?.trim() ?? ""]))) };
  }

  async function selectImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = ""; if (!file) return;
    setError(""); setNotice(""); setPreview(null); setBusy(true);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("Ukuran file maksimal 5 MB.");
      const { headers, rows } = await previewCsv(file);
      if (!rows.length) throw new Error("CSV harus memiliki minimal satu baris siswa.");
      const missing = csvHeaders.filter((header) => !headers.includes(header));
      if (missing.length) throw new Error(`Kolom wajib tidak ditemukan: ${missing.join(", ")}. Unduh template untuk format yang benar.`);
      const response = await fetch("/api/students/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ headers, rows }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error ?? "Pratinjau impor gagal.");
      setPreview({ rows: result.students ?? [], valid: result.valid, errors: result.errors, total: result.total, allRows: rows } as typeof preview);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "File gagal diproses."); }
    finally { setBusy(false); }
  }

  return <main className="main-content"><header className="topbar"><div><div className="eyebrow">DATA AKADEMIK SEKOLAH</div><h1>Data Siswa</h1><p>Kelola dan pindahkan data siswa melalui format CSV.</p></div><div className="student-actions"><button className="button student-secondary" onClick={downloadTemplate}><FileSpreadsheet size={16}/> Template CSV</button><button className="button student-secondary" onClick={() => fileRef.current?.click()} disabled={busy}><FileUp size={16}/> {busy ? "Memproses..." : "Impor CSV"}</button><a className="button primary" href="/api/students/export"><Download size={16}/> Ekspor CSV</a><input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={selectImportFile}/></div></header>
    {error && <div className="notice error" role="alert">{error}</div>}{notice && <div className="notice success" role="status">{notice}</div>}
    <section className="panel students-panel"><div className="panel-heading"><div><h2>Daftar Siswa</h2><p>{students.length.toLocaleString("id-ID")} siswa ditampilkan. Impor hanya menambahkan data baru.</p></div><label className="search-box"><Search size={16}/><input aria-label="Cari siswa" placeholder="Cari nama, NIS, atau kelas" value={query} onChange={(event) => setQuery(event.target.value)}/></label></div><div className="table-wrap"><table><thead><tr><th>NIS / NISN</th><th>Nama</th><th>Jenjang / Kelas</th><th>Tanggal masuk</th><th>SPP bulanan</th><th>Status</th></tr></thead><tbody>{students.map((student) => <tr key={student.id}><td><strong>{student.nis}</strong><small className="table-subtext">{student.nisn || "—"}</small></td><td>{student.name}<small className="table-subtext">{student.guardianName || ""}</small></td><td>{student.level} · {student.className}</td><td>{new Date(student.entryDate).toLocaleDateString("id-ID")}</td><td>{idr(student.monthlyFee)}</td><td>{student.status}</td></tr>)}{loading && <tr><td colSpan={6} className="empty-row"><LoaderCircle size={16} className="spin"/> Memuat siswa...</td></tr>}{!loading && !students.length && <tr><td colSpan={6} className="empty-row"><Users size={18}/> Belum ada data siswa.</td></tr>}</tbody></table></div></section>
    {preview && <div className="modal-backdrop" role="presentation"><section className="panel import-modal" role="dialog" aria-modal="true" aria-labelledby="import-title"><div className="panel-heading"><div><h2 id="import-title">Pratinjau impor siswa</h2><p>{preview.valid} dari {preview.total} baris siap ditambahkan.</p></div><button className="modal-close" onClick={() => setPreview(null)} aria-label="Tutup">×</button></div><div className="import-preview"><div className="import-counts"><strong>{preview.valid} valid</strong><strong className={preview.errors.length ? "import-error-count" : ""}>{preview.errors.length} dilewati</strong></div><div className="table-wrap"><table><thead><tr><th>Baris</th><th>NIS</th><th>Nama</th><th>Jenjang / Kelas</th></tr></thead><tbody>{preview.rows.map((row) => <tr key={row.row}><td>{row.row}</td><td>{row.nis}</td><td>{row.name}</td><td>{row.level} · {row.className}</td></tr>)}{preview.errors.slice(0, 30).map((issue) => <tr className="import-error-row" key={`${issue.row}-${issue.message}`}><td>{issue.row}</td><td colSpan={3}>{issue.message}</td></tr>)}</tbody></table></div>{preview.errors.length > 30 && <p>Menampilkan 30 dari {preview.errors.length} kesalahan.</p>}</div><div className="entry-actions"><button className="button transaction-cancel" onClick={() => setPreview(null)}>Batal</button><button className="button primary" onClick={commitImport} disabled={busy || preview.valid === 0}>{busy ? "Mengimpor..." : `Impor ${preview.valid} siswa`}</button></div></section></div>}
    <footer className="page-footer"><span>© {new Date().getFullYear()} SD & SMP Plus Sali Al-Aitaam</span><span>Impor dibatasi 5.000 baris per file.</span></footer></main>;
}
