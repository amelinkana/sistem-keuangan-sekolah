import type { Metadata } from "next";
import { Sidebar } from "@/components/sidebar";
import "./globals.css";
import "./auth.css";

export const metadata: Metadata = {
  title: "Sistem Keuangan | Sali Al-Aitaam",
  description: "Sistem informasi keuangan SD dan SMP Plus Sali Al-Aitaam",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id"><body><Sidebar />{children}</body></html>;
}
