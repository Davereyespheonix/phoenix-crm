// Thin client for the Apollo REST API (https://docs.apollo.io/reference).
const BASE = "https://api.apollo.io/api/v1";

async function apollo<T>(path: string, body: unknown): Promise<T> {
  const key = process.env.APOLLO_API_KEY;
  if (!key) throw new Error("APOLLO_API_KEY is not set.");
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Cache-Control": "no-cache", "X-Api-Key": key },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Apollo ${path} failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json() as Promise<T>;
}

export interface ApolloOrg {
  id: string; name: string; domain: string; country: string; industry: string; employees: string; keywords: string;
}
export interface ApolloPerson {
  id: string; first_name: string; last_name: string; title: string; email: string; phone: string;
  linkedin: string; country: string; seniority: string; organization_id: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapOrg(o: any): ApolloOrg {
  return {
    id: o.organization_id || o.id || "",
    name: o.name || "",
    domain: o.primary_domain || o.domain || (o.website_url || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, ""),
    country: o.country || o.organization_country || "",
    industry: o.industry || (o.industries || []).join(", "),
    employees: String(o.estimated_num_employees ?? ""),
    keywords: (o.keywords || []).slice(0, 12).join(", "),
  };
}

function mapPerson(p: any): ApolloPerson {
  const email = p.email && !/email_not_unlocked|not_unlocked/.test(p.email) ? p.email : "";
  return {
    id: p.id || "", first_name: p.first_name || "", last_name: p.last_name || p.last_name_obfuscated || "",
    title: p.title || "", email, phone: p.sanitized_phone || p.phone_numbers?.[0]?.sanitized_number || "",
    linkedin: p.linkedin_url || "", country: p.country || "", seniority: p.seniority || "",
    organization_id: p.organization_id || p.organization?.id || "",
  };
}

export async function searchOrganizations(opts: { keywords: string[]; locations: string[]; minEmployees?: number; page?: number; perPage?: number }): Promise<ApolloOrg[]> {
  const body: Record<string, unknown> = { page: opts.page ?? 1, per_page: opts.perPage ?? 10 };
  if (opts.keywords.length) body.q_organization_keyword_tags = opts.keywords;
  if (opts.locations.length) body.organization_locations = opts.locations;
  if (opts.minEmployees) body.organization_num_employees_ranges = [`${opts.minEmployees},1000000`];
  const data = await apollo<any>("/mixed_companies/search", body);
  return [...(data.organizations || []), ...(data.accounts || [])].map(mapOrg).filter((o) => o.name);
}

export async function searchPeople(opts: { organizationIds: string[]; titles: string[]; perPage?: number }): Promise<ApolloPerson[]> {
  const data = await apollo<any>("/mixed_people/api_search", {
    organization_ids: opts.organizationIds,
    person_titles: opts.titles,
    person_seniorities: ["owner", "founder", "c_suite", "partner", "vp", "head", "director", "manager"],
    page: 1, per_page: opts.perPage ?? 25,
  });
  return [...(data.people || []), ...(data.contacts || [])].map(mapPerson);
}

/** Enrich people by Apollo id (reveals work emails; this spends Apollo credits). Max 10 per call. */
export async function enrichPeople(ids: string[]): Promise<ApolloPerson[]> {
  const out: ApolloPerson[] = [];
  for (let i = 0; i < ids.length; i += 10) {
    const data = await apollo<any>("/people/bulk_match", {
      reveal_personal_emails: false,
      details: ids.slice(i, i + 10).map((id) => ({ id })),
    });
    out.push(...(data.matches || []).filter(Boolean).map(mapPerson));
  }
  return out;
}

/** Create an Apollo contact and add it to a sequence. The sequence itself is managed (and activated) in Apollo. */
export async function addToSequence(c: { first_name: string; last_name: string; email: string; title: string; organization_name: string }): Promise<string> {
  const sequenceId = process.env.APOLLO_SEQUENCE_ID, mailbox = process.env.APOLLO_EMAIL_ACCOUNT_ID;
  if (!sequenceId || !mailbox) throw new Error("Set APOLLO_SEQUENCE_ID and APOLLO_EMAIL_ACCOUNT_ID to stage Apollo sequences.");
  const created = await apollo<any>("/contacts", c);
  const contactId = created.contact?.id;
  if (!contactId) throw new Error("Apollo did not return a contact id.");
  await apollo<any>(`/emailer_campaigns/${sequenceId}/add_contact_ids`, {
    emailer_campaign_id: sequenceId, contact_ids: [contactId], send_email_from_email_account_id: mailbox,
  });
  return contactId;
}
