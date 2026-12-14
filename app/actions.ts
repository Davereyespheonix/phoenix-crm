"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addToSequence, searchOrganizations } from "@/lib/apollo";
import { languageFor } from "@/lib/config";
import { createGmailDraft } from "@/lib/gmail";
import { draftForCompany, enrichCompanies, importOrgs, runPipeline, screenAndScore } from "@/lib/pipeline";
import { screenEntities } from "@/lib/screening";
import { getRow, insertRow, updateRow } from "@/lib/sheets";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function done(path: string, msg: string, isError = false): never {
  revalidatePath("/", "layout");
  redirect(`${path}${path.includes("?") ? "&" : "?"}${isError ? "error" : "ok"}=${encodeURIComponent(msg.slice(0, 400))}`);
}

/** Run an action body and turn a thrown error into a visible message instead of a crash page. */
async function attempt(path: string, fn: () => Promise<string>): Promise<never> {
  let msg: string, failed = false;
  try { msg = await fn(); } catch (e) { msg = (e as Error).message; failed = true; }
  done(path, msg, failed);
}

export async function addCompany(f: FormData) {
  await attempt("/companies", async () => {
    const name = s(f, "name");
    if (!name) throw new Error("Company name is required.");
    const country = s(f, "country");
    const row = await insertRow("Companies", {
      name, type: s(f, "type") || "Supplier", domain: s(f, "domain"), country, industry: s(f, "industry"),
      employees: s(f, "employees"), materials: s(f, "materials"), source: "Manual", stage: "New",
      language: languageFor(country), notes: s(f, "notes"),
    }, "co");
    return `Added ${row.name}. Run screening before outreach.`;
  });
}

export async function updateCompany(f: FormData) {
  const id = s(f, "id");
  await attempt(`/companies/${id}`, async () => {
    const patch: Record<string, string> = {};
    for (const k of ["stage", "notes", "language", "country", "type", "materials"]) if (f.has(k)) patch[k] = s(f, k);
    await updateRow("Companies", id, patch);
    return "Saved.";
  });
}

export async function addContact(f: FormData) {
  const company_id = s(f, "company_id");
  await attempt(`/companies/${company_id}`, async () => {
    const co = await getRow("Companies", company_id);
    await insertRow("Contacts", {
      company_id, first_name: s(f, "first_name"), last_name: s(f, "last_name"), title: s(f, "title"), email: s(f, "email"),
      phone: s(f, "phone"), country: s(f, "country") || co?.country || "", language: co?.language || "", screening_status: "",
    }, "ct");
    return "Contact added. Re-run screening to check the new name.";
  });
}

export async function addInteraction(f: FormData) {
  const company_id = s(f, "company_id");
  await attempt(`/companies/${company_id}`, async () => {
    await insertRow("Interactions", {
      company_id, contact_id: s(f, "contact_id"), type: s(f, "type") || "Note", direction: s(f, "direction") || "outbound",
      subject: s(f, "subject"), summary: s(f, "summary"), date: s(f, "date") || new Date().toISOString().slice(0, 10),
    }, "in");
    return "Interaction logged.";
  });
}

export async function addDeal(f: FormData) {
  const company_id = s(f, "company_id");
  await attempt(s(f, "back") || "/deals", async () => {
    if (!s(f, "name")) throw new Error("Deal name is required.");
    await insertRow("Deals", {
      company_id, name: s(f, "name"), stage: s(f, "stage") || "Prospect", material: s(f, "material"), volume: s(f, "volume"),
      value_usd: s(f, "value_usd"), expected_close: s(f, "expected_close"), notes: s(f, "notes"),
    }, "dl");
    return "Deal created.";
  });
}

export async function moveDeal(f: FormData) {
  await attempt("/deals", async () => {
    await updateRow("Deals", s(f, "id"), { stage: s(f, "stage") });
    return "Deal moved.";
  });
}

export async function screenCompany(f: FormData) {
  const id = s(f, "id");
  await attempt(`/companies/${id}`, async () => {
    const { companies } = await screenAndScore([id]);
    return `Screening result: ${companies[0]?.screening_status}. Lead score ${companies[0]?.lead_score}.`;
  });
}

export async function adhocScreen(f: FormData) {
  await attempt("/screening", async () => {
    const name = s(f, "name");
    if (!name) throw new Error("Enter a name to check.");
    const [r] = await screenEntities([{ entity_type: "adhoc", entity_id: "", name, country: s(f, "country") }]);
    await insertRow("Screening", r.log, "sc");
    return `${name}: ${r.result.toUpperCase()}${r.log.reasons ? ` (${r.log.reasons})` : ""}`;
  });
}

