// The vendor portal's Worker: the page and its files, plus a small API in front of the
// database that keeps each venue's session token on the server side (session.ts).
//
//   POST /api/login       {login, password} -> vendor_login; sets the session cookie
//   POST /api/logout      ends the session in the database (vendor_logout), then clears the cookie
//   GET  /cal/<id>.ics    a confirmed breakfast (?series=1: its series) as a calendar file (ics.ts)
//   POST /api/rpc/<name>  one of RPCS below, with p_uid / p_token taken from the cookie
//                         (vendor_me without a session answers {signedIn: false}, not a 401)
//   POST /api/csp-report  what a browser refused by the page's policy (headers.ts): a line in the Worker's log
//                         (the website's lib/csp-report.ts)
//
// Every POST must come from this origin's own page, as JSON, and small. Sign-in tries are metered
// per connection by Cloudflare's rate limiter (LOGIN_LIMIT, wrangler.jsonc) on top of the
// database's own lock on a login after repeated failures. When the secret VENDOR_GATE_SECRET is set
// (wrangler secret put), the sign-in call carries it as the x-vendor-gate header: once the owner
// stores its hash in the database (vendor_gate, rentals migration 20261004130000), sign-in works only
// through this Worker. The browser's User-Agent goes along, so the venue's device list can name it.

import { MM_PHONE_TEXT } from "../client/contact";
import { addDays, CAL_SPAN, spans } from "../client/dates";
import type { CalDay, Me } from "../client/model";
import { fmt, LANGS, type Key, type Lang } from "../client/strings";
import { secure } from "./headers";
import { breakfastIcs, breakfastsOf } from "./ics";
import { clearCookie, sessionOf, setCookie } from "./session";
import { takeCspReport } from "../../../web/src/lib/csp-report";
import { publicKeyHeaders } from "../../../web/src/lib/public-key";

// Errors are told as the website tells its own: a line in the Worker's log, and Discord once its secret is set.
import { logDbError, tellPortalError } from "../../../web/src/lib/server-error-core";

type RateLimit = { limit(o: { key: string }): Promise<{ success: boolean }> };
type AssetFetcher = { fetch(req: Request): Promise<Response> };

export type Env = {
  ASSETS?: AssetFetcher;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  LOGIN_LIMIT?: RateLimit;
  /** A Worker secret (never in wrangler.jsonc): sent with vendor_login only, as x-vendor-gate. */
  VENDOR_GATE_SECRET?: string;
  /** A Worker secret too, the website's own of the same name: goes with the visitor's address, which the database believes
   *  only beside a key it holds (public.site_keys). */
  MM_SITE_KEY?: string;
  /** A Worker secret: the booking app's Discord webhook, where an error is told. Nothing is sent until it is set. */
  DISCORD_WEBHOOK?: string;
  /** This deploy's id, for the error's line (wrangler.jsonc "version_metadata"). */
  CF_VERSION_METADATA?: { id?: string };
};

/** The only database functions the page may call through /api/rpc. */
export const RPCS = new Set([
  "vendor_set_password",
  "vendor_me",
  "vendor_calendar",
  "vendor_preview",
  "vendor_request",
  "vendor_cancel",
  "vendor_profile_save",
  "vendor_feedback_save",
  "vendor_shared_ratings_mine",
  "vendor_logout_others",
  "vendor_team",
  // 20261231171900
  "vendor_count_say",
  "vendor_team_off",
  "vendor_move",
  "vendor_arrival",
  "vendor_arrival_save",
]);

