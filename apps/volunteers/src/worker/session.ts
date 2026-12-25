// The volunteer's session cookie. A volunteer signs in with their MicroMobility account, and the
// account's token never reaches page scripts: the Worker keeps it in an HttpOnly cookie and adds it
// to every database call itself. Host-only on purpose (no Domain attribute): a cookie scoped to the
// whole of micromobility.sa would also be sent to the main website.

// A name that starts with __Host- is taken by a browser from this address alone, over HTTPS: any other host under
// micromobility.sa could set the plain one for the whole domain, and a volunteer was then in someone else's account.
export const COOKIE = "__Host-mm_volunteer";
/** The name until 2026-12-25: read for one session's lifetime more, so nobody is signed out, and then never again. */
export const OLD_COOKIE = "mm_volunteer";
export const OLD_COOKIE_UNTIL = Date.parse("2027-02-01T00:00:00+03:00");
export const MAX_AGE = 30 * 24 * 3600;

export type Session = { id: string; token: string };

export function encodeSession(s: Session): string {
  return `${s.id}~${s.token}`;
}

export function decodeSession(v: string | null | undefined): Session | null {
  if (!v) return null;
  const m = /^([A-Za-z0-9_-]{1,64})~([A-Za-z0-9_-]{16,200})$/.exec(v);
  return m ? { id: m[1], token: m[2] } : null;
}

/** The value of one cookie from a Cookie header. Only plain spaces are cut from its name: one that starts with another
 *  kind of space is another name to a browser, which takes it from any host. */
export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).replace(/^ +/, "") === name) return part.slice(i + 1).trim();
  }
  return null;
}

export function setCookie(s: Session): string {
  return `${COOKIE}=${encodeSession(s)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${MAX_AGE}`;
}

export function clearCookie(): string {
  return `${COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`;
}

export function sessionOf(req: Request, now: number = Date.now()): Session | null {
  const header = req.headers.get("cookie");
  return decodeSession(readCookie(header, COOKIE) ?? (now < OLD_COOKIE_UNTIL ? readCookie(header, OLD_COOKIE) : null));
}

/** The answer to a browser that still sends the old name (index.ts). The old one goes whenever the answer sets or clears
 *  the session, and the session gets its new name with volunteer_me, the question every page load starts with: with any
 *  other answer, one still on its way at a sign-out would sign in again. */
export function renamed(req: Request, res: Response, now: number = Date.now()): Response {
  const header = req.headers.get("cookie");
  if (readCookie(header, OLD_COOKIE) === null) return res;
  const set = res.headers.getSetCookie().some((c) => c.startsWith(`${COOKIE}=`));
  const first = !set && res.ok && readCookie(header, COOKIE) === null && new URL(req.url).pathname === "/api/rpc/volunteer_me";
  const session = first ? sessionOf(req, now) : null;
  if (!set && !session) return res;
  const out = new Response(res.body, res);
  if (session) out.headers.append("Set-Cookie", setCookie(session));
  out.headers.append("Set-Cookie", `${OLD_COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`);
  return out;
}

// A hand-over this browser did not start itself is not a sign-in yet: its session waits here, out of the page's reach,
// until the person says yes to the account's name (/api/handoff/take), and is gone in ten minutes otherwise.
export const HELD = "__Secure-mm_volunteer_ho"; // sent to /api/handoff alone, which __Host- does not allow
export function holdCookie(s: Session): string {
  return `${HELD}=${encodeSession(s)}; HttpOnly; Secure; SameSite=Strict; Path=/api/handoff; Max-Age=600`;
}
export function dropHeldCookie(): string {
  return `${HELD}=; HttpOnly; Secure; SameSite=Strict; Path=/api/handoff; Max-Age=0`;
}
export function heldOf(req: Request): Session | null {
  return decodeSession(readCookie(req.headers.get("cookie"), HELD));
}
