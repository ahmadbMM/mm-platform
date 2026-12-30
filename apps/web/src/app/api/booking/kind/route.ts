import { visitorHeaders } from "@/lib/account";
import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { runnerAccountOf, triCodeOk, triCodeTyped } from "@/lib/booking-kinds";
import { isTriRelay, triLegsOf, triRaceOf, triTeamErr, triTeamOf } from "@/lib/ktri";
import { withinLimit } from "@/lib/rate-limit";
import { ktbFull, ktbPairOf, rpcCall } from "@/lib/booking-server";
import { cookieValue } from "@/lib/live";
import { jsonBody } from "@/lib/capped-body";
import { vlCodeNorm, vlCodeOk } from "@/lib/vl-step";
import { VL_DIVS, VL_RACES } from "@/lib/vlap";
import { crossSiteRead } from "@/lib/cross-site";

// GET /api/booking/kind?for=runner: what a kind's own step of the booking reads about the signed-in account before it
// asks anything (the owner's pick XB02-A, 2026-12-01; the booking app's _runAccLoad). A run's runner step: the name, the
// email, the birth date, the mobile and the emergency contact as the account holds them now (customer_profile,
// customer_emergency), read fresh with the id and token from the account cookie only, never kept. { signedIn: false }
// when there is no session or the token is no longer the account's; a read that failed says so (502) and the step
// offers Try again.
//
// GET /api/booking/kind?for=ktbus&session=<id>: which of KAUST Triathlon Transport's vehicles are full ({ok, full: {bus, van}}),
// so its step says Full on the options that need one (2026-12-02 evening; kt_trans_full). Never a count.
//
// POST /api/booking/kind {peek: {sessionId, code}}: a KAUST Triathlon relay team's code read before the booking, as the
// booking app reads it at Continue (_ktNext, tri_team_peek; rentals 20261201170000), so a wrong code, a full team or a
// leg a teammate already does is said on the step: {ok: true, team, race, taken, full}, or {ok: false, error} with
// "noTeam" for a code no team of the date has, "busy" when the database's meter or this site's is full, "signin" or
// "generic". Nothing of a teammate comes back: no name, no count. Only this site's own pages may call it.
//
// POST /api/booking/kind {vlPeek: {sessionId, code}}: a Victory Lap Doubles team's code the same way (_vlPeek, vl_team_peek):
// {ok: true, code, race, div, partner, need, full} - the partner's first name, which whoever holds their code is told, as the
// booking app does, and the gender the team still needs (null when either).
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function GET(req: Request) {
  const foreign = crossSiteRead(req);
  if (foreign) return foreign;
  const s = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!s) return json({ ok: true, signedIn: false });
  const q = new URL(req.url).searchParams;
  const what = q.get("for");
  // KAUST Triathlon Transport's step (2026-12-02 evening): which of its two vehicles are full, true or false alone
  // (kt_trans_full on the date's bus and van sessions)
  if (what === "ktbus") {
    const id = q.get("session") ?? "";
    const date = /^(\d{4}-\d{2}-\d{2})/.exec(id)?.[1] ?? "";
    if (!ID.test(id) || !date) return json({ ok: false, error: "invalid" }, 400);
    const full = await ktbFull(await ktbPairOf({ id, date }, s));
    return json({ ok: true, signedIn: true, full });
  }
  if (what !== "runner") return json({ ok: false, error: "invalid" }, 400);
  const args = { p_id: s.id, p_token: s.token };
  const [prof, em] = await Promise.all([
    rpcCall<Record<string, unknown>[]>("customer_profile", args),
    rpcCall<Record<string, unknown>[]>("customer_emergency", args),
  ]);
  if (prof.status === 0 || prof.status >= 500 || !Array.isArray(em.data)) return json({ ok: false }, 502);
  const profile = Array.isArray(prof.data) ? prof.data[0] : null;
  if (!profile) return json({ ok: true, signedIn: false });
  return json({ ok: true, signedIn: true, runner: runnerAccountOf(profile, em.data[0]) });
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;
export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const s = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!s) return json({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "account-save", undefined, s.id))) return json({ ok: false, error: "busy" }, 429);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const vl = body && typeof body === "object" ? (body as { vlPeek?: unknown }).vlPeek : null;
  if (vl && typeof vl === "object") return vlPeek(req, s, vl as Record<string, unknown>);
  const peek = body && typeof body === "object" ? (body as { peek?: unknown }).peek : null;
  const p = peek && typeof peek === "object" ? (peek as Record<string, unknown>) : null;
  const sessionId = typeof p?.sessionId === "string" && ID.test(p.sessionId) ? p.sessionId : "";
  const code = typeof p?.code === "string" ? triCodeTyped(p.code) : "";
  if (!sessionId || !triCodeOk(code)) return json({ ok: false, error: "invalid" }, 400);
  const r = await rpcCall<Record<string, unknown>[]>("tri_team_peek", { p_id: s.id, p_token: s.token, p_session_id: sessionId, p_code: code }, fetch, visitorHeaders(req));
  if (r.error) {
    const e = r.status === 0 || r.status >= 500 ? "generic" : triTeamErr(`${r.error.message ?? ""} ${r.error.details ?? ""}`);
    return json({ ok: false, error: e }, e === "busy" ? 429 : e === "signin" ? 401 : e === "generic" ? 502 : 409);
  }
  const row = Array.isArray(r.data) ? r.data[0] : null;
  const team = triTeamOf(row?.team);
  if (!row || !team) return json({ ok: false, error: "noTeam" }, 409);
  const race = triRaceOf(row.race);
  return json({ ok: true, team, race: isTriRelay(race) ? race : null, taken: triLegsOf(row.taken), full: row.is_full === true });
}

async function vlPeek(req: Request, s: { id: string; token: string }, p: Record<string, unknown>) {
  const sessionId = typeof p.sessionId === "string" && ID.test(p.sessionId) ? p.sessionId : "";
  const code = typeof p.code === "string" ? vlCodeNorm(p.code) : "";
  if (!sessionId || !vlCodeOk(code)) return json({ ok: false, error: "invalid" }, 400);
  const r = await rpcCall<Record<string, unknown>[]>("vl_team_peek", { p_id: s.id, p_token: s.token, p_session_id: sessionId, p_code: code }, fetch, visitorHeaders(req));
  if (r.error) return /THROTTLED/.test(r.error.message ?? "") ? json({ ok: false, error: "busy" }, 429) : json({ ok: false, error: "generic" }, 502);
  const row = Array.isArray(r.data) ? r.data[0] : null, race = VL_RACES.find((x) => x === row?.race), div = VL_DIVS.find((x) => x === row?.div);
  if (!row) return json({ ok: false, error: "noTeam" }, 409);
  if (!race || !div) return json({ ok: false, error: "generic" }, 502);
  return json({ ok: true, code, race, div, partner: typeof row.partner === "string" ? row.partner : "", need: row.need === "male" || row.need === "female" ? row.need : null, full: row.is_full === true });
}
