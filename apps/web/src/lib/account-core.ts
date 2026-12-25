// Signing in on micromobility.sa with a Micromobility (booking app) account - the parts that are
// plain logic, kept apart from the cookie and network code so they can be tested.
//
// The session is the account's own booking-app session: customer_login hands back the account's
// live token (it reuses it, so signing in here signs nobody out elsewhere), and the site keeps
// it in an HttpOnly cookie that page scripts cannot read. Signing out forgets this
// browser's cookies and keys, here and in the booking app (lib/keep.ts) - clearing the token would sign the rider out of the booking app on every device.
//
// These are the site's own names for its cookies. A browser holds them as __Host-mm_acct, __Secure-mm_pwd ..., so no
// other host can set one: the front Worker changes the names on the way in and out (lib/cookie-names.ts).

export const ACCOUNT_COOKIE = "mm_acct";
export const ACCOUNT_MAX_AGE = 30 * 24 * 3600;
/** A sign-in with a password staff issued (a temporary one: must_change_pwd) is not a session yet:
 *  it is held in this cookie - HttpOnly too, sent to the account routes only, for ten minutes -
 *  while the rider chooses their own password (api/account/password), as the booking app asks
 *  before anything else (_pwdMustCheck). */
export const PENDING_COOKIE = "mm_pwd";
export const PENDING_MAX_AGE = 600;
export const PENDING_PATH = "/api/account";
/** This browser asked for a hand-back: the sign-in's Create account and Forgot password (components/account/HandoffLink)
 *  note it as the rider leaves for the booking app - a cookie sent to the hand-back route only, half an hour. A
 *  hand-back link this browser did not ask for (anyone can make one from their own account and pass it on) never signs
 *  it in without asking first (api/account/handoff; bug hunt 2026-11-18). */
export const HANDOFF_START_COOKIE = "mm_ho_go";
export const HANDOFF_START_MAX_AGE = 1800;
export const HANDOFF_START_PATH = "/api/account/handoff";
/** Since bug hunt 2026-12-09 (web-app-api0-1) the note is a random nonce the server sets (HttpOnly, api/account/handoff/start)
 *  and also sends in the booking-app link (?hn=); the booking app carries it back on its hand-back, and only a hand-back
 *  whose ?hn= equals this browser's note signs in without asking. A code made for another account and passed on as a
 *  link carries no nonce of this browser's. */
export const HANDOFF_NONCE_PARAM = "hn";
export const HANDOFF_NONCE = /^[0-9a-f]{32}$/;

/** The sign-in this site's own server keeps (lib/keep.ts; 2026-12-27), so a rider stays signed in for 400 days and is known
 *  on both sites. KEEP_COOKIE is the key, which no script reads. IN_COOKIE holds no secret: which of the two sites hold a
 *  key in this browser, one letter each (b the booking app, w this site), for both sites and their pages to read.
 *  OFF_COOKIE = 1: logged out in the booking app, or here with no signal: ACCOUNT_COOKIE counts as signed out until the
 *  next sign-in takes it away (the front Worker leaves it out of the request, lib/cookie-names.ts). These are the
 *  browser's own names: no other host can set the two that begin with __Host-, and a plain one is never read for them. */
export const KEEP_COOKIE = "__Host-mm_keep";
export const IN_COOKIE = "mm_in";
export const OFF_COOKIE = "__Host-mm_off";
export const KEEP_MAX_AGE = 400 * 24 * 3600;

export type Session = { id: string; token: string };

export function encodeSession(s: Session): string {
  return `${encodeURIComponent(s.id)}~${s.token}`;
}

export function decodeSession(v: string | undefined | null): Session | null {
  if (!v) return null;
  const i = v.lastIndexOf("~");
  if (i <= 0) return null;
  let id = "";
  try { id = decodeURIComponent(v.slice(0, i)); } catch { return null; }
  const token = v.slice(i + 1);
  return id.length <= 100 && /^[A-Za-z0-9_-]{16,200}$/.test(token) ? { id, token } : null;
}

/** A queue_entries row as the account's own my_bookings returns it (the whole row). My Account
 *  reads it as the booking app's ticket (lib/tickets.ts). */
export type BookingRow = Record<string, unknown>;

/** Only this site's own pages may ask to sign in or out (a plain same-origin check). */
export function sameOrigin(origin: string | null, requestUrl: string): boolean {
  try { return !!origin && origin === new URL(requestUrl).origin; } catch { return false; }
}

/** The Set-Cookie value that keeps a session (or, with "" and 0, forgets it). */
export const sessionCookie = (value: string, maxAge: number = ACCOUNT_MAX_AGE) =>
  `${ACCOUNT_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

type Answer = { status: number; data: unknown; message: string };

/** customer_pwd_state's answer (lib/account.ts rpcServer's shape): true when the account's
 *  password is a temporary one to replace; false when it is not, or when the database has no such
 *  function (404: a sign-in is never held by a function that is not there, as in the booking app);
 *  null when it could not be asked or did not answer true or false - any other refusal (a 429, a 401
 *  or 403) holds the sign-in, as the forms' shared account step does (forms/shared/account.js: a
 *  check that did not answer never lets a temporary password through). */
export function mustChange(r: Pick<Answer, "status" | "data">): boolean | null {
  if (r.status === 404) return false;
  if (r.status >= 200 && r.status < 300 && typeof r.data === "boolean") return r.data;
  return null;
}

/** customer_set_own_password's answer: the session token it hands back (the old one stops
 *  working), or why not - the same password as the temporary one, one the password rule refuses,
 *  a held sign-in whose session ended (sign in again), nothing to change any more (staff cleared
 *  the mark meanwhile: the held session stands), or no answer. */
export type PwdAnswer = { token: string } | { error: "same" | "weak" | "expired" | "done" | "generic" };
export function pwdAnswer(r: Answer): PwdAnswer {
  if (/SAME_PASSWORD/.test(r.message)) return { error: "same" };
  if (/WEAK_PASSWORD/.test(r.message)) return { error: "weak" };
  if (/BAD_TOKEN/.test(r.message)) return { error: "expired" };
  if (/NO_CHANGE_DUE/.test(r.message)) return { error: "done" };
  if (r.status >= 200 && r.status < 300 && typeof r.data === "string" && /^[A-Za-z0-9_-]{16,200}$/.test(r.data)) return { token: r.data };
  return { error: "generic" };
}
