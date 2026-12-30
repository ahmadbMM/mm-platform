import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { readBookings, rpcServer } from "@/lib/account";
import { cookieValue } from "@/lib/live";
import { cleanBf, cleanRating, withBf } from "@/lib/rating";
import { isLowRating } from "@/lib/care";
import { asLocale, resolvePage } from "@/lib/content";
import { siteSchema } from "@/content/pages/site";
import { BOOKING_URL } from "@/lib/links";
import { safetyAfterRating, safetyHref } from "@/lib/safety-feedback";
import { bizOf } from "@/lib/biz";
import { loadSiteContent } from "@/lib/site";
import { withinLimit } from "@/lib/rate-limit";
import { jsonBody } from "@/lib/capped-body";

// POST /api/account/rate {entryId, form, s, why, skipBf?, note?, causes?, gotBooked?, secs?}: a rider rates a completed booking,
// as the booking app's own post-ride rating does (lib/rating.ts cleanRating), through
// customer_booking_update with the account cookie's id and token (the function checks the token
// and that the booking is the rider's own, and cleans rating_detail again). Only this site's pages
// may call it. After a low rating with "Bike problem" ticked the answer carries `safety`, the address of the booking app's
// safety form for this ride (in the page's language, `locale`), while the database says it can be sent (safety_mine).
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/** What a "no" from the database means: a session that has ended (customer_profile has no row for its token: the form
 *  keeps what was typed and says to sign in again), or a booking that cannot be rated. */
const refusedOrOut = async (acct: { id: string; token: string }) => {
  const p = await rpcServer<unknown>("customer_profile", { p_id: acct.id, p_token: acct.token });
  if (p.status === 0 || p.status >= 500) return json({ ok: false, error: "generic" }, 502);
  return Array.isArray(p.data) && !p.data.length ? json({ ok: false, error: "signin" }, 401) : json({ ok: false, error: "refused" }, 409);
};

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "account-save", undefined, acct.id))) return json({ ok: false, error: "busy" }, 429);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  // A rating at all (no reason asked of any score yet), before the site's content is read; then
  // checked again with the booking app's rg_low: a score at or under it needs its reason (Settings >
  // Business, lib/biz.ts).
  // The restaurant alone (part "bf", 2026-12-15), put beside the ride's answers already stored: those are read back here,
  // never taken from the page.
  if ((body as { part?: unknown } | null)?.part === "bf") {
    const ans = cleanBf(body, 0) && cleanBf(body, bizOf(await loadSiteContent()).rgLow);
    if (!ans) return json({ ok: false, error: "invalid" }, 400);
    const mine = await readBookings(acct);
    if (!mine) return json({ ok: false, error: "generic" }, 502);
    const detail = withBf(mine.find((x) => x.id === ans.entryId)?.rating_detail, ans.bf);
    if (!detail) return refusedOrOut(acct);
    const w = await rpcServer<unknown>("customer_booking_update", { p_id: acct.id, p_token: acct.token, p_entry_id: ans.entryId, p_patch: { rating_detail: detail } });
    if (w.status === 0 || w.status >= 500) return json({ ok: false, error: "generic" }, 502);
    if (w.status >= 400) return json({ ok: false, error: "refused" }, 409);
    return w.data === false ? refusedOrOut(acct) : json({ ok: true });
  }
  if (!cleanRating(body, 0)) return json({ ok: false, error: "invalid" }, 400);
  // Care (2026-12-03): what went wrong is kept under a score at or under care_low, as the booking app keeps it
  const content = await loadSiteContent(), biz = bizOf(content);
  const rating = cleanRating(body, biz.rgLow, biz.careLow);
  if (!rating) return json({ ok: false, error: "invalid" }, 400);
  const r = await rpcServer<unknown>("customer_booking_update", { p_id: acct.id, p_token: acct.token, p_entry_id: rating.entryId, p_patch: rating.patch });
  if (r.status === 0 || r.status >= 500) return json({ ok: false, error: "generic" }, 502);
  // The database's own refusals of a booking change (rentals, 2026-10-05), said as such: a waiver
  // older than the ride's (the page is out of date) and a paid booking moved to another fare.
  if (/WAIVER_OUTDATED/.test(r.message)) return json({ ok: false, error: "outdated" }, 409);
  if (/PAID_MOVE/.test(r.message)) return json({ ok: false, error: "paid_move" }, 409);
  if (r.status >= 400) return json({ ok: false, error: /denied|token|FORBIDDEN/i.test(r.message) ? "signin" : "refused" }, r.status === 401 || r.status === 403 ? 401 : 400);
  if (r.data === false) return refusedOrOut(acct);
  const d = rating.patch.rating_detail;
  if (!d?.causes?.includes("bike_fault") || !isLowRating(d.form, d.s, biz.careLow)) return json({ ok: true });
  // the rating is in: the form is offered or not, and never holds the thank-you longer than three seconds
  const entry = safetyAfterRating((await rpcServer<unknown>("safety_mine", { p_id: acct.id, p_token: acct.token }, 3000)).data, rating.entryId);
  if (!entry) return json({ ok: true });
  const locale = asLocale(String((body as { locale?: unknown }).locale ?? ""));
  return json({ ok: true, safety: safetyHref(entry, String(resolvePage(siteSchema, content, locale).links?.booking || BOOKING_URL), locale) });
}
