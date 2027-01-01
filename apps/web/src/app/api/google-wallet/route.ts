import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { ENTRY_ID, WALLET_ORIGIN, relayStatus } from "@/lib/rating";
import { jsonBody } from "@/lib/capped-body";

// POST /api/google-wallet {bookingId, groupIds?}, or {member: true}: the booking app makes the Google Wallet pass
// (its own /api/google-wallet, which reads the booking through the token-checked my_bookings and
// signs a save link); this route adds the rider's id and session token from the HttpOnly account
// cookie and hands the answer back as it came - 501 when the booking app is not set up for Google
// Wallet (the button then hides), 409 while a ride staff approve has not confirmed the rider, the
// save link otherwise. Only this site's pages may call it, and it only ever calls the booking app's
// own origin (WALLET_ORIGIN), never an address from the site's content: the token goes with it.
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  // counted per account with its other saves (lib/rate-limit.ts, "account-save"): each pass is a call to the booking app
  if (!(await withinLimit(req, "account-save", undefined, acct.id))) return json({ ok: false, error: "busy" }, 429);
  let bookingId = "", groupIds: string[] = [], lang = "", member = false;
  try {
    const b = (await jsonBody(req)) as { bookingId?: unknown; groupIds?: unknown; lang?: unknown; member?: unknown };
    // the page's language: the booking app makes the pass in it, or in English where it does not speak it (2026-12-09)
    lang = typeof b.lang === "string" && /^[a-z]{2}$/.test(b.lang) ? b.lang : "";
    member = b.member === true; // the account's member card (2027-01-01), not a booking's
    bookingId = typeof b.bookingId === "string" ? b.bookingId : "";
    groupIds = Array.isArray(b.groupIds) ? b.groupIds.filter((x): x is string => typeof x === "string" && ENTRY_ID.test(x)).slice(0, 50) : [];
  } catch { /* empty body */ }
  if (!member && !ENTRY_ID.test(bookingId)) return json({ ok: false, error: "invalid" }, 400);
  try {
    const up = await fetch(`${WALLET_ORIGIN}/api/google-wallet`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ customerId: acct.id, token: acct.token, ...(member ? { member: true } : { bookingId, groupIds }), ...(lang ? { lang } : {}) }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const body = (await up.json().catch(() => null)) as Record<string, unknown> | null;
    // only what the button needs travels back: the outcome and the save link
    const url = body && typeof body.url === "string" && /^https:\/\/pay\.google\.com\//.test(body.url) ? body.url : undefined;
    return json({ ok: up.ok && body?.ok === true && !!url, ...(url ? { url } : {}), ...(body && typeof body.error === "string" ? { error: body.error } : {}) }, relayStatus(up.status));
  } catch {
    return json({ ok: false, error: "network" }, 502);
  }
}

// GET /api/google-wallet?ready: whether the booking app can make a pass at all (2026-10-24). The button
// asks it once per page and is drawn only on yes. Nothing personal travels, so no cookie or origin check.
export async function GET(req: Request) {
  if (!new URL(req.url).searchParams.has("ready")) return json({ ok: false, error: "POST a booking" }, 405);
  try {
    const up = await fetch(`${WALLET_ORIGIN}/api/google-wallet?ready`, { headers: { accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    return json({ ok: up.ok }, up.ok ? 200 : up.status === 501 ? 501 : 502);
  } catch {
    return json({ ok: false, error: "network" }, 502);
  }
}
