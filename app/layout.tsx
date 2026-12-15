import type { Metadata } from "next";
import Link from "next/link";
import { Montserrat } from "next/font/google";
import "./globals.css";

export const metadata: Metadata = { title: "Phoenix Refining CRM", icons: { icon: "/logo.svg" }, robots: { index: false, follow: false } };
// Stand-in for the site's licensed Axiforma typeface.
const brand = Montserrat({ subsets: ["latin", "latin-ext"], variable: "--font-brand", display: "swap" });

export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={brand.variable}>
      <body>
        <div className="shell">
          <nav>
            <Link href="/" className="brand" aria-label="Phoenix Refining CRM home">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.svg" alt="Phoenix Refining" width={104} height={124} />
            </Link>
            <div className="tag">CRM</div>
            <Link className="item" href="/">Dashboard</Link>
            <Link className="item" href="/companies">Companies</Link>
            <Link className="item" href="/deals">Deals</Link>
            <Link className="item" href="/discover">Discover</Link>
            <Link className="item" href="/outreach">Outreach</Link>
            <Link className="item" href="/screening">Screening</Link>
          </nav>
          <main>{children}</main>
        </div>
      </body>
    </html>
  );
}