/** Error codes the database raises on purpose, with the status each one is answered with. */
const KNOWN: Record<string, number> = {
  BAD_LOGIN: 401,
  BAD_TOKEN: 401,
  LOCKED: 429,
  BAD_PASSWORD: 400,
  WEAK_PASSWORD: 400,
  SAME_PASSWORD: 400,
  BAD_RANGE: 400,
  BAD_MODE: 400,
  BAD_PATTERN: 400,
  ONE_DATE: 400,
  TOO_MANY: 400,
  NOT_CONFIRMED: 400,
  TOO_EARLY: 400,
  TOO_LATE: 400,
  BAD_RATING: 400,
  NOT_FOUND: 404,
  // 20261004130000: the temporary password first, roles, the 48-hour reason, the password policy,
  // the contact's checks, the gate.
  MUST_CHANGE: 403,
  TEMP_EXPIRED: 401,
  FORBIDDEN: 403,
  LATE_REASON: 400,
  COMMON_PASSWORD: 400,
  PERSONAL_PASSWORD: 400,
  BAD_PHONE: 400,
  BAD_EMAIL: 400,
  TOO_LONG: 400,
  // vendor_profile_save / vendor_feedback_save: seats outside 1-2000, a turnout outside 0-1000, or a
  // count that is not a number (raised as BAD_INPUT, which otherwise read as a server fault, 502).
  BAD_INPUT: 400,
  // vendor_profile_save, once the database keeps it: a commercial registration number that is not 10 digits.
  BAD_CR: 400,
  // 20261231171900: the photo of the entrance, moving a date, the riders counted.
  BAD_PHOTO: 400,
  MOVE_REASON: 400,
  MOVE_ASKED: 409,
  NOT_FREE: 409,
  CANT_MOVE: 409,
  COUNT_CHANGED: 409,
  COUNT_REASON: 400,
  COUNT_CLOSED: 409,
};

/** The status a code the database raises or answers on purpose takes, or null for any other text
 *  (an own key only: a message such as "constructor" must not match the object's prototype). */
export function knownStatus(code: string): number | null {
  return Object.prototype.hasOwnProperty.call(KNOWN, code) ? KNOWN[code] : null;
}

export const LOGIN_BODY_LIMIT = 2 * 1024;
export const RPC_BODY_LIMIT = 16 * 1024;
/** The one call that carries a picture (about 200 KB, written as text: 20261231171900 takes 280,000 characters). */
export const PHOTO_BODY_LIMIT = 300 * 1024;

const json = (data: unknown, status = 200, cookie?: string): Response => {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  if (cookie) headers.append("Set-Cookie", cookie);
  return new Response(JSON.stringify(data), { status, headers });
};
const fail = (error: string, status: number, cookie?: string) => json({ error }, status, cookie);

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

/** False once this connection has used its tries at one thing, a sign-in or a report of what the policy refused; true
 *  when there is no limiter (local). */
export async function withinTries(req: Request, env: Env, scope: "sign-in" | "csp-report" = "sign-in"): Promise<boolean> {
  const ip = req.headers.get("cf-connecting-ip") || "";
  if (!env.LOGIN_LIMIT || !ip) return true;
  try { return (await env.LOGIN_LIMIT.limit({ key: `vendor-${scope}:${ipNet(ip)}` })).success; } catch { return true; }
}

type DbAnswer = { ok: true; data: unknown } | { ok: false; status: number; code: string };

