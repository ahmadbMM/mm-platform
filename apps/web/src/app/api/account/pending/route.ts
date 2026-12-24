import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { readBookings } from "@/lib/account";
import { cookieValue } from "@/lib/live";
import { pendingAny } from "@/lib/pending-any";
import { withinLimit } from "@/lib/rate-limit";
import { riyadhClock } from "@/lib/workshop-days";

// GET /api/account/pending: which of the pop-ups every page asks for could have something waiting for the signed-in
// account - a waiver, an agreement to share, the club question, a race registration, a rating (lib/pending-any.ts) -
// from ONE read of the account's bookings (my_bookings), where each pop-up's own route read them again (full review
// 2026-12-24: five downloads of the whole history on a page with nothing owed). The loaders ask this first
// (components/account/pending-any.ts) and go on to their own route (pending-waiver, pending-share, pending-club,
// pending-race-reg, pending-rating) only for a pop-up that says true. Signed out it answers from the cookie alone,
// as they do. Bookings that could not be read give no answer (502), so each pop-up asks for itself as before. A
// connection asks 30 times a minute at most (lib/rate-limit.ts).
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function GET(req: Request) {
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ signedIn: false });
  if (!(await withinLimit(req, "account-check", undefined, acct.id))) return json({ error: "busy" }, 429);
  const rows = await readBookings(acct);
  if (!rows) return json({ error: "generic" }, 502);
  return json({ signedIn: true, any: pendingAny(rows, riyadhClock(new Date()).slice(0, 10), acct.id) });
}
