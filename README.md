# Phoenix CRM

A CRM for suppliers and generators that runs on Vercel and stores everything in a Google Sheet.

- **CRM**: companies (suppliers / generators), contacts, interactions, deals, lead scoring, pipeline stages.
- **Discovery**: searches Apollo for companies and decision-makers and writes them to the sheet.
- **Outreach drafting**: Claude drafts a personalized email in one of six languages. A person edits and approves; approval creates a Gmail draft or adds the contact to an Apollo sequence. The app never sends email.
- **Sanctions pre-screening**: every company and contact is checked against the public OFAC SDN and Consolidated lists and a sanctioned-country list. Every check is logged in the `Screening` tab.
- **Weekly run**: a Vercel Cron job (Mondays 13:00 UTC) finds, enriches, screens, scores and drafts.

> Sanctions screening here is a first filter, not a replacement for trade counsel. "Clear" means this tool found no match.

## Deploy

1. Push this folder to a GitHub repository and import it at vercel.com/new (framework: Next.js, no settings to change).
2. **Google Sheet access**: in Google Cloud, create a project, enable the *Google Sheets API*, create a *service account* and download its JSON key. Share the sheet with the service account's email as **Editor**. Put the JSON (one line) in `GOOGLE_SERVICE_ACCOUNT_JSON`.
3. Add the environment variables from `.env.example` in Vercel (Project > Settings > Environment Variables), then redeploy.
4. Open the site. The browser asks for a password: any username, and `APP_PASSWORD`.

The dashboard lists anything still unconfigured. Each feature works as soon as its own keys are present; the CRM and screening need only the sheet.

### Gmail drafts
- Workspace: enable the Gmail API, give the service account domain-wide delegation for scope `https://www.googleapis.com/auth/gmail.compose`, set `GMAIL_IMPERSONATE` to the mailbox.
- Or set `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` from an OAuth client with the same scope.

### Weekly run
`vercel.json` schedules `/api/cron/weekly`. Set `CRON_SECRET`; Vercel sends it automatically. "Run now" on the dashboard does the same thing by hand. Runs are logged in the `Runs` tab. Functions run up to 300 s, so keep `RUN_MAX_NEW_COMPANIES` modest (10 is the default).

## How it decides

- **Lead score** (`lib/scoring.ts`): keyword fit, size, website, contact with email, seniority, recent activity; minus 30 for a screening "review"; 0 if blocked. The company page shows the reasons.
- **Screening** (`lib/sanctions-match.ts`, `lib/ofac.ts`): Cuba, Iran, North Korea and the Crimea/Donetsk/Luhansk regions are **blocked**. Countries under major programs (Russia, Belarus, Venezuela, Syria, ...) and any name within 90% similarity of an OFAC name or alias go to **review**. Outreach can only be drafted or approved for leads marked **clear**. If the OFAC list cannot be downloaded, leads are marked review, never clear. Review the country lists with counsel.
- **Language** (`lib/config.ts`): picked from the country, editable per company.

## The sheet
Tabs: `Companies`, `Contacts`, `Interactions`, `Deals`, `Screening`, `Outreach`, `Runs`. Row 1 holds the column names in `lib/schema.ts`; do not rename or reorder columns. Editing cell values by hand is fine.

## Develop
```bash
npm install
npm run dev
npm test
```
