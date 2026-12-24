import { rpcServer } from "@/lib/account";
import { sameOrigin } from "@/lib/account-core";
import { sessionOf } from "@/lib/ask-server";
import { withinLimit } from "@/lib/rate-limit";
import { cleanRows, readRowsPage, rowsAsk } from "@/lib/results";
import { jsonBody } from "@/lib/capped-body";

// A big race's rows, a page at a time (the user, 2026-12-08, on the Riyadh Marathon's 29,002 finishers: "this is a major
// race make sure to add sorts on all columns available and to add all filters possible but under a filter button, apply
// this to this race and all races uploaded before are uploading and will be uploaded in the future"; rentals migration
// 20261208230000; the booking app's rider-results.js _rsbFetch). Such a post's rows are in the database, which sorts and
// filters them (result_rows); the board (components/results/ResultsBoard.tsx) asks here.
// POST /api/account/results/rows
//   {rid, k, g, ag, nat, sort, dir, off}  a contest's page: a hundred rows from `off`, filtered and sorted
//   {rid, q, off}                         a search by name or bib, in every contest
//   {rid, ids}                            these rows
//   {ok: true, total, rows} | {ok: false, error: signin | gone | members | contest | invalid | busy | generic}
// Results are for signed-in accounts only: the session stays on the server (the HttpOnly cookie) and goes to the
// database, which checks it and a members-only post's membership. Only this site's pages may post; an account asks 30
// times a minute at most, with its other checks. A row of a country that is never shown leaves without it.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const s = sessionOf(req);
  if (!s) return json({ ok: false, error: "signin" }, 401);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const a = rowsAsk(body);
  if (!a) return json({ ok: false, error: "invalid" }, 400);
  if (!(await withinLimit(req, "account-check", undefined, s.id))) return json({ ok: false, error: "busy" }, 429);
  const r = await rpcServer<unknown>("result_rows", { p_rid: a.rid, p_id: s.id, p_token: s.token, p: a.p });
  if (r.status !== 200) return json({ ok: false, error: "generic" }, 502);
  const page = readRowsPage(r.data);
  if (!page.ok) return json(page, page.error === "signin" ? 401 : 409);
  return json({ ok: true, total: page.total, rows: cleanRows(page.rows) });
}
