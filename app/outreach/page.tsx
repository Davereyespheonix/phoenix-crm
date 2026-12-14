import Link from "next/link";
import { approveDraft, rejectDraft, saveDraft } from "../actions";
import { Badge, Flash, Page, fmtDate, load, type SP } from "@/components/ui";
import { Submit } from "@/components/submit";

export default async function Outreach({ searchParams }: { searchParams: SP }) {
  const { data: [outreach, companies, contacts], error } = await load("Outreach", "Companies", "Contacts");
  const co = new Map(companies.map((c) => [c.id, c])), ct = new Map(contacts.map((c) => [c.id, c]));
  const pending = outreach.filter((o) => o.status === "pending").reverse();
  const history = outreach.filter((o) => o.status !== "pending").reverse().slice(0, 30);
  return (
    <Page title="Outreach" sub="Drafts wait here for a person. Approving creates a Gmail draft or adds the contact to the Apollo sequence; nothing is sent from this app." error={error}>
      <Flash searchParams={searchParams} />
      {!pending.length ? <div className="card muted" style={{ marginBottom: 14 }}>No drafts awaiting approval.</div> : null}
      {pending.map((o) => {
        const c = co.get(o.company_id), p = ct.get(o.contact_id);
        return (
          <div className="card" key={o.id} style={{ marginBottom: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
              <div><b>{p ? `${p.first_name} ${p.last_name}` : o.to_email}</b> <span className="muted">{p?.title}</span>
                <div className="muted small">{c ? <Link href={`/companies/${c.id}`}>{c.name}</Link> : null} · {o.to_email}</div></div>
              <div><span className="badge">{o.language}</span> <Badge value={c?.screening_status || ""} /> <span className="muted small">score {c?.lead_score || "-"}</span></div>
            </div>
            <form className="row"><input type="hidden" name="id" value={o.id} />
              <label style={{ flexBasis: "70%" }}>Subject<input name="subject" defaultValue={o.subject} /></label>
              <label>Stage as<select name="channel" defaultValue={o.channel}><option value="gmail">Gmail draft</option><option value="apollo">Apollo sequence</option></select></label>
              <label style={{ flexBasis: "100%" }}>Body<textarea name="body" defaultValue={o.body} /></label>
              <div className="actions">
                <Submit primary formAction={approveDraft} busy="Staging...">Approve</Submit>
                <Submit formAction={saveDraft} busy="Saving...">Save edits</Submit>
                <Submit formAction={rejectDraft} busy="...">Reject</Submit>
              </div>
            </form>
          </div>
        );
      })}
      <div className="card scroll">
        <h2>History</h2>
        <table><thead><tr><th>Date</th><th>To</th><th>Company</th><th>Language</th><th>Channel</th><th>Subject</th><th>Status</th></tr></thead><tbody>
          {history.map((o) => <tr key={o.id}><td>{fmtDate(o.updated_at)}</td><td>{o.to_email}</td><td>{co.get(o.company_id)?.name}</td><td>{o.language}</td><td>{o.channel}</td><td>{o.subject}</td><td><Badge value={o.status} /></td></tr>)}
          {!history.length ? <tr><td colSpan={7} className="muted">Nothing yet.</td></tr> : null}
        </tbody></table>
      </div>
    </Page>
  );
}
