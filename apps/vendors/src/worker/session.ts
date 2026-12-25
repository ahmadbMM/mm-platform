// The venue's session cookie. The token never reaches page scripts: the Worker keeps it in an
// HttpOnly cookie and adds it to every database call itself.
//
// Host-only on purpose (no Domain attribute): the portal's address is not decided yet, and a
// cookie scoped to the whole of micromobility.sa would also be sent to the main website.

// A name that starts with __Host- is taken by a browser from this address alone, over HTTPS: any other host under
// micromobility.sa could set the plain one for the whole domain, and a venue was then in someone else's account.
export const COOKIE = "__Host-mm_vendor";
/** The name until 2026-12-25: read for one session's lifetime more, so nobody is signed out, and then never again. */
export const OLD_COOKIE = "mm_vendor";
export const OLD_COOKIE_UNTIL = Date.parse("2027-02-01T00:00:00+03:00");
export const MAX_AGE = 30 * 24 * 3600;

export type Session = { id: number; token: string };

export function encodeSession(s: Session): string {
  return `${s.id}~${s.token}`;
}

export function decodeSession(v: string | null | undefined): Session | null {
  if (!v) return null;
  const m = /^(\d{1,18})~([A-Za-z0-9_-]{16,200})$/.exec(v);
  if (!m) return null;
  const id = Number(m[1]);
  return Number.isSafeInteger(id) && id > 0 ? { id, token: m[2] } : null;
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
 *  the session, and the session gets its new name with vendor_me, the question every page load starts with: with any
 *  other answer, one still on its way at a sign-out would sign in again. */
export function renamed(req: Request, res: Response, now: number = Date.now()): Response {
  const header = req.headers.get("cookie");
  if (readCookie(header, OLD_COOKIE) === null) return res;
  const set = res.headers.getSetCookie().some((c) => c.startsWith(`${COOKIE}=`));
  const first = !set && res.ok && readCookie(header, COOKIE) === null && new URL(req.url).pathname === "/api/rpc/vendor_me";
  const session = first ? sessionOf(req, now) : null;
  if (!set && !session) return res;
  const out = new Response(res.body, res);
  if (session) out.headers.append("Set-Cookie", setCookie(session));
  out.headers.append("Set-Cookie", `${OLD_COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`);
  return out;
}
