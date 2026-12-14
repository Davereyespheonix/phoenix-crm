import Link from "next/link";
import { runNow } from "./actions";
import { Badge, Flash, Page, fmtDate, load, money, type SP } from "@/components/ui";
import { Submit } from "@/components/submit";
import { configStatus } from "@/lib/config";
import { COMPANY_STAGES } from "@/lib/schema";

export const maxDuration = 300;

export default async function Dashboard({ searchParams }: { searchParams: SP }) {
  const { data: [companies, deals, outreach, runs], error } = await load("Companies", "Deals", "Outreach", "Runs");
  const cfg = configStatus();
  const open = deals.filter((d) => !d.stage.startsWith("Closed"));
  const pending = outreach.filter((o) => o.status === "pending");
  const review = companies.filter((c) => c.screening_status === "review");
  const max = Math.max(1, ...COMPANY_STAGES.map((s) => companies.filter((c) => c.stage === s).length));
  const top = [...companies].filter((c) => c.screening_status === "clear").sort((a, b) => Number(b.lead_score) - Number(a.lead_score)).slice(0, 6);
  const last = [...runs].reverse().slice(0, 4);
  const missing = Object.entries({ "Google Sheet": cfg.sheet, Apollo: cfg.apollo, "Claude (drafting)": cfg.claude, "Gmail drafts": cfg.gmail, "Cron secret": cfg.cron }).filter(([, v]) => !v).map(([k]) => k);

  return (
    <Page title="Dashboard" sub="Suppliers, generators, pipeline and the weekly run." error={error}>
      <Flash searchParams={searchParams} />
      {missing.length ? <div className="notice">Not configured yet: {missing.join(", ")}. See the README for the environment variables.</div> : null}
      <div className="grid cols-4" style={{ marginBottom: 14 }}>
        <div className="card stat"><b>{companies.length}</b><span>Companies ({companies.filter((c) => c.type === "Supplier").length} suppliers, {companies.filter((c) => c.type === "Generator").length} generators)</span></div>
        <div className="card stat"><b>{open.length}</b><span>Open deals {money(String(open.reduce((n, d) => n + (Number(d.value_usd) || 0), 0)))}</span></div>
        <div className="card stat"><b>{pending.length}</b><span><Link href="/outreach">Drafts awaiting approval</Link></span></div>
        <div className="card stat"><b>{review.length}</b><span><Link href="/companies?screening=review">Leads needing sanctions review</Link></span></div>
      </div>
      <div className="grid cols-2">
        <div className="card">
          <h2>Lead pipeline</h2>
          <table><tbody>
            {COMPANY_STAGES.map((s) => { const n = companies.filter((c) => c.stage === s).length; return (
              <tr key={s}><td style={{ width: 110 }}>{s}</td><td><div className="bar"><i style={{ width: `${(n / max) * 100}%` }} /></div></td><td className="right score" style={{ width: 40 }}>{n}</td></tr>
            ); })}
          </tbody></table>
        </div>
        <div className="card">
          <h2>Top cleared leads</h2>
          {top.length ? <table><tbody>{top.map((c) => (
            <tr key={c.id}><td><Link href={`/companies/${c.id}`}>{c.name}</Link><div className="muted small">{c.type} · {c.country}</div></td><td><Badge value={c.stage} /></td><td className="right score">{c.lead_score}</td></tr>
          ))}</tbody></table> : <p className="muted">No cleared leads yet. Import some from Discover.</p>}
        </div>
        <div className="card" style={{ gridColumn: "1 / -1" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 12 }}>
            <div><h2>Weekly run</h2><p className="muted small" style={{ margin: "0 0 10px" }}>Mondays 13:00 UTC: find, enrich, score, screen, then draft outreach for approval. Nothing is sent automatically.</p></div>
            <form action={runNow}><Submit primary busy="Running (can take a few minutes)...">Run now</Submit></form>
          </div>
          {last.length ? <div className="scroll"><table><thead><tr><th>When</th><th>Trigger</th><th>Status</th><th>Found</th><th>Contacts</th><th>Screened</th><th>Drafted</th><th>Log</th></tr></thead><tbody>
            {last.map((r) => <tr key={r.id}><td>{fmtDate(r.created_at)}</td><td>{r.trigger}</td><td><Badge value={r.status} /></td><td>{r.found}</td><td>{r.enriched}</td><td>{r.screened}</td><td>{r.drafted}</td><td className="small"><pre>{r.log}</pre></td></tr>)}
          </tbody></table></div> : <p className="muted">No runs yet.</p>}
        </div>
      </div>
    </Page>
  );
}
