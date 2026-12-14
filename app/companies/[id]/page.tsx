import Link from "next/link";
import { notFound } from "next/navigation";
import { addContact, addDeal, addInteraction, draftOutreach, enrichCompany, screenCompany, updateCompany } from "../../actions";
import { Badge, Flash, Page, fmtDate, load, money, type SP } from "@/components/ui";
import { Submit } from "@/components/submit";
import { LANGUAGES, config } from "@/lib/config";
import { COMPANY_STAGES, DEAL_STAGES, INTERACTION_TYPES } from "@/lib/schema";
import { scoreLead } from "@/lib/scoring";

export const maxDuration = 120;

export default async function CompanyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const { data: [companies, allContacts, allInteractions, allDeals, allScreening], error } = await load("Companies", "Contacts", "Interactions", "Deals", "Screening");
  const c = companies.find((x) => x.id === id);
  if (!c && !error) notFound();
  if (!c) return <Page title="Company" error={error}>{null}</Page>;
  const contacts = allContacts.filter((x) => x.company_id === id);
  const interactions = allInteractions.filter((x) => x.company_id === id).sort((a, b) => b.date.localeCompare(a.date));
  const deals = allDeals.filter((x) => x.company_id === id);
  const ids = new Set([id, ...contacts.map((p) => p.id)]);
  const screening = allScreening.filter((s) => ids.has(s.entity_id)).reverse().slice(0, 12);
  const { reasons } = scoreLead({ company: c, contacts, interactions, screening: c.screening_status, targetKeywords: c.type === "Generator" ? config.generatorKeywords : config.supplierKeywords });
  const langs = LANGUAGES.includes(c.language) || !c.language ? LANGUAGES : [c.language, ...LANGUAGES];

  return (
    <Page title={c.name} sub={[c.type, c.country, c.industry, c.domain].filter(Boolean).join(" · ")}>
      <Flash searchParams={searchParams} />
      {c.screening_status === "blocked" ? <div className="flash error">Blocked by sanctions pre-screening. Do not contact. Refer to trade counsel.</div> : null}
      {c.screening_status === "review" ? <div className="notice">Sanctions pre-screening flagged this lead for review. Outreach is disabled until a person resolves it with trade counsel.</div> : null}
      <div className="grid cols-3" style={{ marginBottom: 14 }}>
        <div className="card stat"><b>{c.lead_score || "-"}</b><span>Lead score</span><div className="muted small" style={{ marginTop: 6 }}>{reasons.join(" · ") || "Not scored yet"}</div></div>
        <div className="card"><h2>Screening</h2><Badge value={c.screening_status || "not screened"} />
          <div className="actions" style={{ marginTop: 10 }}>
            <form action={screenCompany}><input type="hidden" name="id" value={id} /><Submit busy="Screening...">Screen + rescore</Submit></form>
            <form action={enrichCompany}><input type="hidden" name="id" value={id} /><Submit busy="Enriching...">Find contacts in Apollo</Submit></form>
          </div>
        </div>
        <div className="card"><h2>Outreach</h2>
          <form className="row" action={draftOutreach}><input type="hidden" name="id" value={id} />
            <label>Stage as<select name="channel"><option value="gmail">Gmail draft</option><option value="apollo">Apollo sequence</option></select></label>
            <Submit primary busy="Drafting...">Draft email</Submit>
          </form>
        </div>
      </div>
      <div className="card" style={{ marginBottom: 14 }}>
        <form className="row" action={updateCompany}><input type="hidden" name="id" value={id} />
          <label>Stage<select name="stage" defaultValue={c.stage}>{COMPANY_STAGES.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label>Outreach language<select name="language" defaultValue={c.language}>{langs.map((l) => <option key={l}>{l}</option>)}</select></label>
          <label>Country<input name="country" defaultValue={c.country} /></label>
          <label>Materials<input name="materials" defaultValue={c.materials} /></label>
          <label style={{ flexBasis: "100%" }}>Notes<input name="notes" defaultValue={c.notes} /></label>
          <Submit>Save</Submit>
        </form>
      </div>
      <div className="grid cols-2">
        <div className="card">
          <h2>Contacts</h2>
          <div className="scroll"><table><tbody>
            {contacts.map((p) => <tr key={p.id}><td><b>{p.first_name} {p.last_name}</b><div className="muted small">{p.title}</div></td><td>{p.email || <span className="muted">no email</span>}<div className="muted small">{p.phone}</div></td><td><Badge value={p.screening_status} /></td></tr>)}
            {!contacts.length ? <tr><td className="muted">No contacts yet.</td></tr> : null}
          </tbody></table></div>
          <form className="row" action={addContact} style={{ marginTop: 10 }}><input type="hidden" name="company_id" value={id} />
            <label>First name<input name="first_name" required /></label><label>Last name<input name="last_name" /></label>
            <label>Title<input name="title" /></label><label>Email<input name="email" type="email" /></label>
            <Submit>Add contact</Submit>
          </form>
        </div>
        <div className="card">
          <h2>Deals</h2>
          <table><tbody>
            {deals.map((d) => <tr key={d.id}><td><b>{d.name}</b><div className="muted small">{[d.material, d.volume].filter(Boolean).join(" · ")}</div></td><td><Badge value={d.stage} /></td><td className="right">{money(d.value_usd)}</td></tr>)}
            {!deals.length ? <tr><td className="muted">No deals yet.</td></tr> : null}
          </tbody></table>
          <form className="row" action={addDeal} style={{ marginTop: 10 }}><input type="hidden" name="company_id" value={id} /><input type="hidden" name="back" value={`/companies/${id}`} />
            <label>Deal name<input name="name" required /></label>
            <label>Stage<select name="stage">{DEAL_STAGES.map((s) => <option key={s}>{s}</option>)}</select></label>
            <label>Material<input name="material" /></label><label>Value (USD)<input name="value_usd" inputMode="numeric" /></label>
            <Submit>Add deal</Submit>
          </form>
        </div>
        <div className="card">
          <h2>Interactions</h2>
          <table><tbody>
            {interactions.map((i) => <tr key={i.id}><td style={{ width: 90 }}>{fmtDate(i.date)}</td><td><b>{i.type}</b> <span className="muted small">{i.direction}</span><div>{i.subject}</div><div className="muted small">{i.summary}</div></td></tr>)}
            {!interactions.length ? <tr><td className="muted">Nothing logged yet.</td></tr> : null}
          </tbody></table>
          <form className="row" action={addInteraction} style={{ marginTop: 10 }}><input type="hidden" name="company_id" value={id} />
            <label>Type<select name="type">{INTERACTION_TYPES.map((s) => <option key={s}>{s}</option>)}</select></label>
            <label>Direction<select name="direction"><option>outbound</option><option>inbound</option></select></label>
            <label>Date<input name="date" type="date" /></label>
            <label style={{ flexBasis: "100%" }}>Subject<input name="subject" /></label>
            <label style={{ flexBasis: "100%" }}>Summary<input name="summary" /></label>
            <Submit>Log</Submit>
          </form>
        </div>
        <div className="card">
          <h2>Screening log</h2>
          <table><tbody>
            {screening.map((s) => <tr key={s.id}><td style={{ width: 90 }}>{fmtDate(s.created_at)}</td><td>{s.name} <Badge value={s.result} /><div className="muted small">{s.reasons}</div></td></tr>)}
            {!screening.length ? <tr><td className="muted">Not screened yet.</td></tr> : null}
          </tbody></table>
          <p className="muted small"><Link href="/screening">Full log</Link></p>
        </div>
      </div>
    </Page>
  );
}
