import type { Row } from "./schema";

// Lead score 0-100. Transparent, rule-based, so anyone can see why a lead ranks
// where it does. Tune the weights here.
export interface ScoreInput {
  company: Row;
  contacts: Row[];
  interactions: Row[];
  screening?: string; // clear | review | blocked | ""
  targetKeywords: string[];
}

export interface ScoreResult { score: number; reasons: string[] }

const SENIOR = /(owner|founder|ceo|president|chief|coo|cfo|cpo|vp|vice president|director|head|general manager|managing|partner)/i;
const BUYING = /(procurement|purchas|sourcing|supply|trading|commercial|sales|operations|plant|environment|ehs|waste|recycl)/i;

export function scoreLead({ company, contacts, interactions, screening, targetKeywords }: ScoreInput): ScoreResult {
  const reasons: string[] = [];
  let s = 0;
  const add = (pts: number, why: string) => { s += pts; reasons.push(`${pts >= 0 ? "+" : ""}${pts} ${why}`); };

  // Fit: industry / materials keywords
  const text = `${company.name} ${company.industry} ${company.materials} ${company.notes}`.toLowerCase();
  const hits = targetKeywords.filter((k) => k && text.includes(k.toLowerCase()));
  if (hits.length) add(Math.min(25, hits.length * 10), `keyword fit (${hits.slice(0, 3).join(", ")})`);

  // Size
  const emp = parseInt(company.employees || "0", 10);
  if (emp >= 1000) add(15, "1000+ employees");
  else if (emp >= 200) add(12, "200-999 employees");
  else if (emp >= 50) add(8, "50-199 employees");
  else if (emp > 0) add(4, "<50 employees");

  if (company.domain) add(5, "has website");

  // Contacts
  const withEmail = contacts.filter((c) => c.email);
  if (withEmail.length) add(15, "decision-maker email on file");
  if (contacts.some((c) => SENIOR.test(c.title || "") || /c_suite|owner|founder|vp|director/i.test(c.seniority || ""))) add(10, "senior contact");
  if (contacts.some((c) => BUYING.test(c.title || ""))) add(5, "buying/ops function contact");

  // Engagement
  const now = Date.now();
  const recent = interactions.filter((i) => now - Date.parse(i.date || i.created_at || "") < 30 * 864e5);
  if (recent.some((i) => i.direction === "inbound")) add(20, "inbound reply in last 30 days");
  else if (recent.length) add(8, "activity in last 30 days");

  // Compliance
  if (screening === "review") add(-30, "sanctions screening needs review");
  if (screening === "blocked") { reasons.push("blocked by sanctions screening"); return { score: 0, reasons }; }

  return { score: Math.max(0, Math.min(100, s)), reasons };
}
