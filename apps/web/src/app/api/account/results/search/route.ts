import { rpcServer } from "@/lib/account";
import { sameOrigin } from "@/lib/account-core";
import { sessionOf } from "@/lib/ask-server";
import { emAbsent } from "@/lib/emergency";
import { withinLimit } from "@/lib/rate-limit";
import { readSearch, searchText } from "@/lib/results";
import { jsonBody } from "@/lib/capped-body";

// The master search's finishers (the user, 2026-12-10, the Results rework: "make all results searchable by a master
// search"; rentals migration 20261210220000, results_search; the booking app's rider-results.js): a name, a team or a bib
// in every race the account may read, the newest race first.
// POST /api/account/results/search {q}
//   {ok: true, rows: [{rid, title, title_ar, event, event_ar, date, row, k, kn, kn_ar, pos, b, n, t}], more}
//   | {ok: false, error: signin | short | absent | busy | origin | generic}
//   rows as the database writes them (lib/results.ts readSearch reads them, here and in the page), forty at most; more:
//   there are others (never how many: no count of people). short: fewer than two letters and not a bib. absent: a database
//   without the search yet (the page then has no Finishers).
// Results are for signed-in accounts only: the session stays on the server (the HttpOnly cookie) and goes to the
// database, which checks it and a members-only post's membership. Only this site's pages may post; an account asks 30
// times a minute at most, with its other checks.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const s = sessionOf(req);
  if (!s) return json({ ok: false, error: "signin" }, 401);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const q = searchText(body && typeof body === "object" ? (body as { q?: unknown }).q : null);
  if (!q) return json({ ok: false, error: "short" }, 400);
  if (!(await withinLimit(req, "account-check", undefined, s.id))) return json({ ok: false, error: "busy" }, 429);
  const r = await rpcServer<unknown>("results_search", { p_id: s.id, p_token: s.token, p_q: q, p_limit: 40 });
  if (r.status >= 400 && emAbsent(r)) return json({ ok: false, error: "absent" }, 501);
  if (r.status !== 200) return json({ ok: false, error: "generic" }, 502);
  const a = readSearch(r.data);
  if (!a.ok) return json(a, a.error === "signin" ? 401 : 502);
  return json({ ok: true, rows: (r.data as { rows: unknown[] }).rows.slice(0, 100), more: a.more });
}
