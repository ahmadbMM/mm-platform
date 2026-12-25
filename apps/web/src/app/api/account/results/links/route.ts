import { forVisitor, rpcServer } from "@/lib/account";
import { sameOrigin } from "@/lib/account-core";
import { sessionOf } from "@/lib/ask-server";
import { withinLimit } from "@/lib/rate-limit";
import { linkAsk, readClaim } from "@/lib/results";
import { jsonBody } from "@/lib/capped-body";

// Race results linked to the account (the user, 2026-12-06: "add a way to link each account with he's/she's ranking and
// record from the list ... people can see their rankings and previous participations from their account page"; rentals
// migration 20261207003000; the booking app's rider-results.js _rsbClaim, _rsmCancel, _rsfLinked):
// POST /api/account/results/links
//   {do: "claim", rid, row, legs}  "This is me" on a finisher's row (a relay's with the rider's legs): result_claim, which
//        waits for staff. {ok: true, status, link} | {ok: false, error: signin | gone | members | legs | taken | declined |
//        limit | one | generic}.
//   {do: "cancel", link}  takes back an ask staff have not decided (result_claim_cancel). {ok: true} | {ok: false, error}.
//   {do: "seen", link}    the linked result's pop-up was shown: never again (result_link_seen). {ok: true} | {ok: false, error}.
// The session stays on the server (the HttpOnly cookie). Only this site's pages may post; a connection asks 30 times a
// minute at most, with the account's other saves.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const s = sessionOf(req);
  if (!s) return json({ ok: false, error: "signin" }, 401);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const a = linkAsk(body);
  if (!a) return json({ ok: false, error: "invalid" }, 400);
  if (!(await withinLimit(req, "account-save", undefined, s.id))) return json({ ok: false, error: "busy" }, 429);
  const who = { p_id: s.id, p_token: s.token };
  if (a.do === "claim") {
    const r = await rpcServer<unknown>(...forVisitor(req, "result_claim", { ...who, p_rid: a.rid, p_row: a.row, p_legs: a.legs }));
    if (r.status !== 200) return json({ ok: false, error: "generic" }, 502);
    const c = readClaim(r.data);
    return json(c, c.ok ? 200 : c.error === "signin" ? 401 : 409);
  }
  const r = await rpcServer<unknown>(...forVisitor(req, a.do === "cancel" ? "result_claim_cancel" : "result_link_seen", { ...who, p_link: a.link }));
  if (r.status !== 200) return json({ ok: false, error: "generic" }, 502);
  const ok = !!r.data && typeof r.data === "object" && (r.data as { ok?: unknown }).ok === true;
  return ok ? json({ ok: true }) : json({ ok: false, error: "signin" }, 401);
}
