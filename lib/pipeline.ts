import { config, languageFor } from "./config";
import { enrichPeople, searchOrganizations, searchPeople, type ApolloOrg, type ApolloPerson } from "./apollo";
import { draftEmail } from "./outreach";
import { scoreLead } from "./scoring";
import { screenEntities, worst, type ScreenInput } from "./screening";
import { getRows, insertRow, insertRows, updateRow } from "./sheets";
import type { Row } from "./schema";

const norm = (s: string) => (s || "").toLowerCase().trim();

/** Write Apollo orgs that are not already in the base. Returns the new Company rows. */
export async function importOrgs(orgs: ApolloOrg[], type: string): Promise<Row[]> {
  const existing = await getRows("Companies");
  const seen = new Set(existing.flatMap((c) => [c.apollo_id && `a:${c.apollo_id}`, c.domain && `d:${norm(c.domain)}`, `n:${norm(c.name)}`].filter(Boolean)));
  const fresh: Row[] = [];
  for (const o of orgs) {
    const keys = [o.id && `a:${o.id}`, o.domain && `d:${norm(o.domain)}`, `n:${norm(o.name)}`].filter(Boolean) as string[];
    if (keys.some((k) => seen.has(k))) continue;
    keys.forEach((k) => seen.add(k));
    fresh.push({
      name: o.name, type, domain: o.domain, country: o.country, industry: o.industry, employees: o.employees,
      materials: o.keywords, source: "Apollo", apollo_id: o.id, lead_score: "", stage: "New",
      screening_status: "", language: languageFor(o.country), notes: "",
    });
  }
  return insertRows("Companies", fresh, "co");
}

/** Find decision-makers for companies in Apollo, optionally reveal emails, and write them as Contacts. */
export async function enrichCompanies(companies: Row[]): Promise<Row[]> {
  const withId = companies.filter((c) => c.apollo_id);
  if (!withId.length) return [];
  const people = await searchPeople({ organizationIds: withId.map((c) => c.apollo_id), titles: config.titles, perPage: Math.min(100, withId.length * 5) });
  const picked: ApolloPerson[] = [];
  for (const c of withId) picked.push(...people.filter((p) => p.organization_id === c.apollo_id).slice(0, config.contactsPerCompany));
  let detailed = picked;
  if (config.revealEmails && picked.length) {
    const enriched = new Map((await enrichPeople(picked.map((p) => p.id))).map((p) => [p.id, p]));
    detailed = picked.map((p) => ({ ...p, ...(enriched.get(p.id) ?? {}), organization_id: p.organization_id }));
  }
  const existing = new Set((await getRows("Contacts")).map((c) => c.apollo_id).filter(Boolean));
  const byOrg = new Map(withId.map((c) => [c.apollo_id, c]));
  const rows = detailed.filter((p) => !existing.has(p.id)).map((p) => {
    const co = byOrg.get(p.organization_id)!;
    return {
      company_id: co.id, first_name: p.first_name, last_name: p.last_name, title: p.title, email: p.email, phone: p.phone,
      linkedin: p.linkedin, country: p.country || co.country, language: languageFor(p.country || co.country),
      apollo_id: p.id, seniority: p.seniority, screening_status: "",
    };
  });
  return insertRows("Contacts", rows, "ct");
}

/** Screen companies and their contacts, log every check, then update status, score and stage. */
export async function screenAndScore(companyIds: string[]): Promise<{ screened: number; companies: Row[] }> {
  const [companies, contacts, interactions] = await Promise.all([getRows("Companies"), getRows("Contacts"), getRows("Interactions")]);
  const targets = companies.filter((c) => companyIds.includes(c.id));
  const inputs: ScreenInput[] = [];
  for (const c of targets) {
    inputs.push({ entity_type: "company", entity_id: c.id, name: c.name, country: c.country });
    for (const p of contacts.filter((x) => x.company_id === c.id)) {
      inputs.push({ entity_type: "contact", entity_id: p.id, name: `${p.first_name} ${p.last_name}`.trim(), country: p.country || c.country });
    }
  }
  const results = await screenEntities(inputs);
  await insertRows("Screening", results.map((r) => r.log), "sc");

  const byEntity = new Map(inputs.map((inp, i) => [inp.entity_id, results[i].result]));
  const updated: Row[] = [];
  for (const c of targets) {
    const people = contacts.filter((x) => x.company_id === c.id);
    for (const p of people) {
      const r = byEntity.get(p.id);
      if (r && r !== p.screening_status) await updateRow("Contacts", p.id, { screening_status: r });
    }
    const status = worst([byEntity.get(c.id)!, ...people.map((p) => byEntity.get(p.id)!)]);
    const { score } = scoreLead({
      company: c, contacts: people, interactions: interactions.filter((i) => i.company_id === c.id), screening: status,
      targetKeywords: c.type === "Generator" ? config.generatorKeywords : config.supplierKeywords,
    });
    const stage = status === "blocked" ? "Blocked" : c.stage === "New" || c.stage === "Blocked" || !c.stage ? "Screened" : c.stage;
    updated.push(await updateRow("Companies", c.id, { screening_status: status, lead_score: String(score), stage }));
  }
  return { screened: inputs.length, companies: updated };
}

