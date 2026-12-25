import { forVisitor, rpcServer } from "@/lib/account";
import { sameOrigin } from "@/lib/account-core";
import { sessionOf } from "@/lib/ask-server";
import { emAbsent } from "@/lib/emergency";
import { withinLimit } from "@/lib/rate-limit";
import { readPopup, refusalOf, seenId } from "@/lib/results";
import { jsonBody } from "@/lib/capped-body";
import { raceSeen, readRaceNews } from "@/lib/race-news";
import { raceShow } from "@/lib/race-news-server";
import { storeKey } from "@/lib/badge-cheer";
import { asLocale } from "@/lib/content-core";
import { crossSiteRead } from "@/lib/cross-site";

// Race results' pop-up (components/account/ResultsPopupLoader.tsx; the booking app's rider-results.js, rentals migration
// 20261201130000): the newest post meant to pop up, published in the last 14 days, that the signed-in account has not
// seen in the app or here.
// Since card 53 (rentals 20261227180000; lib/race-news.ts) customer_race_news is asked first: {signedIn: true, race: null |
//      what to show, dot, who}, one pop-up for those who raced and a dot on Results for the rest; POST {seen: {rids, links,
//      medals, tab}} remembers on the account what was shown (customer_race_seen). A database without it answers as before:
// GET  /api/account/results  {signedIn: false} | {signedIn: true, item: null | post, linked: null | result}: results_popup,
//      the post whole as the database gives it (its text, places and photo), and the newest result staff linked to the
//      account that it has not been shown (rentals 20261207003000; /api/account/results/links marks it seen); {ok: false}
//      (502) when the database did not answer.
// POST /api/account/results {id}  marks the post seen for the account the moment it shows (result_seen): {ok: true} |
//      {ok: false, error}.
// The session stays on the server (the HttpOnly cookie). Only this site's pages may post; a connection asks 30 times a
// minute at most, with the other pop-ups' checks.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function GET(req: Request) {
  const foreign = crossSiteRead(req);
  if (foreign) return foreign;
  const s = sessionOf(req);
  if (!s) return json({ signedIn: false });
  if (!(await withinLimit(req, "account-check", undefined, s.id))) return json({ ok: false, error: "busy" }, 429);
  const news = await rpcServer<unknown>("customer_race_news", { p_id: s.id, p_token: s.token });
  if (!(news.status >= 400 && emAbsent(news))) {
    const n = news.status === 200 ? readRaceNews(news.data) : null;
    if (!n) return refusalOf(news.data) === "signin" ? json({ signedIn: false }) : json({ ok: false, error: "generic" }, 502);
    const race = n.race && (await raceShow(n.race, s, asLocale(new URL(req.url).searchParams.get("locale") || "en")));
    return json({ signedIn: true, race, dot: n.dot, who: storeKey(s.id) });
  }
  const r = await rpcServer<unknown>("results_popup", { p_id: s.id, p_token: s.token });
  if (r.status >= 400 && emAbsent(r)) return json({ signedIn: true, item: null }); // a database without results yet
  if (r.status !== 200) return json({ ok: false, error: "generic" }, 502);
  const p = readPopup(r.data);
  if (!p) return refusalOf(r.data) === "signin" ? json({ signedIn: false }) : json({ ok: false, error: "generic" }, 502);
  // as the database wrote them (the browser reads them with the same readers), once each is known to be one
  const d = r.data as { item?: unknown; linked?: unknown };
  return json({ signedIn: true, item: p.item ? d.item : null, linked: p.linked ? d.linked : null });
}

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const s = sessionOf(req);
  if (!s) return json({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "account-check", undefined, s.id))) return json({ ok: false, error: "busy" }, 429);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const shown = raceSeen(body);
  if (shown) {
    const r = await rpcServer<unknown>(...forVisitor(req, "customer_race_seen", { p_id: s.id, p_token: s.token, ...shown }));
    const ok = r.status === 200 && !!r.data && typeof r.data === "object" && (r.data as { ok?: unknown }).ok === true;
    return ok ? json({ ok: true }) : json({ ok: false, error: "generic" }, 502);
  }
  const id = seenId(body);
  if (id === null) return json({ ok: false, error: "invalid" }, 400);
  const r = await rpcServer<unknown>(...forVisitor(req, "result_seen", { p_id: s.id, p_token: s.token, p_rid: id }));
  if (r.status !== 200) return json({ ok: false, error: "generic" }, 502);
  const ok = !!r.data && typeof r.data === "object" && (r.data as { ok?: unknown }).ok === true;
  return ok ? json({ ok: true }) : json({ ok: false, error: refusalOf(r.data) }, refusalOf(r.data) === "signin" ? 401 : 409);
}
