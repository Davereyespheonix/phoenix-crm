import Link from "next/link";
import { addCompany } from "../actions";
import { Badge, Flash, Page, load, type SP } from "@/components/ui";
import { Submit } from "@/components/submit";
import { COMPANY_STAGES, COMPANY_TYPES } from "@/lib/schema";

export default async function Companies({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const pick = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const type = pick("type"), stage = pick("stage"), screening = pick("screening"), q = pick("q").toLowerCase();
  const { data: [companies, contacts], error } = await load("Companies", "Contacts");
  const rows = companies
    .filter((c) => (!type || c.type === type) && (!stage || c.stage === stage) && (!screening || c.screening_status === screening))
    .filter((c) => !q || `${c.name} ${c.country} ${c.industry} ${c.materials}`.toLowerCase().includes(q))
    .sort((a, b) => Number(b.lead_score) - Number(a.lead_score));

  return (
    <Page title="Companies" sub="Suppliers and generators, ranked by lead score." error={error}>
      <Flash searchParams={searchParams} />
      <div className="card" style={{ marginBottom: 14 }}>
        <form className="row" method="get">
          <label>Search<input name="q" defaultValue={pick("q")} placeholder="Name, country, material" /></label>
          <label>Type<select name="type" defaultValue={type}><option value="">All</option>{COMPANY_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label>Stage<select name="stage" defaultValue={stage}><option value="">All</option>{COMPANY_STAGES.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label>Screening<select name="screening" defaultValue={screening}><option value="">All</option><option>clear</option><option>review</option><option>blocked</option></select></label>
          <button type="submit">Filter</button>
        </form>
      </div>
      <div className="card scroll" style={{ marginBottom: 14 }}>
        <table>
          <thead><tr><th>Company</th><th>Type</th><th>Country</th><th>Contacts</th><th>Stage</th><th>Screening</th><th className="right">Score</th></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td><Link href={`/companies/${c.id}`}><b>{c.name}</b></Link><div className="muted small">{c.industry}</div></td>
                <td>{c.type}</td><td>{c.country}</td><td>{contacts.filter((p) => p.company_id === c.id).length}</td>
                <td><Badge value={c.stage} /></td><td><Badge value={c.screening_status} /></td><td className="right score">{c.lead_score || "-"}</td>
              </tr>
            ))}
            {!rows.length ? <tr><td colSpan={7} className="muted">No companies match.</td></tr> : null}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h2>Add a company</h2>
        <form className="row" action={addCompany}>
          <label>Name<input name="name" required /></label>
          <label>Type<select name="type">{COMPANY_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label>Country<input name="country" /></label>
          <label>Website<input name="domain" placeholder="example.com" /></label>
          <label>Industry<input name="industry" /></label>
          <label>Employees<input name="employees" inputMode="numeric" /></label>
          <label>Materials<input name="materials" /></label>
          <Submit primary>Add</Submit>
        </form>
      </div>
    </Page>
  );
}
