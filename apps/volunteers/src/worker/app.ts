// The volunteer portal's Worker: the page and its files, plus a small API in front of the database
// that keeps the account's session token on the server side (session.ts). A volunteer is a customer
// account, so sign-in is the booking app's own customer_login, with its own meters and locks.
//
//   POST /api/login       {login, password} -> customer_login; sets the session cookie
//   POST /api/handoff     {code} -> customer_handoff_redeem: My Account's button, and the way back from
//                         the booking app after creating an account or a forgotten password. With {ask: true}
//                         (a code this browser did not go and fetch itself: any link can carry one) nobody is
//                         signed in or out: the session waits in its own HttpOnly cookie and the answer names
//                         the account, for the page to ask "Continue as <name>?" (the website's hand-back rule).
//                         A code that fails signs nobody out: the page asks about the account still open
//   POST /api/handoff/take   yes: the waiting session becomes the sign-in
//   POST /api/handoff/drop   no: the waiting session is forgotten
//   POST /api/logout      clears the cookie. The token stays: it is the account's, and ending it would
//                         also sign the rider out of the booking app.
//   GET  /cal/<session>.ics  the volunteer's own shift as a calendar file (text/calendar, with a reminder a day before and
//                         two hours before), from volunteer_me with the session cookie: Add to calendar (the
//                         enhancements, 2026-11-11). Signed out it goes to the sign-in.
//   POST /api/rpc/<name>  one of RPCS below, with p_id / p_token taken from the cookie. Nobody reads the
//                         portal signed out (the owner, 2026-11-05): volunteer_opportunities is asked with the
//                         session too, and where the database still has the one that takes no arguments its
//                         session is checked here first (rpc below). The one exception is
//                         volunteer_cert_check {p_code}: an employer or a university checks a certificate
//                         with the code printed on it (the staff review, 2026-11-06), metered like a sign-in.
//                         Phone notifications use the booking app's own customer_push_subscribe / _unsubscribe,
//                         with the same session (the volunteer rework, 2026-11-09)
//   POST /api/csp-report  what a browser refused by the page's policy (headers.ts): a line in the Worker's log
//                         (the website's lib/csp-report.ts)
//
// Every POST must come from this origin's own page, as JSON, and small.
//
// Caching (fix 15): app-<hash>.js, app-<hash>.css and chunks/ are named by their content (scripts/build.mjs), so they
// are kept for a year and never asked for again; the page itself and the service worker are always checked first.

import { takeCspReport } from "../../../web/src/lib/csp-report";
import { publicKeyHeaders } from "../../../web/src/lib/public-key";
import { calEventsOf, icsText } from "../client/ics";
import { gathers, sessionNameEn } from "../client/i18n";
import { cacheFor, secure } from "./headers";
import { clearCookie, dropHeldCookie, heldOf, holdCookie, sessionOf, setCookie } from "./session";

// Errors are told as the website tells its own: a line in the Worker's log, and Discord once its secret is set.
import { logDbError, tellPortalError } from "../../../web/src/lib/server-error-core";

type RateLimit = { limit(o: { key: string }): Promise<{ success: boolean }> };
type AssetFetcher = { fetch(req: Request): Promise<Response> };

export type Env = {
  ASSETS?: AssetFetcher;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  LOGIN_LIMIT?: RateLimit;
  /** Sign-ins from one connection whatever the account, far above what an event's volunteers on one Wi-Fi need. */
  SIGNIN_WIDE_LIMIT?: RateLimit;
  /** A Worker secret (never in wrangler.jsonc), the website's own of the same name: goes with the visitor's address, which
   *  the database believes only beside a key it holds (public.site_keys). */
  MM_SITE_KEY?: string;
  /** A Worker secret: the booking app's Discord webhook, where an error is told. Nothing is sent until it is set. */
  DISCORD_WEBHOOK?: string;
  /** This deploy's id, for the error's line (wrangler.jsonc "version_metadata"). */
  CF_VERSION_METADATA?: { id?: string };
};

