"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

export default function LoginPage() {
  const router = useRouter(); const params = useSearchParams();
  const [setup, setSetup] = useState(false); const [ready, setReady] = useState(false); const [name, setName] = useState(""); const [username, setUsername] = useState(""); const [password, setPassword] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { fetch("/api/auth/status").then((response) => response.json()).then((result) => { setSetup(result.setupRequired); setReady(true); }).catch(() => { setError("Tidak dapat memeriksa status sistem. Periksa konfigurasi dan database."); setReady(true); }); }, []);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch(setup ? "/api/auth/setup" : "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(setup ? { name, username, password } : { username, password }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error ?? "Autentikasi gagal.");
      const next = params.get("next"); router.replace(next?.startsWith("/") && !next.startsWith("//") ? next : "/"); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Autentikasi gagal."); }
    finally { setBusy(false); }
  }
  return <main className="auth-page"><form className="auth-card" onSubmit={submit}><div className="auth-mark">SA</div><div className="eyebrow">SISTEM KEUANGAN SEKOLAH</div><h1>{setup ? "Buat administrator" : "Selamat datang"}</h1><p>{setup ? "Buat akun administrator pertama untuk mulai mengelola akses." : "Masuk menggunakan akun sekolah Anda."}</p>{params.get("configuration") && <div className="notice error">Atur AUTH_SECRET dengan nilai rahasia acak minimal 32 karakter sebelum menggunakan aplikasi.</div>}{error && <div className="notice error" role="alert">{error}</div>}{!ready ? <p>Memeriksa status...</p> : <>{setup && <label>Nama lengkap<input required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></label>}<label>Nama pengguna<input required minLength={3} autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} /></label><label>Kata sandi<input required minLength={setup ? 12 : 1} maxLength={128} type="password" autoComplete={setup ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} />{setup && <small>Minimal 12 karakter.</small>}</label><button className="button primary" type="submit" disabled={busy}>{busy ? "Memproses..." : setup ? "Buat akun dan masuk" : "Masuk"}</button></>}</form></main>;
}