async function callDb(env: Env, req: Request, name: string, args: Record<string, unknown>): Promise<DbAnswer> {
  const headers: Record<string, string> = {
    ...publicKeyHeaders(env.SUPABASE_ANON_KEY),
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  // The venue's own address, named with the site's key as the website does (visitorHeaders, apps/web/src/lib/account.ts):
  // it is what the database believes in place of Cloudflare's. Without the key nothing is sent.
  const ip = (req.headers.get("cf-connecting-ip") || "").trim().slice(0, 60);
  if (ip && env.MM_SITE_KEY) { headers["x-mm-visitor-ip"] = ip; headers["x-mm-site-key"] = env.MM_SITE_KEY; }
  // The device's own description, for the venue's list of signed-in devices.
  const ua = req.headers.get("user-agent");
  if (ua) headers["User-Agent"] = ua.slice(0, 300);
  // The gate secret goes with sign-in only (the one function that checks it).
  if (name === "vendor_login" && env.VENDOR_GATE_SECRET) headers["x-vendor-gate"] = env.VENDOR_GATE_SECRET;
  let res: Response;
  let text: string;
  try {
    // A stalled connection never fails by itself, so the Worker and the page both hung (the full review, 2026-12-24).
    res = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, "")}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers,
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(8000),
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
  const err = (data && typeof data === "object" ? data : {}) as { message?: string; code?: string };
  const msg = String(err.message || "");
  const known = knownStatus(msg);
  if (known !== null) return { ok: false, status: known, code: msg };
  const pg = String(err.code || "");
  // Bad values (a malformed date, a check the venue's input failed, a request that could not be read). PGRST2xx is not
  // among them: a function, argument, column or table the database's schema cache does not have is a fault on our
  // side (a release ahead of its migration, a cache being reloaded), never the venue's input.
  if (pg.startsWith("22") || pg.startsWith("23") || pg.startsWith("PGRST1")) {
    return { ok: false, status: 400, code: "BAD_INPUT" };
  }
  logDbError(name, res.status, err);
  return { ok: false, status: 502, code: "SERVER" };
}

/** Arabic-Indic, Persian, Devanagari and Bengali digits as Western ones, each block by its own zero: a mobile
 *  login typed on an Arabic or a Hindi keyboard (٠٥٠..., ०५०...) would never match, as the database reads Western
 *  digits only. */
export const westernDigits = (s: string): string =>
  s.replace(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u09E6-\u09EF]/g, (c) => {
    const n = c.charCodeAt(0);
    return String(n - (n < 0x06f0 ? 0x0660 : n < 0x0966 ? 0x06f0 : n < 0x09e6 ? 0x0966 : 0x09e6));
  });

async function login(req: Request, env: Env): Promise<Response> {
  if (!(await withinTries(req, env))) return fail("RATE_LIMIT", 429);
  const read = await readBody(req, LOGIN_BODY_LIMIT);
  if ("error" in read) return read.error;
  const { login: who, password } = read.body;
  if (typeof who !== "string" || typeof password !== "string" || !who.trim() || !password || who.length > 200 || password.length > 200) {
    return fail("BAD_LOGIN", 400);
  }
  const r = await callDb(env, req, "vendor_login", { p_login: westernDigits(who.trim()), p_pwd: password });
  if (!r.ok) return fail(r.code, r.status);
  const d = (r.data || {}) as { error?: string; id?: number; token?: string; must_change?: boolean };
  // An answered refusal takes its own status, as a raised one does (LOCKED is a 429 either way).
  if (d.error) {
    const code = String(d.error);
    const status = knownStatus(code);
    return status === null ? fail("BAD_LOGIN", 401) : fail(code, status);
  }
  if (typeof d.id !== "number" || typeof d.token !== "string") return fail("SERVER", 502);
  return json({ must_change: d.must_change === true }, 200, setCookie({ id: d.id, token: d.token }));
}

/** Ends this device's session in the database. The cookie is cleared once the session has ended there (or there was
 *  none, or its token no longer opens anything): a sign-out the database never took is answered as an error with the
 *  cookie kept, so the page says so and stays signed in, and the tap can be repeated. */
async function logout(req: Request, env: Env): Promise<Response> {
  const s = sessionOf(req);
  if (s) {
    const r = await callDb(env, req, "vendor_logout", { p_uid: String(s.id), p_token: s.token });
    if (!r.ok && r.code !== "BAD_TOKEN") return fail(r.code, r.status);
  }
  return json({ ok: true }, 200, clearCookie());
}