/** The only database functions the page may call through /api/rpc. */
export const RPCS = new Set([
  "volunteer_opportunities",
  "volunteer_me",
  "volunteer_agree",
  "volunteer_interest",
  "volunteer_enter",
  "volunteer_arrive",
  "volunteer_clock_out",
  "volunteer_find",
  "volunteer_list",
  "volunteer_checkin",
  "volunteer_donated",
  "volunteer_blood_role",
  // the staff review of 2026-11-06 (rentals migration 20261107131000)
  "volunteer_profile",
  "volunteer_apply",
  "volunteer_brief_ack",
  "volunteer_cert_issue",
  "volunteer_cert_check",
  // the certificate on the approved design (rentals migration 20261108220000)
  "volunteer_cert_issue_session",
  "volunteer_name_ar_save",
  // the rework of 2026-11-09 (rentals migration 20261109120000): the lead's team, the Updates list, phone notifications
  "volunteer_team",
  "volunteer_team_clock",
  "volunteer_updates",
  "volunteer_updates_seen",
  "customer_push_subscribe",
  "customer_push_unsubscribe",
  // the enhancements of 2026-11-11 (rentals migration 20261111140000): the plan, "Still coming?", how it was, the motive
  "volunteer_plan",
  "volunteer_coming",
  "volunteer_feedback",
  "volunteer_motive",
  // the bug hunt of 2026-11-18 (rentals migration 20261119000600): the head's counts over every booking
  "volunteer_counts",
  // the enhancements of 2026-12-24: Report a concern, into the staff safety inbox
  "volunteer_concern",
  // the enhancements of 2026-12-25 (portals-7): a parent or guardian's consent for a volunteer under 18
  "volunteer_guardian",
  // the round of 2026-12-30 (rentals migration 20261231171800): the day a ticket not on the list is for
  "volunteer_ticket_day",
  // the work points' code, by the booking app's own two functions
  "customer_work_points",
  "customer_work_redeem",
  // the day of the shift: running late, and "I have arrived" tapped without a connection
  "volunteer_late",
  "volunteer_arrive_kept",
]);

/** Error codes the database raises on purpose, with the status each one is answered with. */
const KNOWN: Record<string, number> = {
  LOCKED: 429,
  VOL_TOKEN: 401,
  VOL_NOT_VOLUNTEER: 403,
  VOL_NOT_ACCEPTED: 403,
  VOL_ACCOUNT: 403,
  VOL_AGREE: 403,
  VOL_CLOSED: 403,
  VOL_CAP: 403,
  VOL_OWN_BOOKING: 403,
  VOL_NOT_YOURS: 403,
  VOL_ASK_DESK: 409,
  VOL_DONATED_FIRST: 409,
  VOL_ALREADY_IN: 409,
  VOL_DECLINED: 409,
  VOL_SIGNUP_CLOSED: 409,
  VOL_AGE: 400,
  VOL_DOB: 400,
  VOL_BAD_SEARCH: 400,
  VOL_SLOW: 429,
  BOOKING_NOT_FOUND: 404,
  BAD_BOOKING_STATE: 409,
  BLOOD_NOT_CHECKED_IN: 409,
  BLOOD_CODE_USED: 409,
  BLOOD_NO_ACCOUNT: 409,
  BLOOD_VISITOR: 409,
  BLOOD_DONATED: 409,
  VOL_CERT_EMPTY: 400,
  BAD_DATE: 400,
  // the rework of 2026-11-09: a profile first, then staff's yes; the account's emergency contact; the lead's marks
  VOL_PROFILE: 409,
  VOL_PENDING: 409,
  VOL_EMERGENCY: 400,
  VOL_NOT_LEAD: 403,
  VOL_CHECKED_OUT: 409, // also volunteer_arrive's answer after a check-out by staff, which came out as a server fault before
  NOT_FOUND: 404,
  // the enhancements of 2026-11-11: an opportunity for women only or men only (decision 12)
  VOL_GENDER: 409,
  // the enhancements of 2026-12-25: the event's arrival code at clock-in (portals-3), a parent or guardian for a volunteer
  // under 18 (portals-7), time slots (portals-6)
  VOL_ARRIVAL_CODE: 409,
  VOL_GUARDIAN: 409,
  VOL_SLOT: 400,
  VOL_SLOT_FULL: 409,
  VOL_KEPT_OLD: 409, // an arrival tapped without a connection, more than two hours ago
};

