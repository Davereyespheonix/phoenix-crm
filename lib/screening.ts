import { loadOfacList } from "./ofac";
import { checkCountry, findMatches, verdict } from "./sanctions-match";
import type { Row, ScreeningResult } from "./schema";

export interface ScreenInput { entity_type: "company" | "contact" | "adhoc"; entity_id: string; name: string; country: string; location?: string }
export interface ScreenOutput { result: ScreeningResult; log: Row }

/**
 * Screen names against OFAC + country rules. Fails closed: if the list cannot
 * be loaded, every entity is marked "review" so nothing is treated as cleared.
 */
export async function screenEntities(inputs: ScreenInput[]): Promise<ScreenOutput[]> {
  let list: Awaited<ReturnType<typeof loadOfacList>> | null = null;
  let loadError = "";
  try { list = await loadOfacList(); } catch (e) { loadError = (e as Error).message; }

  return inputs.map((inp) => {
    const country = checkCountry(inp.country, inp.location);
    let result: ScreeningResult, reasons: string[], matches = "";
    if (!list) {
      result = country.result === "blocked" ? "blocked" : "review";
      reasons = [...(country.reason ? [country.reason] : []), `OFAC list unavailable, name not checked: ${loadError}`];
    } else {
      const m = findMatches(inp.name, list.list);
      ({ result, reasons } = verdict(country, m));
      matches = m.map((x) => `${x.entry.name} [${x.entry.source} #${x.entry.id}, ${x.entry.program}] ${(x.score * 100).toFixed(0)}%`).join(" | ");
      if (!inp.country && result === "clear") reasons.push("note: no country on file, country rules not applied");
    }
    return {
      result,
      log: {
        entity_type: inp.entity_type, entity_id: inp.entity_id, name: inp.name, country: inp.country,
        result, reasons: reasons.join("; "), matches, list_source: list?.note ?? "unavailable",
      },
    };
  });
}

export function worst(results: ScreeningResult[]): ScreeningResult {
  return results.includes("blocked") ? "blocked" : results.includes("review") ? "review" : "clear";
}
