import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config";
import type { Row } from "./schema";

const SCHEMA = {
  type: "object",
  properties: { subject: { type: "string" }, body: { type: "string" } },
  required: ["subject", "body"],
  additionalProperties: false,
} as const;

export interface Draft { subject: string; body: string }

/** Draft one personalized first-touch email in the given language. A person approves it before anything is staged. */
export async function draftEmail(company: Row, contact: Row, language: string): Promise<Draft> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set.");
  const client = new Anthropic();

  const system = [
    `You write first-touch B2B outreach emails for ${config.companyName}.`,
    config.companyPitch ? `About us: ${config.companyPitch}` : "",
    `The recipient is a ${company.type === "Generator" ? "generator: a company whose operations produce material we could buy or process" : "supplier: a company that collects or trades material we could buy"}.`,
    "The email is read by a busy decision-maker who has never heard of us, so it has to earn a reply in a few sentences: say why we are writing to them specifically, what we offer, and ask one easy question.",
    "Use only facts given below. Do not invent prices, volumes, certifications, mutual contacts, or details about the recipient. If a detail is missing, write around it.",
    `Write the whole email, subject included, in natural business ${language} as a native speaker would, with the greeting and sign-off conventions of that language. Plain text, under 130 words, no placeholders in brackets.`,
    `Sign off as ${config.senderName || "the sender"}${config.senderTitle ? `, ${config.senderTitle}` : ""}, ${config.companyName}.`,
  ].filter(Boolean).join("\n");

  const facts = {
    recipient: { first_name: contact.first_name, last_name: contact.last_name, title: contact.title },
    company: { name: company.name, type: company.type, country: company.country, industry: company.industry, materials: company.materials, website: company.domain },
  };

  const response = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
    system,
    messages: [{ role: "user", content: `Draft the email for this lead:\n${JSON.stringify(facts, null, 2)}` }],
  });

  if (response.stop_reason === "refusal") throw new Error("The model declined to draft this email.");
  if (response.stop_reason === "max_tokens") throw new Error("Draft was cut off before finishing.");
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  const parsed = JSON.parse(text) as Draft;
  if (!parsed.subject || !parsed.body) throw new Error("Draft came back empty.");
  return parsed;
}
