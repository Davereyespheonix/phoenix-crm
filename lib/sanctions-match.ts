import type { ScreeningResult } from "./schema";

// ---------------------------------------------------------------------------
// Country rules. This is a pre-screen, not legal advice: keep this list in
// step with what your trade counsel tells you.
//  - BLOCKED: comprehensive US embargoes / covered regions -> no outreach.
//  - REVIEW: significant sectoral or list-based programs -> human review first.
// ---------------------------------------------------------------------------
export const BLOCKED_COUNTRIES: Record<string, string> = {
  CU: "Cuba", IR: "Iran", KP: "North Korea",
};
export const BLOCKED_REGIONS = ["crimea", "donetsk", "luhansk", "sevastopol"];
export const REVIEW_COUNTRIES: Record<string, string> = {
  RU: "Russia", BY: "Belarus", VE: "Venezuela", SY: "Syria", MM: "Myanmar", AF: "Afghanistan",
  SD: "Sudan", SS: "South Sudan", LY: "Libya", IQ: "Iraq", LB: "Lebanon", YE: "Yemen", SO: "Somalia",
  CF: "Central African Republic", CD: "Democratic Republic of the Congo", ML: "Mali", NI: "Nicaragua", ZW: "Zimbabwe",
};

const COUNTRY_ALIASES: Record<string, string> = {
  "cuba": "CU", "iran": "IR", "islamic republic of iran": "IR", "north korea": "KP",
  "korea, democratic people's republic of": "KP", "dprk": "KP", "russia": "RU", "russian federation": "RU",
  "belarus": "BY", "venezuela": "VE", "syria": "SY", "syrian arab republic": "SY", "myanmar": "MM", "burma": "MM",
  "afghanistan": "AF", "sudan": "SD", "south sudan": "SS", "libya": "LY", "iraq": "IQ", "lebanon": "LB",
  "yemen": "YE", "somalia": "SO", "central african republic": "CF", "democratic republic of the congo": "CD",
  "congo, democratic republic": "CD", "mali": "ML", "nicaragua": "NI", "zimbabwe": "ZW",
};

export function countryCode(country: string): string {
  const c = (country || "").trim();
  if (/^[A-Za-z]{2}$/.test(c)) return c.toUpperCase();
  return COUNTRY_ALIASES[c.toLowerCase()] ?? "";
}

export function checkCountry(country: string, locationText = ""): { result: ScreeningResult; reason?: string } {
  const code = countryCode(country);
  const loc = `${country} ${locationText}`.toLowerCase();
  if (BLOCKED_REGIONS.some((r) => loc.includes(r))) return { result: "blocked", reason: "located in sanctioned region" };
  if (BLOCKED_COUNTRIES[code]) return { result: "blocked", reason: `comprehensively sanctioned country: ${BLOCKED_COUNTRIES[code]}` };
  if (REVIEW_COUNTRIES[code]) return { result: "review", reason: `country under sanctions programs: ${REVIEW_COUNTRIES[code]}` };
  return { result: "clear" };
}

// ---------------------------------------------------------------------------
// Name matching against the OFAC list.
// ---------------------------------------------------------------------------
const SUFFIXES = new Set([
  "LLC","INC","INCORPORATED","CORP","CORPORATION","CO","COMPANY","LTD","LIMITED","PLC","SA","S A","SAS","SARL",
  "SRL","SPA","GMBH","AG","KG","BV","NV","AB","AS","OY","LLP","LP","PTE","PTY","PVT","JSC","OJSC","CJSC","PJSC","OOO","ZAO","OAO",
  "FZE","FZCO","FZC","DMCC","EST","TRADING","GROUP","HOLDING","HOLDINGS","INTERNATIONAL","INTL","THE","DE","CV","SAB","LTDA","SL",
]);

export function normalizeName(name: string): string {
  return (name || "")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\./g, "")
    .replace(/&/g, " AND ")
    .replace(/[^A-Z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((t) => t && !SUFFIXES.has(t))
    .join(" ");
}

function tokens(s: string): Set<string> { return new Set(s.split(" ").filter((t) => t.length > 1)); }

export function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const am = new Array(a.length).fill(false), bm = new Array(b.length).fill(false);
  let m = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = Math.max(0, i - range); j < Math.min(b.length, i + range + 1); j++) {
      if (!bm[j] && a[i] === b[j]) { am[i] = bm[j] = true; m++; break; }
    }
  }
  if (!m) return 0;
  let t = 0, k = 0;
  for (let i = 0; i < a.length; i++) if (am[i]) { while (!bm[k]) k++; if (a[i] !== b[k]) t++; k++; }
  const jaro = (m / a.length + m / b.length + (m - t / 2) / m) / 3;
  let p = 0;
  while (p < 4 && a[p] === b[p]) p++;
  return jaro + p * 0.1 * (1 - jaro);
}

export function nameSimilarity(a: string, b: string): number {
  const na = normalizeName(a), nb = normalizeName(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ta = tokens(na), tb = tokens(nb);
  const inter = [...ta].filter((t) => tb.has(t)).length;
  const union = new Set([...ta, ...tb]).size || 1;
  const jac = inter / union;
  // token-sorted Jaro-Winkler handles reordered personal names ("SMITH JOHN" vs "JOHN SMITH")
  const sa = [...ta].sort().join(" "), sb = [...tb].sort().join(" ");
  return Math.max(jac, jaroWinkler(sa, sb));
}

export interface ListEntry { id: string; name: string; type: string; program: string; source: string }
export interface Match { entry: ListEntry; score: number }

export const MATCH_THRESHOLD = 0.9;

export function findMatches(name: string, list: ListEntry[], threshold = MATCH_THRESHOLD): Match[] {
  const n = normalizeName(name);
  if (n.length < 3) return [];
  const first = n.split(" ")[0];
  const out: Match[] = [];
  for (const entry of list) {
    const en = normalizeName(entry.name);
    // cheap prefilter: share at least one token or first letter
    if (!en || (en[0] !== n[0] && !en.includes(first))) continue;
    const score = nameSimilarity(n, en);
    if (score >= threshold) out.push({ entry, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 5);
}

/** Combine country and name results into a single verdict. Name hits always go to human review. */
export function verdict(country: { result: ScreeningResult; reason?: string }, matches: Match[]): { result: ScreeningResult; reasons: string[] } {
  const reasons: string[] = [];
  let result: ScreeningResult = "clear";
  if (country.result !== "clear") { result = country.result; reasons.push(country.reason!); }
  if (matches.length) {
    if (result === "clear") result = "review";
    reasons.push(`possible OFAC match: ${matches.map((m) => `${m.entry.name} (${m.entry.program}, ${(m.score * 100).toFixed(0)}%)`).join("; ")}`);
  }
  return { result, reasons };
}
