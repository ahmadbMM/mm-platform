import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { ENTRY_ID, WALLET_ORIGIN, relayStatus } from "@/lib/rating";
import { jsonBody } from "@/lib/capped-body";

// POST /api/wallet-pass {bookingId, groupIds?, lang?}, or {member: true}: the Apple Wallet pass of a booking, the booking app's own (2026-12-20,
// the owner: "make sure even booking cards and apple pass booking cards look exactly the same"). The booking app makes it (its
// /api/wallet-pass, which reads the booking through the token-checked my_bookings, with its party, add-ons and lockers, and
// signs the .pkpass), so the pass a website rider adds is the one the booking app gives, by construction. This route adds the
// rider's id and session token from the HttpOnly account cookie and hands the file back as it came: the pass's bytes with
// their own name, 501 when the booking app is not set up for Apple passes (the button then hides), its refusal otherwise.
// Only this site's pages may call it, and it only ever calls the booking app's own origin (WALLET_ORIGIN), never an address
// from the site's content: the token goes with it. {member: true} asks for the account's member card in place of a booking's pass.
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const NAME = /^[A-Za-z0-9._-]{1,80}\.pkpass$/;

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
    const up = await fetch(`${WALLET_ORIGIN}/api/wallet-pass`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/vnd.apple.pkpass, application/json" },
      body: JSON.stringify({ customerId: acct.id, token: acct.token, ...(member ? { member: true } : { bookingId, groupIds }), ...(lang ? { lang } : {}) }),
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (up.ok && /pkpass/.test(up.headers.get("content-type") ?? "")) {
      // the file's own name when the booking app gives a plain one, else the booking's
      const given = /filename="?([^";]+)"?/.exec(up.headers.get("content-disposition") ?? "")?.[1] ?? "";
      const name = NAME.test(given) ? given : member ? "member.pkpass" : "booking.pkpass";
      return new Response(up.body, {
        status: 200,
        headers: { "content-type": "application/vnd.apple.pkpass", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" },
      });
    }
    // only the outcome travels back: 501 the booking app makes no Apple passes yet, 409 a place staff have not confirmed
    const body = (await up.json().catch(() => null)) as Record<string, unknown> | null;
    return json({ ok: false, ...(body && typeof body.error === "string" ? { error: body.error.slice(0, 120) } : {}) }, up.ok ? 502 : relayStatus(up.status));
  } catch {
    return json({ ok: false, error: "network" }, 502);
  }
}
