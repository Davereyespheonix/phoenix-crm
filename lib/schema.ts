// Column layout for each tab of the Google Sheet. The first row of each tab
// must match these headers (the setup script / initial sheet already does).
export const TABS = {
  Companies: ["id","name","type","domain","country","industry","employees","materials","source","apollo_id","lead_score","stage","screening_status","language","notes","created_at","updated_at"],
  Contacts: ["id","company_id","first_name","last_name","title","email","phone","linkedin","country","language","apollo_id","seniority","screening_status","created_at","updated_at"],
  Interactions: ["id","company_id","contact_id","type","direction","subject","summary","date","created_at","updated_at"],
  Deals: ["id","company_id","contact_id","name","stage","material","volume","value_usd","expected_close","notes","created_at","updated_at"],
  Screening: ["id","entity_type","entity_id","name","country","result","reasons","matches","list_source","created_at","updated_at"],
  Outreach: ["id","company_id","contact_id","to_email","language","subject","body","channel","status","external_id","created_at","updated_at"],
  Runs: ["id","trigger","status","found","enriched","screened","drafted","log","created_at","updated_at"],
} as const;

export type Tab = keyof typeof TABS;
export type Row = Record<string, string>;

export const COMPANY_TYPES = ["Supplier", "Generator"] as const;

export const COMPANY_STAGES = [
  "New", "Screened", "Contacted", "Engaged", "Qualified", "Negotiation", "Won", "Lost", "Blocked",
] as const;

export const DEAL_STAGES = [
  "Prospect", "Qualification", "Sampling / Assay", "Proposal", "Negotiation", "Closed Won", "Closed Lost",
] as const;

export const INTERACTION_TYPES = ["Email", "Call", "Meeting", "Visit", "Note"] as const;

export type ScreeningResult = "clear" | "review" | "blocked";

export const OUTREACH_STATUSES = ["pending", "staged", "rejected", "error"] as const;