/** The status a code the database raises on purpose takes, or null for any other text
 *  (an own key only: a message such as "constructor" must not match the object's prototype). */
export function knownStatus(code: string): number | null {
  return Object.prototype.hasOwnProperty.call(KNOWN, code) ? KNOWN[code] : null;
}

export const LOGIN_BODY_LIMIT = 2 * 1024;
export const RPC_BODY_LIMIT = 4 * 1024;

const json = (data: unknown, status = 200, cookie?: string | string[]): Response => {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  for (const c of cookie ? [cookie].flat() : []) headers.append("Set-Cookie", c);
  return new Response(JSON.stringify(data), { status, headers });
};
const fail = (error: string, status: number, cookie?: string, detail?: string) => json(detail ? { error, detail } : { error }, status, cookie);

/** Only this origin's own page may post (a plain same-origin check on the Origin header). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  try { return !!origin && origin === new URL(req.url).origin; } catch { return false; }
}

/** The request's JSON object body, or the error to answer with. */
async function readBody(req: Request, limit: number): Promise<{ body: Record<string, unknown> } | { error: Response }> {
  const type = (req.headers.get("content-type") || "").toLowerCase();
  if (!type.startsWith("application/json")) return { error: fail("JSON_ONLY", 415) };
  const declared = Number(req.headers.get("content-length") || "0");
  if (declared > limit) return { error: fail("TOO_LARGE", 413) };
  const buf = await req.arrayBuffer();
  if (buf.byteLength > limit) return { error: fail("TOO_LARGE", 413) };
  if (buf.byteLength === 0) return { body: {} };
  try {
    const v = JSON.parse(new TextDecoder().decode(buf)) as unknown;
    if (!v || typeof v !== "object" || Array.isArray(v)) return { error: fail("BAD_INPUT", 400) };
    return { body: v as Record<string, unknown> };
  } catch {
    return { error: fail("BAD_INPUT", 400) };
  }
}

/** What the tries are counted against: an IPv4 address whole, an IPv6 address's /64 (the website's ipNet, lib/sign-in-guard.ts).
 *  A phone or a server is handed a whole /64, so a script giving every try a new address in it was never counted twice.
 *  An address that cannot be read is used as it is. */
export function ipNet(ip: string): string {
  if (!ip.includes(":")) return ip;
  if (ip.includes(".")) return ip.slice(ip.lastIndexOf(":") + 1); // an IPv4 address written as IPv6 (::ffff:203.0.113.9)
  const [head, tail] = ip.toLowerCase().split("::");
  const a = head ? head.split(":") : [], b = tail ? tail.split(":") : [];
  const groups = tail === undefined ? a : [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b];
  const net = groups.slice(0, 4);
  return net.length === 4 && net.every((g) => /^[0-9a-f]{1,4}$/.test(g)) ? `${net.map((g) => parseInt(g, 16).toString(16)).join(":")}::/64` : ip;
}

/** False once this connection has used its tries at one thing; true when there is no limiter (local). Each thing has a
 *  meter of its own (the full review, 2026-12-24): volunteers at an event share one address, and their sign-ins, the
 *  hand-overs from the booking app and the public certificate checks all spent one budget of 20 a minute. A sign-in is
 *  counted per account on that address (the database locks an account itself), with a wide count over the address. */