export async function enrichCompany(f: FormData) {
  const id = s(f, "id");
  await attempt(`/companies/${id}`, async () => {
    const co = await getRow("Companies", id);
    if (!co?.apollo_id) throw new Error("This company has no Apollo id. Import it from Discover to enrich.");
    const added = await enrichCompanies([co]);
    return `Added ${added.length} contact(s) from Apollo. Re-run screening.`;
  });
}

export async function draftOutreach(f: FormData) {
  const id = s(f, "id");
  await attempt(`/companies/${id}`, async () => {
    const co = await getRow("Companies", id);
    if (!co) throw new Error("Company not found.");
    await draftForCompany(co, s(f, "channel") || "gmail");
    return "Draft created. Review it under Outreach.";
  });
}

export async function discover(f: FormData) {
  await attempt("/discover", async () => {
    const keywords = s(f, "keywords").split(",").map((x) => x.trim()).filter(Boolean);
    const locations = s(f, "locations").split(",").map((x) => x.trim()).filter(Boolean);
    if (!keywords.length) throw new Error("Enter at least one keyword.");
    const limit = Math.min(25, Math.max(1, parseInt(s(f, "limit") || "10", 10)));
    const orgs = await searchOrganizations({ keywords, locations, perPage: limit });
    const rows = await importOrgs(orgs, s(f, "type") || "Supplier");
    let contacts = 0, summary = "";
    if (rows.length) {
      if (f.get("enrich")) contacts = (await enrichCompanies(rows)).length;
      const { companies } = await screenAndScore(rows.map((r) => r.id));
      const n = (x: string) => companies.filter((c) => c.screening_status === x).length;
      summary = ` Screening: ${n("clear")} clear, ${n("review")} review, ${n("blocked")} blocked.`;
    }
    return `Apollo returned ${orgs.length}; ${rows.length} new companies and ${contacts} contacts written.${summary}`;
  });
}

export async function saveDraft(f: FormData) {
  await attempt("/outreach", async () => {
    await updateRow("Outreach", s(f, "id"), { subject: s(f, "subject"), body: String(f.get("body") ?? ""), channel: s(f, "channel") });
    return "Draft saved.";
  });
}

export async function rejectDraft(f: FormData) {
  await attempt("/outreach", async () => {
    await updateRow("Outreach", s(f, "id"), { status: "rejected" });
    return "Draft rejected.";
  });
}

/** Approve: stage the (possibly edited) draft as a Gmail draft or Apollo sequence enrolment. Nothing is sent from here. */
export async function approveDraft(f: FormData) {
  await attempt("/outreach", async () => {
    const id = s(f, "id");
    const row = await getRow("Outreach", id);
    if (!row) throw new Error("Draft not found.");
    if (row.status !== "pending") throw new Error(`Draft is already ${row.status}.`);
    const [company, contact] = await Promise.all([getRow("Companies", row.company_id), getRow("Contacts", row.contact_id)]);
    if (company?.screening_status !== "clear" || (contact && ["review", "blocked"].includes(contact.screening_status))) {
      throw new Error("This lead is not cleared by sanctions screening; resolve that before approving.");
    }
    const subject = s(f, "subject") || row.subject, body = String(f.get("body") ?? "") || row.body, channel = s(f, "channel") || row.channel;
    let external_id: string, where: string;
    if (channel === "apollo") {
      external_id = await addToSequence({
        first_name: contact?.first_name || "", last_name: contact?.last_name || "", email: row.to_email,
        title: contact?.title || "", organization_name: company.name,
      });
      where = "added to the Apollo sequence";
    } else {
      external_id = await createGmailDraft({ to: row.to_email, subject, body });
      where = "saved as a Gmail draft";
    }
    await updateRow("Outreach", id, { subject, body, channel, status: "staged", external_id });
    await insertRow("Interactions", {
      company_id: row.company_id, contact_id: row.contact_id, type: "Email", direction: "outbound", subject,
      summary: `Outreach approved and ${where} (${row.language}).`, date: new Date().toISOString().slice(0, 10),
    }, "in");
    if (company.stage === "Screened" || company.stage === "New") await updateRow("Companies", company.id, { stage: "Contacted" });
    return `Approved: ${where}.`;
  });
}

export async function runNow() {
  await attempt("/", async () => {
    const run = await runPipeline("manual");
    if (run.status === "error") throw new Error(run.log);
    return `Run finished: ${run.found} found, ${run.enriched} contacts, ${run.screened} screened, ${run.drafted} drafted.`;
  });
}
