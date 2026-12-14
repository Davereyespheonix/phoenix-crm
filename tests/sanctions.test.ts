import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeName, nameSimilarity, findMatches, checkCountry, verdict } from "../lib/sanctions-match.ts";
import { scoreLead } from "../lib/scoring.ts";

const list = [
  { id: "1", name: "ACME METALS TRADING LLC", type: "Entity", program: "IRAN", source: "SDN" },
  { id: "2", name: "PETROV, Ivan Sergeyevich", type: "Individual", program: "RUSSIA-EO14024", source: "SDN" },
  { id: "3", name: "GOLDEN REFINERY FZE", type: "Entity", program: "SDGT", source: "SDN" },
];

test("normalize strips suffixes and punctuation", () => {
  assert.equal(normalizeName("Acme Metals Trading, L.L.C."), "ACME METALS");
  assert.equal(normalizeName("Société Générale S.A."), "SOCIETE GENERALE");
});

test("exact and reordered names match", () => {
  assert.equal(nameSimilarity("Acme Metals LLC", "ACME METALS TRADING LLC"), 1);
  assert.ok(nameSimilarity("Ivan Sergeyevich Petrov", "PETROV, Ivan Sergeyevich") > 0.95);
});

test("findMatches flags close names and ignores unrelated", () => {
  assert.equal(findMatches("Golden Refinery", list)[0]?.entry.id, "3");
  assert.equal(findMatches("Phoenix Recycling Inc", list).length, 0);
  assert.equal(findMatches("Acme Plastics", list).length, 0);
});

test("country rules", () => {
  assert.equal(checkCountry("Iran").result, "blocked");
  assert.equal(checkCountry("CU").result, "blocked");
  assert.equal(checkCountry("Ukraine", "Donetsk").result, "blocked");
  assert.equal(checkCountry("Russian Federation").result, "review");
  assert.equal(checkCountry("Germany").result, "clear");
});

test("verdict: name hit in clear country goes to review", () => {
  const v = verdict({ result: "clear" }, findMatches("Golden Refinery", list));
  assert.equal(v.result, "review");
  assert.equal(verdict({ result: "clear" }, []).result, "clear");
  assert.equal(verdict({ result: "blocked", reason: "x" }, []).result, "blocked");
});

test("lead score rewards fit, contacts, and penalizes screening", () => {
  const company = { name: "X", industry: "scrap metal recycling", employees: "250", domain: "x.com", materials: "", notes: "" };
  const contacts = [{ title: "Procurement Director", email: "a@x.com", seniority: "director" }];
  const base = scoreLead({ company, contacts, interactions: [], screening: "clear", targetKeywords: ["scrap", "recycling"] });
  assert.ok(base.score >= 60, `score ${base.score}`);
  const rev = scoreLead({ company, contacts, interactions: [], screening: "review", targetKeywords: ["scrap"] });
  assert.ok(rev.score < base.score);
  assert.equal(scoreLead({ company, contacts, interactions: [], screening: "blocked", targetKeywords: [] }).score, 0);
});
