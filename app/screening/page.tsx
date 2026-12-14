import { adhocScreen } from "../actions";
import { Badge, Flash, Page, fmtDate, load, type SP } from "@/components/ui";
import { Submit } from "@/components/submit";
import { BLOCKED_COUNTRIES, REVIEW_COUNTRIES } from "@/lib/sanctions-match";

export const maxDuration = 60;

export default async function Screening({ searchParams }: { searchParams: SP }) {
  const { data: [log], error } = await load("Screening");
  const rows = [...log].reverse().slice(0, 200);
  return (
    <Page title="Sanctions pre-screening" sub="Every lead is checked against the public OFAC SDN and Consolidated lists and a sanctioned-country list. Each check is logged." error={error}>
      <Flash searchParams={searchParams} />
      <div className="notice">This is a first filter, not a replacement for trade counsel. "Clear" means no match was found by this tool, not that a transaction is permitted. Name matches go to "review" for a person to resolve.</div>
      <div className="card" style={{ marginBottom: 14 }}>
        <h2>Check a name</h2>
        <form className="row" action={adhocScreen}>
          <label>Company or person<input name="name" required /></label>
          <label>Country<input name="country" /></label>
          <Submit primary busy="Checking...">Screen</Submit>
        </form>
        <p className="muted small" style={{ marginBottom: 0 }}>Blocked countries: {Object.values(BLOCKED_COUNTRIES).join(", ")}, plus Crimea, Donetsk and Luhansk regions. Review countries: {Object.values(REVIEW_COUNTRIES).join(", ")}.</p>
      </div>
      <div className="card scroll">
        <h2>Log</h2>
        <table><thead><tr><th>Date</th><th>Name</th><th>Kind</th><th>Country</th><th>Result</th><th>Reasons</th><th>List</th></tr></thead><tbody>
          {rows.map((s) => <tr key={s.id}><td>{fmtDate(s.created_at)}</td><td>{s.name}</td><td>{s.entity_type}</td><td>{s.country}</td><td><Badge value={s.result} /></td><td className="small">{s.reasons}</td><td className="small muted">{s.list_source}</td></tr>)}
          {!rows.length ? <tr><td colSpan={7} className="muted">No checks logged yet.</td></tr> : null}
        </tbody></table>
      </div>
    </Page>
  );
}
