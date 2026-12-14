import { JWT, OAuth2Client } from "google-auth-library";

const SCOPE = "https://www.googleapis.com/auth/gmail.compose";

// Two ways to authorize:
//  1. GMAIL_IMPERSONATE=user@yourdomain  -> service account with domain-wide delegation (Workspace).
//  2. GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET / GMAIL_REFRESH_TOKEN -> OAuth of a single mailbox.
function authClient(): JWT | OAuth2Client {
  const subject = process.env.GMAIL_IMPERSONATE;
  if (subject) {
    let email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL, key = process.env.GOOGLE_PRIVATE_KEY;
    if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
      const j = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
      email = j.client_email; key = j.private_key;
    }
    return new JWT({ email, key: key?.replace(/\\n/g, "\n"), scopes: [SCOPE], subject });
  }
  const { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN } = process.env;
  if (!GMAIL_CLIENT_ID || !GMAIL_CLIENT_SECRET || !GMAIL_REFRESH_TOKEN) {
    throw new Error("Gmail is not configured: set GMAIL_IMPERSONATE, or GMAIL_CLIENT_ID + GMAIL_CLIENT_SECRET + GMAIL_REFRESH_TOKEN.");
  }
  const c = new OAuth2Client(GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET);
  c.setCredentials({ refresh_token: GMAIL_REFRESH_TOKEN });
  return c;
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");

/** Create a draft in Gmail. Nothing is sent; a person reviews and sends it from Gmail. */
export async function createGmailDraft(msg: { to: string; subject: string; body: string }): Promise<string> {
  if (/[\r\n]/.test(msg.to) || /[\r\n]/.test(msg.subject)) throw new Error("Invalid header value.");
  const mime = [
    `To: ${msg.to}`,
    `Subject: =?UTF-8?B?${b64(msg.subject)}?=`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64(msg.body).replace(/(.{76})/g, "$1\r\n"),
  ].join("\r\n");
  const raw = Buffer.from(mime, "utf8").toString("base64url");
  const res = await authClient().request<{ id: string }>({
    url: "https://gmail.googleapis.com/gmail/v1/users/me/drafts",
    method: "POST",
    data: { message: { raw } },
  });
  return res.data.id;
}
