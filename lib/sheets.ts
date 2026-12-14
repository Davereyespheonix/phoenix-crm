import { JWT } from "google-auth-library";
import { TABS, type Row, type Tab } from "./schema";

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";

let client: JWT | null = null;

function getClient(): JWT {
  if (client) return client;
  let email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  let key = process.env.GOOGLE_PRIVATE_KEY;
  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    const json = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
    email = json.client_email;
    key = json.private_key;
  }
  if (!email || !key) {
    throw new Error("Google credentials missing: set GOOGLE_SERVICE_ACCOUNT_JSON (or GOOGLE_SERVICE_ACCOUNT_EMAIL + GOOGLE_PRIVATE_KEY).");
  }
  client = new JWT({
    email,
    key: key.replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  return client;
}

function sheetId(): string {
  const id = process.env.GOOGLE_SHEET_ID;
  if (!id) throw new Error("GOOGLE_SHEET_ID is not set.");
  return id;
}

async function call<T>(path: string, method: "GET" | "POST" | "PUT" = "GET", data?: unknown): Promise<T> {
  // Local testing only: point at a mock Sheets server. Ignored in production builds.
  const mock = process.env.NODE_ENV !== "production" ? process.env.SHEETS_MOCK_URL : undefined;
  if (mock) {
    const r = await fetch(`${mock}/${sheetId()}${path}`, { method, body: data ? JSON.stringify(data) : undefined, cache: "no-store" });
    if (!r.ok) throw new Error(`mock sheets ${r.status}`);
    return r.json() as Promise<T>;
  }
  const res = await getClient().request<T>({ url: `${SHEETS}/${sheetId()}${path}`, method, data });
  return res.data;
}

const enc = encodeURIComponent;

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
}

/** Read every row of a tab as objects keyed by header. */
export async function getRows(tab: Tab): Promise<Row[]> {
  const data = await call<{ values?: string[][] }>(`/values/${enc(tab)}?majorDimension=ROWS`);
  const values = data.values ?? [];
  if (values.length === 0) return [];
  const headers = values[0];
  return values.slice(1)
    .filter((r) => r.some((c) => c !== ""))
    .map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ""])));
}

export async function getRow(tab: Tab, id: string): Promise<Row | undefined> {
  return (await getRows(tab)).find((r) => r.id === id);
}

function toValues(tab: Tab, row: Row): string[] {
  return TABS[tab].map((h) => row[h] ?? "");
}

/** Append rows. Missing ids and timestamps are filled in. Returns the stored rows. */
export async function insertRows(tab: Tab, rows: Row[], idPrefix: string): Promise<Row[]> {
  if (rows.length === 0) return [];
  const now = new Date().toISOString();
  const full = rows.map((r) => ({ ...r, id: r.id || newId(idPrefix), created_at: r.created_at || now, updated_at: now }));
  await call(`/values/${enc(tab)}!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, "POST", {
    values: full.map((r) => toValues(tab, r)),
  });
  return full;
}

export async function insertRow(tab: Tab, row: Row, idPrefix: string): Promise<Row> {
  return (await insertRows(tab, [row], idPrefix))[0];
}

function colLetter(n: number): string {
  let s = "";
  for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** Patch a row by id. Reads the id column to find the row number. */
export async function updateRow(tab: Tab, id: string, patch: Row): Promise<Row> {
  const data = await call<{ values?: string[][] }>(`/values/${enc(tab)}?majorDimension=ROWS`);
  const values = data.values ?? [];
  const headers = values[0] ?? [...TABS[tab]];
  const idx = values.findIndex((r, i) => i > 0 && r[0] === id);
  if (idx < 0) throw new Error(`${tab} row ${id} not found`);
  const current: Row = Object.fromEntries(headers.map((h, i) => [h, values[idx][i] ?? ""]));
  const next: Row = { ...current, ...patch, id, updated_at: new Date().toISOString() };
  const rowNum = idx + 1;
  const last = colLetter(TABS[tab].length - 1);
  await call(`/values/${enc(`${tab}!A${rowNum}:${last}${rowNum}`)}?valueInputOption=RAW`, "PUT", {
    values: [toValues(tab, next)],
  });
  return next;
}
