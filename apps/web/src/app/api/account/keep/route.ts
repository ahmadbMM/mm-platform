import { crossSiteRead } from "@/lib/cross-site";
import { ACCOUNT_COOKIE, ACCOUNT_MAX_AGE, PENDING_COOKIE, PENDING_PATH, decodeSession, encodeSession, sameOrigin, type Session } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { jsonCapped } from "@/lib/capped-body";
import { HANDOFF_COOKIE, cookieLine, sessionProfile } from "@/lib/handoff";
import { APP_ORIGIN, OFF_LINE, keepDrop, keepGone, keepSession, keepSignIn, keepsHere, openKeep } from "@/lib/keep";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";

// The sign-in the two sites share (lib/keep.ts; the booking app's own half is its /api/keep). POST, JSON {do}:
//   save            this site's page: a key for a rider signed in before there were any       {ok: true}
//   open            this site's page, nobody signed in: this site's key opens the sign-in      {ok: true, name}
//   redeem {code}   this site's page, nobody signed in: a one-time code the page was just given by the booking app's own
//                   server for this browser                                                     {ok: true}
//   code            the booking app's page: a one-time code for this site's sign-in             {ok: true, code}
//   drop            either page: Log out                                                         {ok: true}
// or {ok: false, error}: gone (nothing to open), denied, busy (503: no answer, change nothing), origin (403), bad.
//
// Who asks is the Origin header, exactly: this site's own pages and, for `code` and `drop`, the booking app's. No other
// address of micromobility.sa, "null" and a missing header are refused. JSON alone, which another site cannot send without
// the browser asking here first. The session token goes into the cookie and never into an answer.
// Everything here is one browser's own: never stored (the edge leaves /api out, lib/page-cache.ts SKIP).
export const dynamic = "force-dynamic";

const answer = (body: unknown, status: number, app = false, cookies: string[] = [], more: Record<string, string> = {}) => {
  const h = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store", "x-content-type-options": "nosniff", vary: "Origin, Cookie",
    ...(app ? { "access-control-allow-origin": APP_ORIGIN, "access-control-allow-credentials": "true" } : {}), ...more });
  for (const c of cookies) h.append("set-cookie", c);
  return new Response(body === null ? null : JSON.stringify(body), { status, headers: h });
};
const no = (error: string, status: number, app = false, cookies: string[] = []) => answer({ ok: false, error }, status, app, cookies);
const isApp = (req: Request) => keepsHere(req) && req.headers.get("origin") === APP_ORIGIN;
const signedIn = (s: Session) => cookieLine(ACCOUNT_COOKIE, encodeSession(s), ACCOUNT_MAX_AGE);

export function GET(req: Request) { return crossSiteRead(req) ?? answer({ ok: false, error: "bad" }, 405, false, [], { allow: "POST, OPTIONS" }); }

export function OPTIONS(req: Request) {
  if (!isApp(req)) return no("origin", 403);
  return answer(null, 204, true, [], { "access-control-allow-methods": "POST", "access-control-allow-headers": "content-type", "access-control-max-age": "600" });
}

export async function POST(req: Request) {
  const app = isApp(req);
  if (!app && !(keepsHere(req) && sameOrigin(req.headers.get("origin"), req.url))) return no("origin", 403);
  if (!/^application\/json\s*(?:;|$)/i.test(req.headers.get("content-type") ?? "")) return no("bad", 415, app);
  const b = await jsonCapped(req, 2048);
  const { do: act, code } = b && typeof b === "object" ? (b as { do?: unknown; code?: unknown }) : {};
  if (act !== "save" && act !== "open" && act !== "redeem" && act !== "code" && act !== "drop") return no("bad", 400, app);
  if (act === "code" ? !app : act !== "drop" && app) return no("origin", 403);

  // Log out: never metered, and the cookies go whatever the database says
  if (act === "drop") {
    return answer({ ok: true }, 200, app, [cookieLine(ACCOUNT_COOKIE, "", 0), `${PENDING_COOKIE}=; Path=${PENDING_PATH}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`,
      cookieLine(HANDOFF_COOKIE, "", 0), ...(await keepDrop(req)), ...(app ? [OFF_LINE] : [])]);
  }
  if (!(await withinLimit(req, "keep"))) return no("busy", 503, app);
  const now = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));

  if (act === "save") {
    if (!now) return no("denied", 200);
    const cookies = await keepSession(req, now);
    return cookies ? answer({ ok: true }, 200, false, cookies) : no("busy", 503);
  }

  if (act === "redeem") {
    if (typeof code !== "string" || !/^[0-9a-f]{48}$/.test(code)) return no("bad", 400);
    const r = await rpcServer<{ id?: string; session_token?: string }[]>("customer_handoff_redeem", { p_code: code });
    if (r.status !== 200) return no("busy", 503);
    const row = Array.isArray(r.data) ? r.data[0] : null;
    const session = row?.id && row.session_token ? decodeSession(encodeSession({ id: row.id, token: row.session_token })) : null;
    if (!session) return no("gone", 200);
    // somebody signed in here by hand meanwhile: theirs stands (no answer about them counts as theirs)
    if (now && now.id !== session.id && (await sessionProfile(now)) !== "none") return no("denied", 200);
    return answer({ ok: true }, 200, false, [signedIn(session), ...(await keepSignIn(req, session))]);
  }

  const k = await openKeep(req);
  if (k === "busy") return no("busy", 503, app);
  if (k === "none" || k === "gone") return no("gone", 200, app, keepGone(req));
  if (act === "open") return answer({ ok: true, name: k.name }, 200, false, [signedIn(k.session), ...k.cookies]);
  const c = await rpcServer<string>("customer_handoff_create", { p_id: k.session.id, p_token: k.session.token }, 3000);
  // the key has changed all the same: its cookie goes out with either answer
  return typeof c.data === "string" && /^[0-9a-f]{48}$/.test(c.data) ? answer({ ok: true, code: c.data }, 200, true, k.cookies) : no("busy", 503, true, k.cookies);
}