/** Draft outreach for a company's best contact. Only for leads that cleared screening. */
export async function draftForCompany(company: Row, channel = "gmail"): Promise<Row> {
  if (company.screening_status !== "clear") throw new Error(`${company.name} has not cleared sanctions screening (${company.screening_status || "not screened"}).`);
  const contacts = (await getRows("Contacts")).filter((c) => c.company_id === company.id && c.email && c.screening_status !== "blocked" && c.screening_status !== "review");
  if (!contacts.length) throw new Error(`${company.name} has no cleared contact with an email.`);
  const contact = contacts[0];
  const language = contact.language || company.language || languageFor(company.country);
  const draft = await draftEmail(company, contact, language);
  return insertRow("Outreach", {
    company_id: company.id, contact_id: contact.id, to_email: contact.email, language,
    subject: draft.subject, body: draft.body, channel, status: "pending", external_id: "",
  }, "ou");
}

/** The weekly run: find, enrich, screen, score, draft. Each step logs; a failed step does not hide earlier work. */
export async function runPipeline(trigger: string): Promise<Row> {
  const log: string[] = [];
  const counts = { found: 0, enriched: 0, screened: 0, drafted: 0 };
  let status = "ok";
  try {
    const perType = Math.max(1, Math.ceil(config.maxNewPerRun / 2));
    const page = 1 + Math.floor(Date.now() / (7 * 864e5)) % 20; // rotate pages week to week
    const fresh: Row[] = [];
    for (const [type, keywords] of [["Supplier", config.supplierKeywords], ["Generator", config.generatorKeywords]] as const) {
      const orgs = await searchOrganizations({ keywords, locations: config.locations, page, perPage: 25 });
      const rows = await importOrgs(orgs.slice(0, perType * 3), type).then((r) => r.slice(0, perType));
      log.push(`${type}: ${orgs.length} from Apollo (page ${page}), ${rows.length} new`);
      fresh.push(...rows);
    }
    counts.found = fresh.length;

    if (fresh.length) {
      const contacts = await enrichCompanies(fresh);
      counts.enriched = contacts.length;
      log.push(`contacts added: ${contacts.length} (${contacts.filter((c) => c.email).length} with email)`);

      const { screened, companies } = await screenAndScore(fresh.map((c) => c.id));
      counts.screened = screened;
      const tally = (s: string) => companies.filter((c) => c.screening_status === s).length;
      log.push(`screening: ${tally("clear")} clear, ${tally("review")} review, ${tally("blocked")} blocked`);

      const toDraft = companies.filter((c) => c.screening_status === "clear" && Number(c.lead_score) >= config.minScoreToDraft);
      const drafts = await Promise.allSettled(toDraft.map((c) => draftForCompany(c)));
      counts.drafted = drafts.filter((d) => d.status === "fulfilled").length;
      const failed = drafts.flatMap((d) => (d.status === "rejected" ? [(d.reason as Error).message] : []));
      log.push(`drafts: ${counts.drafted} pending approval${failed.length ? `; ${failed.length} skipped (${failed.slice(0, 3).join(" / ")})` : ""}`);
      if (failed.length && !counts.drafted && toDraft.length) status = "partial";
    }
  } catch (e) {
    status = "error";
    log.push(`ERROR: ${(e as Error).message}`);
  }
  return insertRow("Runs", {
    trigger, status, found: String(counts.found), enriched: String(counts.enriched),
    screened: String(counts.screened), drafted: String(counts.drafted), log: log.join("\n"),
  }, "run");
}
