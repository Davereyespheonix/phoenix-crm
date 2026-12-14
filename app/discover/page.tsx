import { discover } from "../actions";
import { Flash, Page, type SP } from "@/components/ui";
import { Submit } from "@/components/submit";
import { config, configStatus } from "@/lib/config";
import { COMPANY_TYPES } from "@/lib/schema";

export const maxDuration = 300;

export default function Discover({ searchParams }: { searchParams: SP }) {
  return (
    <Page title="Discover" sub="Search Apollo for suppliers and generators, then write them into the base, screened and scored."
      error={configStatus().apollo ? "" : "Apollo is not connected. Set APOLLO_API_KEY in Vercel."}>
      <Flash searchParams={searchParams} />
      <div className="card">
        <form className="row" action={discover}>
          <label>Import as<select name="type">{COMPANY_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label style={{ flexBasis: "100%" }}>Keywords (comma separated)<input name="keywords" required defaultValue={config.supplierKeywords.join(", ")} /></label>
          <label style={{ flexBasis: "60%" }}>Locations (comma separated, optional)<input name="locations" defaultValue={config.locations.join(", ")} placeholder="Mexico, Brazil, Germany" /></label>
          <label>How many<input name="limit" type="number" min={1} max={25} defaultValue={10} /></label>
          <label className="check"><input type="checkbox" name="enrich" defaultChecked /> Find decision-makers and reveal emails (uses Apollo credits)</label>
          <Submit primary busy="Searching Apollo...">Search and import</Submit>
        </form>
        <p className="muted small" style={{ marginBottom: 0 }}>Companies already in the base (same Apollo id, domain or name) are skipped. Every imported company and contact is checked against OFAC before it can receive outreach.</p>
      </div>
    </Page>
  );
}
