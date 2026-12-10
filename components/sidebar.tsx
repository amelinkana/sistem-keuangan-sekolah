"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenCheck, ChartNoAxesCombined, CircleDollarSign, FileText, LayoutDashboard, Settings, Users, Wallet } from "lucide-react";

const items = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/siswa", label: "Data Siswa", icon: Users },
  { href: "/pembayaran", label: "Pembayaran SPP", icon: CircleDollarSign },
  { href: "/transaksi", label: "Transaksi", icon: Wallet },
  { href: "/tunggakan", label: "Monitoring Tunggakan", icon: BookOpenCheck },
  { href: "/laporan", label: "Laporan", icon: ChartNoAxesCombined },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  return <aside className="sidebar">
    <Link href="/" className="brand"><div className="brand-mark">SA</div><div><strong>Sali Al-Aitaam</strong><small>KEUANGAN SEKOLAH</small></div></Link>
    <div className="nav-caption">MENU UTAMA</div>
    <nav>{items.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={`nav-link ${pathname === href ? "active" : ""}`}><Icon size={18} strokeWidth={1.8} /><span>{label}</span>{href === "/siswa" && <span className="nav-dot" />}</Link>)}</nav>
    <div className="sidebar-bottom"><div className="sidebar-note"><div className="note-icon"><FileText size={17} /></div><div><strong>Butuh bantuan?</strong><p>Hubungi administrator sekolah.</p></div></div><div className="user-card"><div className="avatar">AD</div><div><strong>Administrator</strong><small>Pengelola sistem</small></div><span className="online-dot" /></div></div>
  </aside>;
}
