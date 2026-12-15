import { NextResponse, type NextRequest } from "next/server";

// Password gate for the whole app (HTTP Basic). The cron route checks CRON_SECRET itself.
export const config = { matcher: ["/((?!api/cron|_next/static|_next/image|favicon.ico|logo.svg).*)"] };

export function middleware(req: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) {
    // Fail closed in production: never serve CRM data without a password set.
    if (process.env.NODE_ENV === "production") {
      return new NextResponse("Set APP_PASSWORD in the Vercel project settings, then redeploy.", { status: 503 });
    }
    return NextResponse.next();
  }
  const header = req.headers.get("authorization") || "";
  if (header.startsWith("Basic ")) {
    const decoded = atob(header.slice(6));
    if (decoded.slice(decoded.indexOf(":") + 1) === password) return NextResponse.next();
  }
  return new NextResponse("Authentication required", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Phoenix CRM"' } });
}
