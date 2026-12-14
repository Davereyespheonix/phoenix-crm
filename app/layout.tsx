import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = { title: "Phoenix CRM", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="shell">
          <nav>
            <div className="brand">Phoenix <span>CRM</span></div>
            <Link href="/">Dashboard</Link>
            <Link href="/companies">Companies</Link>
            <Link href="/deals">Deals</Link>
            <Link href="/discover">Discover</Link>
            <Link href="/outreach">Outreach</Link>
            <Link href="/screening">Screening</Link>
          </nav>
          <main>{children}</main>
        </div>
      </body>
    </html>
  );
}
