# Sistem Informasi Keuangan SD dan SMP Plus Sali Al-Aitaam

Aplikasi web administrasi keuangan sekolah menggunakan Next.js App Router, TypeScript, Prisma, dan SQLite.

## Menjalankan lokal

1. Pasang Node.js 20.9 atau lebih baru.
2. Salin `.env.example` menjadi `.env` dan ganti `AUTH_SECRET` dengan nilai acak minimal 32 karakter.
3. Jalankan `npm install`.
4. Jalankan `npm run db:push` untuk membuat/memperbarui skema SQLite.
5. Jalankan `npm run dev`, buka http://localhost:3000, lalu buat akun administrator pertama.

Database lokal dibuat di `prisma/dev.db` dan tidak masuk Git.

## Autentikasi dan peran

Aplikasi memiliki tiga peran: ADMIN dapat mengelola akun dan seluruh data, TREASURER dapat melihat serta mengubah data tetapi tidak menghapus, dan VIEWER hanya dapat membaca. Akun administrator pertama dibuat melalui layar masuk saat belum ada akun. Administrator dapat menambahkan dan menghapus akun pada menu Pengaturan Pengguna.

Kata sandi di-hash dengan scrypt. Sesi ditandatangani HMAC, disimpan pada cookie HttpOnly/SameSite Strict, dan berakhir setelah 8 jam. Pastikan `AUTH_SECRET` rahasia dan berbeda untuk setiap lingkungan. Untuk produksi wajib gunakan HTTPS dan database backup.