export async function withinTries(req: Request, env: Env, scope: "sign-in" | "handoff" | "cert-check" | "csp-report", who = ""): Promise<boolean> {
  const ip = req.headers.get("cf-connecting-ip") || "";
  if (!ip) return true;
  const net = ipNet(ip);
  try {
    if (scope === "sign-in" && env.SIGNIN_WIDE_LIMIT && !(await env.SIGNIN_WIDE_LIMIT.limit({ key: `volunteer-sign-in-wide:${net}` })).success) return false;
    if (!env.LOGIN_LIMIT) return true;
    // without the wide meter (a deploy before its binding), a sign-in stays counted per address as before
    const key = scope !== "sign-in" ? `volunteer-${scope}:${net}`
      : env.SIGNIN_WIDE_LIMIT && who ? `volunteer-sign-in:${net}:${who.slice(0, 200)}` : `volunteer-sign-in:${net}`;
    return (await env.LOGIN_LIMIT.limit({ key })).success;
  } catch { return true; }
}

/** How long one database call may take. A stalled connection never fails by itself, so the Worker and the page both hung. */
export const DB_TIMEOUT_MS = 8000;
// SQLSTATEs (and PostgREST's own codes) that say "try again": a cancelled or timed-out statement, a serialization
// failure or deadlock, no resources, a connection fault, the database going down or coming up.
const TRANSIENT_PG = /^(57014|57P0\d|40001|40P01|53|08|PGRST00)/;

type DbAnswer = { ok: true; data: unknown } | { ok: false; status: number; code: string; detail?: string };

async function callDb(env: Env, req: Request, name: string, args: Record<string, unknown>): Promise<DbAnswer> {
  const headers: Record<string, string> = {
    ...publicKeyHeaders(env.SUPABASE_ANON_KEY),
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  // The visitor's own address, named with the site's key as the website does (visitorHeaders, apps/web/src/lib/account.ts):
  // it is what the database believes in place of Cloudflare's, so its meters count each visitor's own network. Without
  // the key nothing is sent.
  const ip = (req.headers.get("cf-connecting-ip") || "").trim().slice(0, 60);
  if (ip && env.MM_SITE_KEY) { headers["x-mm-visitor-ip"] = ip; headers["x-mm-site-key"] = env.MM_SITE_KEY; }
  let res: Response;
  let text: string;
  try {
    res = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, "")}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers,
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(DB_TIMEOUT_MS),
    });
    text = await res.text();
  } catch (e) {
    logDbError(name, 0, e);
    return { ok: false, status: 502, code: "UNREACHABLE" };
  }
  let data: unknown = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }
  if (res.ok) return { ok: true, data };
  const err = (data && typeof data === "object" ? data : {}) as { message?: string; code?: string; details?: string };
  const msg = String(err.message || "");
  const known = knownStatus(msg);
  if (known !== null) return { ok: false, status: known, code: msg, detail: err.details ? String(err.details).slice(0, 40) : undefined };
  const pg = String(err.code || "");
  // a function the database does not have yet (a page deployed before its migration): said as such, so the page can
  // fall back to the older way where it has one
  if (pg === "PGRST202") return { ok: false, status: 501, code: "NOT_BUILT" };
  if (pg.startsWith("22") || pg.startsWith("23") || pg.startsWith("PGRST1") || pg.startsWith("PGRST2")) {
    return { ok: false, status: 400, code: "BAD_INPUT" };
  }
  logDbError(name, res.status, err);
  // A fault that may pass (the gateway's own 5xx or 429 with no database code, or a code that says try again) is a
  // server fault, which the page sends again. Anything else the database refused for good (a trigger or a constraint
  // with other words, a permission, a broken function): answered as a refusal, so a mark is taken back and said rather
  // than kept as "Not sent" and sent again every 15 seconds in front of every other mark.
  if (pg ? TRANSIENT_PG.test(pg) : res.status >= 500 || res.status === 429) return { ok: false, status: 502, code: "SERVER" };
  return { ok: false, status: 409, code: "REFUSED" };
}

// Where the database still has the volunteer_opportunities that takes no arguments (before the migration that gives it
// the session): until when, per database, so the newer call is not tried and missed on every load.
const oppsOld = new Map<string, number>();

/** A sign-in name as the database stores it: an email in lower case, or a mobile in its +966 form
 *  (the booking app's _normPhone). A number typed without its country is read as Saudi. */