async function rpc(req: Request, env: Env, name: string): Promise<Response> {
  if (!RPCS.has(name)) return fail("NOT_FOUND", 404);
  const s = sessionOf(req);
  // Without a session, "who am I" is answered, not refused: the page asks it on every load, and the
  // 401 was an error in the browser's console for everyone signed out. Any other call is refused.
  if (!s) return name === "vendor_me" ? json({ signedIn: false }, 200, clearCookie()) : fail("BAD_TOKEN", 401, clearCookie());
  const read = await readBody(req, name === "vendor_arrival_save" ? PHOTO_BODY_LIMIT : RPC_BODY_LIMIT);
  if ("error" in read) return read.error;
  // Who is asking comes from the cookie only, whatever the body says.
  const args: Record<string, unknown> = { ...read.body, p_uid: s.id, p_token: s.token };
  const r = await callDb(env, req, name, args);
  if (!r.ok) return fail(r.code, r.status, r.code === "BAD_TOKEN" ? clearCookie() : undefined);
  if (name === "vendor_set_password") {
    // A new password signs every other device out and hands this one a new token: {token} (or, from a
    // database before 20261004130000, the token itself). A wrong current password is ANSWERED as
    // {error: "BAD_PASSWORD"}, so the database keeps its count of failed tries.
    const d = r.data as { token?: unknown; error?: unknown } | string | null;
    if (d && typeof d === "object" && typeof d.error === "string") return fail(knownStatus(d.error) !== null ? d.error : "BAD_PASSWORD", 400);
    const token = typeof d === "string" ? d : d && typeof d === "object" && typeof d.token === "string" ? d.token : "";
    if (!token) return fail("SERVER", 502);
    return json({ ok: true }, 200, setCookie({ id: s.id, token }));
  }
  return json(r.data ?? null);
}

/** The calendar link opens in place of the portal, so a file that cannot be made is answered with a page, not a line of
 *  text: the portal's words in its language and the way back, on the 404 page's card (static/404.html). Nothing of the
 *  request goes into it but the language, one of LANGS. */
