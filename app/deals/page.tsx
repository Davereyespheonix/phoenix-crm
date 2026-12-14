import Link from "next/link";
import { addDeal, moveDeal } from "../actions";
import { Flash, Page, load, money, type SP } from "@/components/ui";
import { Submit } from "@/components/submit";
import { DEAL_STAGES } from "@/lib/schema";

export default async function Deals({ searchParams }: { searchParams: SP }) {
  const { data: [deals, companies], error } = await load("Deals", "Companies");
  const name = new Map(companies.map((c) => [c.id, c.name]));
  return (
    <Page title="Deals" sub="Pipeline by stage. Change the stage on a card to move it." error={error}>
      <Flash searchParams={searchParams} />
      <div className="kanban" style={{ marginBottom: 14 }}>
        {DEAL_STAGES.map((stage) => {
          const col = deals.filter((d) => d.stage === stage);
          return (
            <div className="lane" key={stage}>
              <h3><span>{stage} ({col.length})</span><span>{money(String(col.reduce((n, d) => n + (Number(d.value_usd) || 0), 0)))}</span></h3>
              {col.map((d) => (
                <div className="deal" key={d.id}>
                  <b>{d.name}</b>
                  <div className="muted small"><Link href={`/companies/${d.company_id}`}>{name.get(d.company_id) || "Unknown company"}</Link></div>
                  <div className="small">{[d.material, d.volume, money(d.value_usd)].filter(Boolean).join(" · ")}</div>
                  <form action={moveDeal} className="row" style={{ marginTop: 6 }}><input type="hidden" name="id" value={d.id} />
                    <select name="stage" defaultValue={d.stage} aria-label={`Stage for ${d.name}`}>{DEAL_STAGES.map((s) => <option key={s}>{s}</option>)}</select>
                    <Submit busy="...">Move</Submit>
                  </form>
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <div className="card">
        <h2>New deal</h2>
        <form className="row" action={addDeal}>
          <label>Company<select name="company_id" required>{companies.filter((c) => c.screening_status !== "blocked").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>Deal name<input name="name" required /></label>
          <label>Stage<select name="stage">{DEAL_STAGES.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label>Material<input name="material" /></label><label>Volume<input name="volume" /></label>
          <label>Value (USD)<input name="value_usd" inputMode="numeric" /></label><label>Expected close<input name="expected_close" type="date" /></label>
          <Submit primary>Create</Submit>
        </form>
      </div>
    </Page>
  );
}