export function normalizeLogin(raw: string): string {
  // Arabic-Indic, Persian, Devanagari (hi, ne) and Bengali digits as Western ones
  const s = raw.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)).replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x9e6));
  if (s.includes("@")) return s.toLowerCase();
  const t = s.replace(/[\s()-]/g, "");
  if (!t) return "";
  // a stray trunk 0 after the country code is dropped ("9660…"), for every form that carries the country (_normPhone's intl)
  const intl = (d: string) => `+${d.startsWith("9660") ? `966${d.slice(4)}` : d}`;
  if (t[0] === "+") return intl(t.slice(1).replace(/\D/g, ""));
  const n = t.replace(/\D/g, "");
  if (!n) return s.toLowerCase();
  if (n.startsWith("00")) return intl(n.slice(2));
  if (n.startsWith("966") && n.length >= 12) return intl(n);
  if (n[0] === "0") return `+966${n.slice(1)}`;
  return `+966${n}`;
}

const validSession = (id: unknown, token: unknown): id is string =>
  typeof id === "string" && typeof token === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(id) && /^[A-Za-z0-9_-]{16,200}$/.test(token);

async function login(req: Request, env: Env): Promise<Response> {
  const read = await readBody(req, LOGIN_BODY_LIMIT);
  if ("error" in read) return read.error;
  const { login: who, password } = read.body;
  const name = typeof who === "string" && who.length <= 200 ? normalizeLogin(who) : "";
  if (!(await withinTries(req, env, "sign-in", name))) return fail("RATE_LIMIT", 429);
  if (typeof who !== "string" || typeof password !== "string" || !who.trim() || !password || who.length > 200 || password.length > 200) {
    return fail("BAD_LOGIN", 400);
  }
  const r = await callDb(env, req, "customer_login", { p_identifier: name, p_pwd: password });
  if (!r.ok) return fail(r.code, r.status);
  // A wrong password answers no row, so the database keeps its count of failed tries.
  const row = Array.isArray(r.data) ? (r.data[0] as { id?: unknown; session_token?: unknown } | undefined) : undefined;
  if (!row) return fail("BAD_LOGIN", 401);
  if (!validSession(row.id, row.session_token)) return fail("SERVER", 502);
  return json({ ok: true }, 200, setCookie({ id: row.id, token: row.session_token as string }));
}

async function handoff(req: Request, env: Env): Promise<Response> {
  if (!(await withinTries(req, env, "handoff"))) return fail("RATE_LIMIT", 429);
  const read = await readBody(req, LOGIN_BODY_LIMIT);
  if ("error" in read) return read.error;
  const code = read.body.code;
  if (typeof code !== "string" || !/^[0-9a-f]{48}$/.test(code)) return fail("BAD_CODE", 400);
  // A code the page did not go and fetch itself (a link from anywhere can carry one, and any rider can make one for
  // their own account): it signs nobody in and nobody out until the person has said yes to the account's name.
  const ask = read.body.ask === true;
  const r = await callDb(env, req, "customer_handoff_redeem", { p_code: code });
  // A code that fails leaves whoever is signed in as they are, whoever went for it: the page asks about them.
  if (!r.ok) return fail(r.code, r.status);
  const row = Array.isArray(r.data) ? (r.data[0] as { id?: unknown; name?: unknown; session_token?: unknown } | undefined) : undefined;
  if (!row || !validSession(row.id, row.session_token)) return fail("BAD_CODE", 400);
  const session = { id: row.id, token: row.session_token as string };
  // the account already signed in here: nothing to ask
  if (ask && sessionOf(req)?.id !== session.id) {
    return json({ ok: true, ask: true, name: typeof row.name === "string" ? row.name.slice(0, 120) : "" }, 200, holdCookie(session));
  }
  return json({ ok: true }, 200, [setCookie(session), dropHeldCookie()]);
}

/** Yes to "Continue as <name>?": the session that waited becomes the sign-in. */
function handoffTake(req: Request): Response {
  const held = heldOf(req);
  if (!held) return fail("BAD_CODE", 400, dropHeldCookie());
  return json({ ok: true }, 200, [setCookie(held), dropHeldCookie()]);
}

