import type { ReactNode } from "react";
import { configStatus } from "@/lib/config";
import { getRows } from "@/lib/sheets";
import type { Row, Tab } from "@/lib/schema";

export type SP = Promise<Record<string, string | string[] | undefined>>;

export async function Flash({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ok = typeof sp.ok === "string" ? sp.ok : "", error = typeof sp.error === "string" ? sp.error : "";
  if (!ok && !error) return null;
  return <div className={`flash ${error ? "error" : "ok"}`} role="status">{error || ok}</div>;
}

export function Badge({ value }: { value: string }) {
  return value ? <span className={`badge ${value.toLowerCase()}`}>{value}</span> : <span className="muted">-</span>;
}

/** Load tabs, or return a setup message instead of throwing when the sheet is not connected. */
export async function load<T extends Tab[]>(...tabs: T): Promise<{ data: Row[][]; error: string }> {
  if (!configStatus().sheet) return { data: tabs.map(() => []), error: "The Google Sheet is not connected yet. Set GOOGLE_SHEET_ID and GOOGLE_SERVICE_ACCOUNT_JSON in Vercel, and share the sheet with the service account as Editor." };
  try { return { data: await Promise.all(tabs.map((t) => getRows(t))), error: "" }; }
  catch (e) { return { data: tabs.map(() => []), error: `Could not read the Google Sheet: ${(e as Error).message}` }; }
}

export function Page({ title, sub, error, children }: { title: string; sub?: string; error?: string; children: ReactNode }) {
  return (
    <>
      <h1>{title}</h1>
      <p className="sub">{sub}</p>
      {error ? <div className="notice">{error}</div> : null}
      {children}
    </>
  );
}

export const fmtDate = (s: string) => (s ? s.slice(0, 10) : "");
export const money = (s: string) => { const n = Number(s); return s && !Number.isNaN(n) ? `$${n.toLocaleString("en-US")}` : ""; };
