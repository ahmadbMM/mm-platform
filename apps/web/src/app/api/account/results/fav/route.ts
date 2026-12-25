import { forVisitor, rpcServer } from "@/lib/account";
import { sameOrigin } from "@/lib/account-core";
import { sessionOf } from "@/lib/ask-server";
import { emAbsent } from "@/lib/emergency";
import { withinLimit } from "@/lib/rate-limit";
import { favAsk, readFav } from "@/lib/results";
import { jsonBody } from "@/lib/capped-body";

// A race as a favourite of the account's (the user, 2026-12-10, the Results rework: the star on a race's row and on the
// top of a race, the Favourites group over the years; rentals migration 20261210220000, result_fav; the booking app's
// rider-results.js).
// POST /api/account/results/fav {rid, on}
//   {ok: true, fav} | {ok: false, error: signin | gone | many | absent | invalid | busy | origin | generic}
//   gone: the post is no longer there to star; many: two hundred favourites already; absent: a database without
//   favourites yet (the page then draws no star).
// The session stays on the server (the HttpOnly cookie). Only this site's pages may post; an account asks 30 times a
// minute at most, with its other saves.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const s = sessionOf(req);
  if (!s) return json({ ok: false, error: "signin" }, 401);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const a = favAsk(body);
  if (!a) return json({ ok: false, error: "invalid" }, 400);
  if (!(await withinLimit(req, "account-save", undefined, s.id))) return json({ ok: false, error: "busy" }, 429);
  const r = await rpcServer<unknown>(...forVisitor(req, "result_fav", { p_id: s.id, p_token: s.token, p_rid: a.rid, p_on: a.on }));
  if (r.status >= 400 && emAbsent(r)) return json({ ok: false, error: "absent" }, 501);
  if (r.status !== 200) return json({ ok: false, error: "generic" }, 502);
  const f = readFav(r.data);
  return json(f, f.ok ? 200 : f.error === "signin" ? 401 : f.error === "generic" ? 502 : 409);
}
