import type { ListEntry } from "./sanctions-match";

// Public OFAC downloads. SDN = Specially Designated Nationals; CONS = the
// consolidated non-SDN lists (SSI, FSE, etc). Override with env if OFAC moves them.
const BASE = process.env.OFAC_BASE_URL || "https://www.treasury.gov/ofac/downloads";
const FILES = [
  { url: `${BASE}/sdn.csv`, source: "SDN", kind: "prim" },
  { url: `${BASE}/alt.csv`, source: "SDN", kind: "alt" },
  { url: `${BASE}/consolidated/cons_prim.csv`, source: "Consolidated", kind: "prim" },
  { url: `${BASE}/consolidated/cons_alt.csv`, source: "Consolidated", kind: "alt" },
] as const;

const TTL = 12 * 60 * 60 * 1000;
let cache: { at: number; list: ListEntry[]; publishedNote: string } | null = null;

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell.trim()); cell = ""; }
    else if (ch === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r" && ch !== "\u001a") cell += ch;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.length > 1);
}

const nul = (s: string | undefined) => (!s || s === "-0-" ? "" : s);

/** Build list entries from the primary file and its alias file. */
export function buildEntries(prim: string[][], alt: string[][], source: string): ListEntry[] {
  const out: ListEntry[] = [];
  const meta = new Map<string, { type: string; program: string }>();
  for (const r of prim) {
    // ent_num, SDN_Name, SDN_Type, Program, ...
    const id = r[0], name = nul(r[1]);
    if (!name) continue;
    const m = { type: nul(r[2]) || "entity", program: nul(r[3]) };
    meta.set(id, m);
    out.push({ id, name, ...m, source });
  }
  for (const r of alt) {
    // ent_num, alt_num, alt_type, alt_name, alt_remarks
    const m = meta.get(r[0]);
    const name = nul(r[3]);
    if (m && name) out.push({ id: r[0], name, ...m, source: `${source} (alias)` });
  }
  return out;
}

export async function loadOfacList(): Promise<{ list: ListEntry[]; note: string }> {
  if (cache && Date.now() - cache.at < TTL) return { list: cache.list, note: cache.publishedNote };
  const texts = await Promise.all(FILES.map(async (f) => {
    const res = await fetch(f.url, { cache: "no-store", redirect: "follow" });
    if (!res.ok) throw new Error(`OFAC download failed (${res.status}) for ${f.url}`);
    return parseCsv(await res.text());
  }));
  const list = [
    ...buildEntries(texts[0], texts[1], "SDN"),
    ...buildEntries(texts[2], texts[3], "Consolidated"),
  ];
  if (list.length < 1000) throw new Error(`OFAC list looks incomplete (${list.length} entries); refusing to screen against it.`);
  const note = `OFAC SDN + Consolidated, ${list.length} names, fetched ${new Date().toISOString()}`;
  cache = { at: Date.now(), list, publishedNote: note };
  return { list, note };
}
