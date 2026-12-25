import { ACCOUNT_COOKIE, ACCOUNT_MAX_AGE, HANDOFF_START_COOKIE, OFF_COOKIE, PENDING_COOKIE, decodeSession } from "./account-core";

// The names the session cookies have in a browser. A cookie whose name starts with __Host- is taken by a browser only
// from the site's own address, over HTTPS, for the whole site; __Secure- only over HTTPS (for the two sent to a few
// addresses, which __Host- does not allow). Any other host under micromobility.sa, the old mail host among them, could
// set a plain "mm_acct" for the whole domain, and a rider was then in someone else's account.
//
// The site's own code goes on knowing them by their plain names (lib/account-core.ts, lib/handoff.ts); the front Worker
// (edge/front.js), which every request passes, changes them on the way in and on the way out. It is done there, not in
// the site, because the front decides by these names what may be kept for everyone (lib/page-cache.ts), and CI puts the
// site up before the front: for that minute the site would write a name the front did not know, and a signed-in rider's
// page could be kept and given to others. `next dev` and `next start` have no front, so there a browser holds the plain
// names.
//
// The change of name (2026-12-25): a rider signed in before it still sends the plain cookie. It is read for one
// session's lifetime, 30 days, and given its new name with the next page. From OLD_NAMES_UNTIL on a plain one is
// dropped here whoever set it, so the site never reads one again.
export const OLD_NAMES_UNTIL = Date.parse("2027-02-01T00:00:00+03:00");

/** The site's name for each cookie, and the browser's. */
export const BROWSER_NAMES: ReadonlyMap<string, string> = new Map([
  [ACCOUNT_COOKIE, `__Host-${ACCOUNT_COOKIE}`],
  ["mm_acct_next", "__Host-mm_acct_next"], // lib/handoff.ts HANDOFF_COOKIE (that file calls the database, which the front never does)
  [PENDING_COOKIE, `__Secure-${PENDING_COOKIE}`],
  [HANDOFF_START_COOKIE, `__Secure-${HANDOFF_START_COOKIE}`],
]);
const SITE_NAMES: ReadonlyMap<string, string> = new Map([...BROWSER_NAMES].map(([site, browser]) => [browser, site]));

const blank = (c: string) => c === " " || c === "\t";
/** Without the spaces and tabs around it, and no other kind of space: a name that starts with one of those is another
 *  name to a browser, which takes it from any host, while the site's own reading (trim) would see the bare name. */
function unspaced(s: string): string {
  let from = 0, to = s.length;
  while (from < to && blank(s[from])) from++;
  while (to > from && blank(s[to - 1])) to--;
  return s.slice(from, to);
}

type Part = { text: string; name: string; value: string | null };
/** A Cookie header's cookies. */
const partsOf = (header: string | null): Part[] => (header || "").split(";").map((p) => {
  const text = unspaced(p), i = text.indexOf("=");
  return { text, name: i < 0 ? text : unspaced(text.slice(0, i)), value: i < 0 ? null : text.slice(i + 1) };
}).filter((p) => p.text);

/** The plain cookies still read: the first of each name, where the browser does not hold it under its new one. */
function oldOnes(parts: Part[], now: number): Map<string, string> {
  const out = new Map<string, string>();
  if (now >= OLD_NAMES_UNTIL) return out;
  const renamed = new Set(parts.map((p) => SITE_NAMES.get(p.name)));
  for (const p of parts) if (p.value !== null && BROWSER_NAMES.has(p.name) && !renamed.has(p.name) && !out.has(p.name)) out.set(p.name, p.value);
  return out;
}

/** Logged out in the booking app, or here with no signal to tell the server (lib/account-core.ts OFF_COOKIE): whatever
 *  session the browser still sends is no sign-in, for the page and for what the edge may answer alike. */
const isOff = (parts: Part[]) => parts.some((p) => p.name === OFF_COOKIE && p.value === "1");

/** The request as the site reads it: its own cookies under its own names, each once, and none another host could have set. */
export function siteCookies(req: Request, now: number = Date.now()): Request {
  const header = req.headers.get("cookie") || "";
  const parts = partsOf(header), old = oldOnes(parts, now), done = new Set<string>(isOff(parts) ? [ACCOUNT_COOKIE] : []);
  const next = parts.flatMap((p) => {
    const bare = p.name.trim();
    if (!BROWSER_NAMES.has(bare) && !SITE_NAMES.has(bare)) return [p.text];
    const name = SITE_NAMES.get(p.name) ?? (old.has(p.name) ? p.name : null);
    if (name === null || p.value === null || done.has(name)) return [];
    done.add(name);
    return [`${name}=${p.value}`];
  }).join("; ");
  if (next === header) return req;
  const out = new Request(req);
  if (next) out.headers.set("cookie", next);
  else out.headers.delete("cookie");
  return out;
}

const cookieLine = (name: string, value: string, maxAge: number, path = "/") => `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
/** A page drawn for one visitor, the answer an old session gets its new name with. Not the API's: one still on its way
 *  when the rider signs out would sign them in again. */
const isPage = (res: Response) => (res.headers.get("content-type") || "").includes("text/html") && !/\bpublic\b/i.test(res.headers.get("cache-control") || "");

/** The answer as the browser takes it: the site's cookies under the browser's names, a plain one it still held gone, and,
 *  with a page, the session of a rider signed in before the change under its new name. */
export function browserCookies(req: Request, res: Response, now: number = Date.now()): Response {
  const parts = partsOf(req.headers.get("cookie")), plain = new Set(parts.map((p) => p.name));
  const lines = res.headers.getSetCookie(), nameOf = (line: string) => line.slice(0, Math.max(0, line.indexOf("="))).trim();
  const next = lines.flatMap((line) => {
    const name = nameOf(line), browser = BROWSER_NAMES.get(name);
    if (!browser) return [line];
    const path = /;\s*path=([^;]*)/i.exec(line)?.[1].trim() || "/";
    return [browser + line.slice(line.indexOf("=")), ...(plain.has(name) ? [cookieLine(name, "", 0, path)] : [])];
  });
  const session = isOff(parts) ? undefined : oldOnes(parts, now).get(ACCOUNT_COOKIE);
  if (session && decodeSession(session) && isPage(res) && !lines.some((line) => nameOf(line) === ACCOUNT_COOKIE)) {
    next.push(cookieLine(BROWSER_NAMES.get(ACCOUNT_COOKIE) as string, session, ACCOUNT_MAX_AGE), cookieLine(ACCOUNT_COOKIE, "", 0));
  }
  if (next.length === lines.length && next.every((line, i) => line === lines[i])) return res;
  const out = new Response(res.body, res);
  out.headers.delete("set-cookie");
  for (const line of next) out.headers.append("set-cookie", line);
  return out;
}