/** A certificate's check: anyone holding the code, signed in or not; only the code goes to the database. */
async function certCheck(req: Request, env: Env): Promise<Response> {
  if (!(await withinTries(req, env, "cert-check"))) return fail("RATE_LIMIT", 429);
  const read = await readBody(req, LOGIN_BODY_LIMIT);
  if ("error" in read) return read.error;
  const code = read.body.p_code;
  if (typeof code !== "string" || !/^[A-Za-z0-9]{12}$/.test(code.trim())) return json({ ok: false });
  const r = await callDb(env, req, "volunteer_cert_check", { p_code: code.trim().toUpperCase() });
  return r.ok ? json(r.data ?? { ok: false }) : fail(r.code, r.status);
}

async function rpc(req: Request, env: Env, name: string): Promise<Response> {
  if (!RPCS.has(name)) return fail("NOT_FOUND", 404);
  if (name === "volunteer_cert_check") return certCheck(req, env);
  const s = sessionOf(req);
  // Without a session, "who am I" is answered, not refused: the page asks it on every load.
  if (!s) return name === "volunteer_me" ? json({ signedIn: false }) : fail("VOL_TOKEN", 401, clearCookie());
  if (name === "volunteer_opportunities") {
    // The list is asked with the session, for the database to check it itself (the full review, 2026-12-24). A database
    // that still has the list without arguments says so (NOT_BUILT), and is then asked the older way for ten minutes.
    if (Date.now() >= (oppsOld.get(env.SUPABASE_URL) ?? 0)) {
      const r = await callDb(env, req, name, { p_id: s.id, p_token: s.token });
      if (r.ok) return json(r.data ?? []);
      if (r.code !== "NOT_BUILT") return fail(r.code, r.status, r.code === "VOL_TOKEN" ? clearCookie() : undefined);
      oppsOld.set(env.SUPABASE_URL, Date.now() + 10 * 60 * 1000);
    }
    // A cookie is not yet a sign-in: the token has to open an account. volunteer_profile answers nothing for a token
    // that opens none, and is a small read (volunteer_me, the portal's widest, was read here a second time on every load).
    const who = await callDb(env, req, "volunteer_profile", { p_id: s.id, p_token: s.token });
    if (!who.ok) return fail(who.code, who.status);
    if (who.data === null || who.data === undefined) return fail("VOL_TOKEN", 401, clearCookie());
    const r = await callDb(env, req, name, {});
    return r.ok ? json(r.data ?? []) : fail(r.code, r.status);
  }
  const read = await readBody(req, RPC_BODY_LIMIT);
  if ("error" in read) return read.error;
  // Who is asking comes from the cookie only, whatever the body says.
  const args: Record<string, unknown> = { ...read.body, p_id: s.id, p_token: s.token };
  // A certificate's initiative is never text the page sends: the public check page shows it as genuine, and it is kept
  // for good. The database names the event itself (_vol_sess_name, rentals 20261110235400), so nothing is sent for it
  // and volunteer_me is no longer read here only to name it.
  if (name === "volunteer_cert_issue_session") args.p_initiative = null;
  const r = await callDb(env, req, name, args);
  if (!r.ok) return fail(r.code, r.status, r.code === "VOL_TOKEN" ? clearCookie() : undefined, r.detail);
  // A wrong arrival code (portals-3) may be answered instead of raised: a raise would undo the database's count of wrong
  // tries, as with a wrong password. The page gets it as the refusal it is, never as an arrival.
  if (name === "volunteer_arrive" || name === "volunteer_arrive_kept") {
    const said = String((r.data as { error?: unknown } | null)?.error ?? ""), status = knownStatus(said);
    if (status !== null) return fail(said, status);
  }
  // A token that no longer opens the account answers nothing.
  if (name === "volunteer_me" && (r.data === null || r.data === undefined)) return json({ signedIn: false }, 200, clearCookie());
  return json(r.data ?? null);
}

/** The English name of this session (the page's sessionNameEn), from the session as volunteer_me gives it to this
 *  account; null when it is not theirs. The Worker no longer sends it with a certificate (the database names the event). */
