import { ACCOUNT_COOKIE, ACCOUNT_MAX_AGE, HANDOFF_NONCE, HANDOFF_NONCE_PARAM, HANDOFF_START_COOKIE, HANDOFF_START_PATH, decodeSession, encodeSession, sameOrigin } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { ASK_BACK_COOKIE, ASK_BACK_PATH, askBack } from "@/lib/ask";
import { HANDOFF_COOKIE, HANDOFF_MAX_AGE, cookieLine, sessionProfile } from "@/lib/handoff";
import { keepGone, keepSignIn, openKeep } from "@/lib/keep";
import { cookieValue } from "@/lib/live";

// The booking app hands a rider back here signed in: after they sign up or reset a password
// there (it was opened with ?handoff=site from the account page), it sends them to
// /api/account/handoff?code=<one-time code>. The code (48 hex characters, two
// minutes, one use; customer_handoff_redeem) is traded for the session, kept in the same HttpOnly
// cookie a sign-in here sets, and the rider lands on their account, which says whom they are signed
// in as (?handoff=done). A code that is used, unknown or late lands them on the sign-in instead.
//
// A code is anyone's to pass on (lib/handoff.ts): when ANOTHER account is signed in on this browser,
// the session handed over is kept aside (HANDOFF_COOKIE) and the account page asks which account to
// keep; its two buttons POST here, from this site's own page only. A hand-back this browser did not ask for - no note
// from the sign-in's Create account or Forgot password (HANDOFF_START_COOKIE) and none from an Ask page - is kept aside
// the same way when nobody is signed in here: an account's own code, sent to a signed-out rider as a link, signed them
// in as that account without a word, and what they entered next went to it (bug hunt 2026-11-18). The account page
// names the account and asks first.
//
// A rider who left an Ask page to create an account (micromobility.sa/ask; components/ask/AskSignIn.tsx notes the
// page's address in a cookie only this route is sent, for half an hour) lands back on that page, which says whom they
// are signed in as the way the account page does (?handoff=done). Only /ask, /ask/<slug> and /testimonials/write are ever landed on
// (lib/ask.ts askBack); the note is spent by the first hand-back that carries it.
//
// The note is tied to this browser's own hand-over (bug hunt 2026-12-09, web-app-api0-1): api/account/handoff/start sets
// it to a random nonce and puts the same nonce in the booking-app link (?hn=), which the booking app carries back. A
// note with a nonce counts only for the hand-back whose ?hn= matches it; a hand-back with a nonce and no matching note
// is asked about first. Until every link carries one, a hand-back with no nonce and no nonce note is judged as before.
//
// The sign-in this browser's own key keeps (lib/keep.ts, 2026-12-27) is opened first when nobody is signed in: a link for
// another account then asks, as beside any account signed in here, and never takes the kept rider's place in silence. A
// key the database did not answer about counts as somebody's.
export const dynamic = "force-dynamic";

const back = (req: Request, to: string, ...cookies: string[]) => {
  const headers = new Headers({ location: new URL(to, req.url).toString(), "cache-control": "no-store", "referrer-policy": "no-referrer" });
  for (const c of cookies) headers.append("set-cookie", c);
  return new Response(null, { status: 303, headers });
};
const clearHanded = cookieLine(HANDOFF_COOKIE, "", 0);
const clearAsk = `${ASK_BACK_COOKIE}=; Path=${ASK_BACK_PATH}; Max-Age=0; Secure; SameSite=Lax`;
const clearStart = `${HANDOFF_START_COOKIE}=; Path=${HANDOFF_START_PATH}; Max-Age=0; Secure; SameSite=Lax`;

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const code = q.get("code") ?? "";
  // the Ask page this rider left to create an account, when the request carries its note: spent here, whatever comes next
  const note = cookieValue(req.headers.get("cookie"), ASK_BACK_COOKIE);
  // this browser's own Create account / Forgot password, noted as the rider left (spent here too)
  const began = cookieValue(req.headers.get("cookie"), HANDOFF_START_COOKIE);
  const spent = [...(note === null ? [] : [clearAsk]), ...(began === null ? [] : [clearStart])];
  if (!/^[0-9a-f]{48}$/.test(code)) return back(req, "/account", ...spent);
  let now = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE)), unsure = false;
  const held = now ? "none" : await openKeep(req);
  if (typeof held !== "string") now = held.session;
  else if (held === "busy") unsure = true;
  // what the kept key changed goes out with every answer below but a sign-in's, which sets its own
  const kept = typeof held !== "string" ? [cookieLine(ACCOUNT_COOKIE, encodeSession(held.session), ACCOUNT_MAX_AGE), ...held.cookies] : held === "gone" ? keepGone(req) : [];
  const r = await rpcServer<{ id?: string; session_token?: string }[]>("customer_handoff_redeem", { p_code: code });
  const row = Array.isArray(r.data) ? r.data[0] : null;
  if (!row?.id || !row.session_token) return back(req, "/account?handoff=expired", ...kept, ...spent);
  const handed = encodeSession({ id: row.id, token: row.session_token });
  // another account still signed in here (or no answer about it): the account page asks first
  if (unsure || (now && now.id !== row.id && (typeof held !== "string" || (await sessionProfile(now)) !== "none"))) return back(req, "/account", cookieLine(HANDOFF_COOKIE, handed, HANDOFF_MAX_AGE), ...kept, ...spent);
  // a hand-back this browser did not ask for, signed out here: the account page names the account and asks first
  const nonce = began !== null && HANDOFF_NONCE.test(began) ? began : null, sent = q.get(HANDOFF_NONCE_PARAM);
  const asked = nonce !== null || sent !== null ? nonce !== null && sent === nonce : note !== null || began !== null;
  if (!asked && now?.id !== row.id) return back(req, "/account", cookieLine(HANDOFF_COOKIE, handed, HANDOFF_MAX_AGE), ...kept, ...spent);
  const ask = askBack(note);
  return back(req, ask ? `${ask}?handoff=done` : "/account?handoff=done", cookieLine(ACCOUNT_COOKIE, handed, ACCOUNT_MAX_AGE), clearHanded, ...(await keepSignIn(req, { id: row.id, token: row.session_token })), ...spent);
}

/** The account page's answer (a form: do=switch, anything else stays): sign in with the account
 *  handed over, or keep the one signed in. Either way the session kept aside is dropped. */
export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return new Response("Forbidden", { status: 403, headers: { "cache-control": "no-store" } });
  const form = await req.formData().catch(() => null);
  const handed = decodeSession(cookieValue(req.headers.get("cookie"), HANDOFF_COOKIE));
  if (form?.get("do") === "switch" && handed) return back(req, "/account?handoff=done", cookieLine(ACCOUNT_COOKIE, encodeSession(handed), ACCOUNT_MAX_AGE), clearHanded, ...(await keepSignIn(req, handed)));
  return back(req, "/account", clearHanded);
}