function noCalendarFile(lang: Lang, status: number): Response {
  const w = (k: Key) => fmt(lang, k);
  return new Response(`<!doctype html>
<html lang="${lang}" dir="${LANGS.some((l) => l.code === lang && l.rtl) ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${w("calAdd")} · ${w("appName")}</title>
<link rel="icon" href="/favicon.png" type="image/png">
<link rel="stylesheet" href="/app.css">
</head>
<body>
<div id="app" data-screen="signin">
<main id="main" class="narrow">
  <section class="card" aria-labelledby="cal-h">
    <img class="signin-logo" src="/site/logo-dark.png" alt="MicroMobility" width="32" height="34">
    <p class="eyebrow">${w("portalName")}</p>
    <h1 id="cal-h">${w("calAdd")}</h1>
    <p class="lede">${w("errServer")}</p>
    <div class="actions"><a class="btn btn-primary" href="/#bookings"><span>${w("navBookings")}</span></a></div>
  </section>
</main>
</div>
</body>
</html>
`, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

/** GET /cal/<booking>.ics[?series=1][&lang=ar]: a confirmed breakfast, or every confirmed date still ahead of its series,
 *  as a calendar file. Only this venue's own dates, read with its session, over the plan's whole horizon as My bookings
 *  reads them (400 days a call). Signed out, with a password still to choose, or for a date that is no longer confirmed
 *  it goes to the portal: the sign-in, the password, or My bookings, which draws the date as it now stands. */
async function calendarFile(req: Request, env: Env, booking: number): Promise<Response> {
  const url = new URL(req.url);
  const asked = url.searchParams.get("lang");
  const lang = LANGS.find((l) => l.code === asked)?.code ?? "en";
  const portal = () => new Response(null, { status: 302, headers: { Location: `${url.origin}/#bookings`, "Cache-Control": "no-store" } });
  const s = sessionOf(req);
  if (!s) return portal();
  const who = { p_uid: s.id, p_token: s.token };
  const refused = (r: { status: number; code: string }) => (r.code === "BAD_TOKEN" || r.code === "MUST_CHANGE" ? portal() : noCalendarFile(lang, r.status));
  const m = await callDb(env, req, "vendor_me", who);
  if (!m.ok) return refused(m);
  const me = m.data as Me | null;
  if (!me?.venue || !me.today) return noCalendarFile(lang, 502);
  const parts = await Promise.all(spans(me.today, addDays(me.today, Math.max(CAL_SPAN, me.tier?.horizon_days || 0)), CAL_SPAN)
    .map(([a, b]) => callDb(env, req, "vendor_calendar", { ...who, p_from: a, p_to: b })));
  const days: CalDay[] = [];
  for (const r of parts) {
    if (!r.ok) return refused(r);
    if (Array.isArray(r.data)) days.push(...(r.data as CalDay[]));
  }
  const events = breakfastsOf(days, booking, url.searchParams.get("series") === "1");
  if (!events.length) return portal();
  const v = me.venue;
  const text = breakfastIcs(events, { lang, venue: lang === "ar" && v.name_ar ? v.name_ar : v.name, map: v.map_url || "", phone: MM_PHONE_TEXT, url: `${url.origin}/#bookings` });
  return new Response(text, { headers: {
    "Content-Type": "text/calendar; charset=utf-8",
    // inline: an iPhone opens it straight into its calendar; other browsers save it, as they cannot show it
    "Content-Disposition": `inline; filename="micromobility-breakfast-${booking}.ics"`,
    "Cache-Control": "no-store",
  } });
}

/** Whether the website's Business page shows "Host a breakfast" (apps/web content/pages/business.ts `host`): the page is
 *  switched on and staff have written both what a host gives and what it gets. The sign-in page links to it only then. */
async function hostOpen(env: Env): Promise<boolean> {
  try {
    const res = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, "")}/rest/v1/site_content?select=key,value&key=in.(page.business.visible,site.coming_soon,business.host.gives,business.host.gets)`, {
      headers: { ...publicKeyHeaders(env.SUPABASE_ANON_KEY), Accept: "application/json" }, signal: AbortSignal.timeout(3000),
    });
    const rows = (res.ok ? await res.json() : []) as { key: string; value: unknown }[];
    const at = new Map(rows.map((r) => [r.key, r.value]));
    const said = (k: string) => { const v = at.get(k) as { en?: unknown; ar?: unknown } | undefined; return [v?.en, v?.ar].some((x) => typeof x === "string" && !!x.trim()); };
    return at.get("page.business.visible") === true && at.get("site.coming_soon") === false && said("business.host.gives") && said("business.host.gets");
  } catch { return false; }
}

async function route(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
    if (req.method !== "POST") return fail("METHOD", 405);
    if (url.pathname === "/api/csp-report") return takeCspReport(req, () => withinTries(req, env, "csp-report"));
    if (!sameOrigin(req)) return fail("ORIGIN", 403);
    if (url.pathname === "/api/login") return login(req, env);
    if (url.pathname === "/api/logout") return logout(req, env);
    if (url.pathname === "/api/host") return json({ on: await hostOpen(env) });
    const m = /^\/api\/rpc\/([a-z_]{1,40})$/.exec(url.pathname);
    if (m) return rpc(req, env, m[1]);
    return fail("NOT_FOUND", 404);
  }
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
  const cal = /^\/cal\/(\d{1,15})\.ics$/.exec(url.pathname);
  if (cal) return calendarFile(req, env, Number(cal[1]));
  if (!env.ASSETS) return new Response("Not found", { status: 404 });
  return env.ASSETS.fetch(req);
}

/** Every answer, with the security headers. An error is told, then thrown on to Cloudflare's own error page as before. */
export async function handle(req: Request, env: Env): Promise<Response> {
  try {
    return secure(await route(req, env));
  } catch (e) {
    await tellPortalError("Vendor portal", e, req, env);
    throw e;
  }
}
