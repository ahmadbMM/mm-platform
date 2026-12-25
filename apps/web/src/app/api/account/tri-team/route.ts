import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { forVisitor, rpcServer } from "@/lib/account";
import { emAbsent } from "@/lib/emergency";
import { triLegsOf, triRaceOf, triTeamBody, triTeamErr, triTeamOf, triTeamsOf } from "@/lib/ktri";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { jsonBody } from "@/lib/capped-body";

// POST /api/account/tri-team {entryId, op, code?, legs?}: a KAUST Triathlon relay racer's team on their ticket (TicketCard,
// KtriTeam; the user, 2026-12-01: "let anyone participating in a relay join his team members"): 'new' starts a team and gives
// its code, 'join' joins one with a teammate's code, 'legs' changes the rider's legs (one or two of swim, bike, run), 'leave'
// leaves it, through the booking app's customer_tri_team (rentals migration 20261201170000) with the account cookie's id and
// token, as the booking app's own ticket does (_ktTeamCall). The database checks the rest: the row is the account's, live, a
// relay race; the team has room; no teammate does the same leg. Then the rider's teams are read again (customer_tri_teams) so
// the ticket shows each teammate's first name and legs at once, nothing more. Answers {ok: true, team, legs, race, mates}, or
// {ok: false, error}, as /api/account/tri-race does: "invalid" for a body it cannot read, "absent" when the database has no
// such function yet, "signin" when the account is signed out, the database's refusal ("noTeam", "full", "legTaken",
// "notRelay", "gone"), "busy" or "generic". Only this site's pages may call it; a connection sends 30 a minute at most.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "account-save", undefined, acct.id))) return json({ ok: false, error: "busy" }, 429);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const b = triTeamBody(body);
  if (!b) return json({ ok: false, error: "invalid" }, 400);
  const r = await rpcServer<{ team?: unknown; legs?: unknown; race?: unknown }>(...forVisitor(req, "customer_tri_team", {
    p_id: acct.id, p_token: acct.token, p_entry_id: b.entryId, p_op: b.op, p_code: b.code, p_legs: b.legs.length ? b.legs.join(",") : null,
  }));
  if (r.status === 0 || r.status >= 500) return json({ ok: false, error: "generic" }, 502);
  if (r.status >= 400) {
    if (emAbsent(r)) return json({ ok: false, error: "absent" }, 404);
    const e = triTeamErr(`${r.message} ${r.details ?? ""}`);
    return json({ ok: false, error: e }, e === "busy" ? 429 : e === "signin" ? 401 : e === "generic" ? 502 : 409);
  }
  const d = r.data && typeof r.data === "object" ? r.data : null;
  if (!d) return json({ ok: false, error: "generic" }, 502);
  const team = triTeamOf(d.team);
  // the teammates, by first name and legs; a read that fails names nobody yet (the ticket shows them on its next visit)
  const mates = team ? (triTeamsOf((await rpcServer<unknown>("customer_tri_teams", { p_id: acct.id, p_token: acct.token })).data).get(b.entryId)?.mates ?? []) : [];
  return json({ ok: true, team, legs: team ? triLegsOf(d.legs) : [], race: triRaceOf(d.race), mates });
}