export function initiativeOf(me: unknown, session: unknown): string | null {
  if (typeof session !== "string" || !session || !me || typeof me !== "object") return null;
  type Named = { title?: string | null; ride_kind?: string | null };
  const m = me as { mine?: (Named & { id?: string })[]; events?: (Named & { session_id?: string | null })[]; record?: (Named & { session_id?: string | null })[] };
  const list = <T>(x: T[] | undefined) => (Array.isArray(x) ? x : []);
  const hit: Named | undefined = list(m.mine).find((x) => x.id === session)
    ?? [...list(m.events), ...list(m.record)].find((x) => x.session_id === session);
  return hit ? sessionNameEn(hit) : null;
}

/** The volunteer's own accepted (or worked) shift as a calendar file. Only what volunteer_me gives this account. */
async function calendar(req: Request, env: Env, id: string): Promise<Response> {
  const url = new URL(req.url);
  const back = (hash: string) => new Response(null, { status: 302, headers: { Location: `${url.origin}/${hash}`, "Cache-Control": "no-store" } });
  const s = sessionOf(req);
  if (!s) return back(`#o/${encodeURIComponent(id)}`);
  const r = await callDb(env, req, "volunteer_me", { p_id: s.id, p_token: s.token });
  if (!r.ok) return new Response("Please try again.", { status: r.status === 502 ? 502 : r.status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  type Shift = Parameters<typeof calEventsOf>[0] & { title?: string | null; ride_kind?: string | null; event_kind?: string | null; status?: string; cancelled?: boolean };
  const me = r.data as { mine?: Shift[] } | null;
  if (!me) return back(`#o/${encodeURIComponent(id)}`);
  const x = (Array.isArray(me.mine) ? me.mine : []).find((m) => m.id === id && (m.status === "accepted" || m.status === "done") && !m.cancelled);
  if (!x) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  // the name in the volunteer's language, as their page shows it; else its English name
  const asked = [...(url.searchParams.get("name") ?? "")].map((c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? " " : c)).join("").trim().slice(0, 120);
  const title = asked || sessionNameEn(x);
  const file = id.replace(/[^A-Za-z0-9-]/g, "");
  return new Response(icsText(calEventsOf(x, title, gathers(x))), { headers: {
    "Content-Type": "text/calendar; charset=utf-8",
    // inline: an iPhone opens it straight into its calendar; other browsers save it, as they cannot show it
    "Content-Disposition": `inline; filename="micromobility-volunteer-${file}.ics"`,
    "Cache-Control": "no-store",
  } });
}

async function route(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
    if (req.method !== "POST") return fail("METHOD", 405);
    if (url.pathname === "/api/csp-report") return takeCspReport(req, () => withinTries(req, env, "csp-report"));
    if (!sameOrigin(req)) return fail("ORIGIN", 403);
    if (url.pathname === "/api/login") return login(req, env);
    if (url.pathname === "/api/handoff") return handoff(req, env);
    if (url.pathname === "/api/handoff/take") return handoffTake(req);
    if (url.pathname === "/api/handoff/drop") return json({ ok: true }, 200, dropHeldCookie());
    if (url.pathname === "/api/logout") return json({ ok: true }, 200, clearCookie());
    const m = /^\/api\/rpc\/([a-z_]{1,40})$/.exec(url.pathname);
    if (m) return rpc(req, env, m[1]);
    return fail("NOT_FOUND", 404);
  }
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
  const cal = /^\/cal\/([A-Za-z0-9_-]{1,64})\.ics$/.exec(url.pathname);
  if (cal) return calendar(req, env, cal[1]);
  if (!env.ASSETS) return new Response("Not found", { status: 404 });
  return cacheFor(url.pathname, await env.ASSETS.fetch(req));
}

/** Every answer, with the security headers. An error is told, then thrown on to Cloudflare's own error page as before. */
export async function handle(req: Request, env: Env): Promise<Response> {
  try {
    return secure(await route(req, env));
  } catch (e) {
    await tellPortalError("Volunteer portal", e, req, env);
    throw e;
  }
}
