const list = (v: string | undefined, d: string[]) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : d);

// The six outreach languages. Change with OUTREACH_LANGUAGES="English,Spanish,...".
export const LANGUAGES = list(process.env.OUTREACH_LANGUAGES, ["English", "Spanish", "Portuguese", "French", "German", "Chinese"]);

const COUNTRY_LANGUAGE: Record<string, string> = {
  Spanish: "mexico,spain,argentina,colombia,chile,peru,ecuador,guatemala,bolivia,dominican republic,honduras,paraguay,el salvador,costa rica,panama,uruguay",
  Portuguese: "brazil,portugal,angola,mozambique",
  French: "france,belgium,senegal,ivory coast,côte d'ivoire,cameroon,morocco,tunisia,algeria,luxembourg,haiti",
  German: "germany,austria,switzerland",
  Chinese: "china,taiwan,hong kong",
  Italian: "italy", Japanese: "japan", Korean: "south korea", Turkish: "turkey,türkiye", Arabic: "united arab emirates,saudi arabia,egypt,qatar,kuwait,jordan,oman,bahrain",
};

export function languageFor(country: string): string {
  const c = (country || "").toLowerCase().trim();
  for (const lang of LANGUAGES) {
    if ((COUNTRY_LANGUAGE[lang] || "").split(",").includes(c)) return lang;
  }
  return LANGUAGES[0];
}

export const config = {
  companyName: process.env.COMPANY_NAME || "Phoenix Refining",
  companyPitch: process.env.COMPANY_PITCH || "We buy and refine platinum group metals: rhodium, iridium and ruthenium, including rhodium dore bars and plating solutions. Materials are evaluated on arrival, followed by a report, a quote and prompt payment.",
  senderName: process.env.SENDER_NAME || "",
  senderTitle: process.env.SENDER_TITLE || "",
  supplierKeywords: list(process.env.DISCOVERY_SUPPLIER_KEYWORDS, ["precious metal recycling", "pgm", "rhodium", "iridium", "ruthenium"]),
  generatorKeywords: list(process.env.DISCOVERY_GENERATOR_KEYWORDS, ["electroplating", "rhodium plating", "catalyst", "spark plugs", "crucibles"]),
  locations: list(process.env.DISCOVERY_LOCATIONS, []),
  titles: list(process.env.DISCOVERY_TITLES, ["owner", "ceo", "general manager", "procurement", "purchasing", "operations", "plant manager", "environmental", "sustainability"]),
  maxNewPerRun: parseInt(process.env.RUN_MAX_NEW_COMPANIES || "10", 10),
  contactsPerCompany: parseInt(process.env.RUN_CONTACTS_PER_COMPANY || "2", 10),
  revealEmails: process.env.APOLLO_REVEAL_EMAILS !== "false",
  minScoreToDraft: parseInt(process.env.RUN_MIN_SCORE_TO_DRAFT || "40", 10),
};

export function configStatus() {
  const e = process.env;
  return {
    sheet: !!(e.GOOGLE_SHEET_ID && ((e.NODE_ENV !== "production" && e.SHEETS_MOCK_URL) || e.GOOGLE_SERVICE_ACCOUNT_JSON || (e.GOOGLE_SERVICE_ACCOUNT_EMAIL && e.GOOGLE_PRIVATE_KEY))),
    apollo: !!e.APOLLO_API_KEY,
    claude: !!e.ANTHROPIC_API_KEY,
    gmail: !!(e.GMAIL_IMPERSONATE || (e.GMAIL_CLIENT_ID && e.GMAIL_CLIENT_SECRET && e.GMAIL_REFRESH_TOKEN)),
    apolloSequence: !!(e.APOLLO_SEQUENCE_ID && e.APOLLO_EMAIL_ACCOUNT_ID),
    cron: !!e.CRON_SECRET,
    password: !!e.APP_PASSWORD,
  };
}
