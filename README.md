# Sistem Informasi Keuangan SD dan SMP Plus Sali Al-Aitaam

Aplikasi web awal untuk administrasi keuangan sekolah, dibangun dengan Next.js App Router, TypeScript, Prisma, dan SQLite. Antarmuka dashboard serta modul master siswa sudah tersedia; fitur transaksi, surat tunggakan, autentikasi dan laporan lanjutan belum termasuk dalam rilis fondasi ini.

## Menjalankan lokal

1. Pasang Node.js 20.9 atau lebih baru.
2. Salin `.env.example` menjadi `.env`.
3. Jalankan `npm install`.
4. Jalankan `npm run db:push` untuk membuat database SQLite dari skema.
5. Jalankan `npm run dev`, lalu buka http://localhost:3000.

Database lokal dibuat di `prisma/dev.db` dan tidak masuk Git.

## Fitur pada fondasi ini

- Dashboard dengan jumlah siswa, pemasukan, ringkasan SPP/non-SPP dan daftar tunggakan terbesar.
- Data siswa: tambah, ubah, cari, filter, dan hapus dengan proteksi relasi transaksi.
- Skema database SQLite untuk siswa dan transaksi pembayaran.
- Perhitungan ringkasan tunggakan berbasis tanggal masuk hingga bulan berjalan; siswa nonaktif berhenti dihitung, dan bulan mendatang tidak dimasukkan.
- Tata letak responsif untuk layar desktop dan ponsel.

## Catatan penting

Ini adalah fondasi MVP, bukan sistem siap produksi. Autentikasi dan pembatasan hak akses, pencatatan pembayaran, ekspor/impor, PDF, audit log, backup terkelola, dan validasi operasional perlu diselesaikan sebelum dipakai dengan data pribadi/keuangan nyata. Nilai tunggakan dashboard saat ini adalah perhitungan ringkas dari `monthlyFee` dan agregat pembayaran SPP, belum menggantikan ledger kewajiban bulanan dan aturan jatuh tempo sekolah. Uji serta audit keamanan diperlukan sebelum deployment publik.
