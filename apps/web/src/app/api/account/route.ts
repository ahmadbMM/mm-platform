import { ACCOUNT_COOKIE, ACCOUNT_MAX_AGE, PENDING_COOKIE, PENDING_MAX_AGE, PENDING_PATH, decodeSession, encodeSession, mustChange, sameOrigin } from "@/lib/account-core";
import { forVisitor, rpcServer } from "@/lib/account";
import { normalizePhone, zeroDropped } from "@/lib/rpc-client";
import { passesCheck, withinTries } from "@/lib/sign-in-guard";
import { HANDOFF_COOKIE } from "@/lib/handoff";
import { keepDrop, keepSignIn } from "@/lib/keep";
import { deviceOut, deviceSeen } from "@/lib/device";
import { cookieValue } from "@/lib/live";
import { jsonBody } from "@/lib/capped-body";

// Sign in (POST {identifier, password}) and out (DELETE) with a MicroMobility account. The
// password goes to the booking app's own customer_login (which meters failed tries per email /
// mobile and per account); the session it hands back is kept in an HttpOnly cookie. Only this
// site's own pages may call it, a connection gets a few tries a minute, and a Turnstile check
// rides along once its keys are set (lib/sign-in-guard.ts). customer_login also counts failed tries per network, and
// for a call from this Worker that network is Cloudflare's own, one for every rider of the site: the call names the
// rider's address (lib/account.ts forVisitor), for the database to count in its place once it reads it.
//
// A password staff issued (a temporary one, customer_pwd_state) must be replaced before the
// account is used, as the booking app asks: the sign-in answers must_change and is held, not
// signed in, in a short HttpOnly cookie for api/account/password (components/account/ChangePassword.tsx).
//
// A refused try is explained (2026-12-27, whyRefused): the page says it at the box it is about, with the one button that
// helps. The sign-in is kept by a key of this site's own (lib/keep.ts), which Log out deletes.
//
// The Learn to ride form signs in here too (page: true), for its own page only: the answer carries
// the session (its id and token, its name and email) and no cookie is set - the form keeps it in
// the page, as it keeps an account it makes, and nothing else on the site is signed in.
const cookie = (name: string, value: string, maxAge: number, path = "/") => `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
const json = (body: unknown, status = 200, cookies: string[] = [], headers: Record<string, string> = {}) => {
  const h = new Headers({ "content-type": "application/json", "cache-control": "no-store", ...headers });
  for (const c of cookies) h.append("set-cookie", c);
  return new Response(JSON.stringify(body), { status, headers: h });
};

/** Why the try just refused was refused (customer_login_why: it answers only within two minutes of a refused try on that
 *  identifier, or while it is locked): nobody has it ("none"), the password ("pwd"), an account that never had one
 *  ("nopwd"), a number two accounts share ("shared"), or a lock and when it ends ("locked"; `net`: this connection's, which
 *  a new password does not lift). `n`: how many tries in a row. Nothing when it cannot tell, or a database without it: the
 *  page keeps its one sentence, and never guesses that there is no account. */
const WHY = ["none", "pwd", "nopwd", "shared", "locked"];
async function whyRefused(req: Request, ids: string[]): Promise<Record<string, unknown>> {
  const end = Date.now() + 3500;
  for (const id of ids) {
    const left = end - Date.now();
    if (left < 300) break;
    const { data: d } = await rpcServer<{ ok?: unknown; why?: unknown; until?: unknown; n?: unknown; net?: unknown }>(...forVisitor(req, "customer_login_why", { p_identifier: id }), Math.min(left, 2500));
    if (d?.ok !== true || typeof d.why !== "string" || !WHY.includes(d.why)) continue;
    const until = typeof d.until === "string" && Number.isFinite(Date.parse(d.until)) ? d.until : null;
    if (d.why === "locked" && !until) return {};
    return { why: d.why, n: Number(d.n) || 0, ...(d.why === "locked" ? { until, net: d.net === true } : {}) };
  }
  return {};
}

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  if (!(await withinTries(req))) return json({ ok: false, error: "slow" }, 429, [], { "retry-after": "60" });
  let identifier = "", password = "", check = "", page = false, pad = false;
  try {
    const b = (await jsonBody(req)) as { identifier?: unknown; password?: unknown; check?: unknown; page?: unknown; pad?: unknown };
    identifier = String(b.identifier ?? "").trim().slice(0, 254);
    password = String(b.password ?? "").slice(0, 200);
    check = String(b.check ?? "");
    page = b.page === true;
    pad = b.pad === true;
  } catch { /* empty body */ }
  if (!identifier || !password) return json({ ok: false, error: "missing" }, 400);
  if (!(await passesCheck(req, check, "signin"))) return json({ ok: false, error: "check" }, 403);
  // As the booking app signs in: an email in lower case, a mobile in the stored +966 form. A
  // number typed 05…/5… never matched the stored one, and every try counted toward the lock.
  identifier = identifier.includes("@") ? identifier.toLowerCase() : normalizePhone(identifier);
  const login = (id: string) => rpcServer<{ id?: string; name?: string; email?: string; session_token?: string }[]>(...forVisitor(req, "customer_login", { p_identifier: id, p_pwd: password }));
  let r = await login(identifier);
  // A number that starts with a 0 of its own (+225 07...) is stored without it on an account made in the booking app, or
  // here until 25 December 2026: when it signs nobody in as typed, it is asked for once more that way.
  const bare = zeroDropped(identifier), why = async () => (page ? {} : await whyRefused(req, bare ? [identifier, bare] : [identifier]));
  if (bare && r.status === 200 && !r.data?.[0]?.id) r = await login(bare);
  if (/LOCKED/.test(r.message)) return json({ ok: false, error: "locked", ...(await why()) }, 429);
  const row = Array.isArray(r.data) ? r.data[0] : null;
  if (!row?.id || !row.session_token) {
    if (r.status === 0 || r.status >= 500) return json({ ok: false, error: "generic" }, 502);
    return json({ ok: false, error: "wrong", ...(r.status === 200 ? await why() : {}) }, 401);
  }
  const session = { id: row.id, token: row.session_token };
  const must = mustChange(await rpcServer<boolean>("customer_pwd_state", { p_id: session.id, p_token: session.token }));
  if (must === null) return json({ ok: false, error: "generic" }, 502);
  if (must) return json({ ok: false, error: "must_change" }, 409, [cookie(PENDING_COOKIE, encodeSession(session), PENDING_MAX_AGE, PENDING_PATH)]);
  // this phone or computer is known to the account from now on, and the others hear of it when it was new (lib/device.ts)
  const [seen, kept] = await Promise.all([deviceSeen(req, session, { fresh: true, pad }), page ? [] : keepSignIn(req, session)]);
  if (page) return json({ ok: true, id: session.id, token: session.token, name: row.name || "", email: row.email || "" }, 200, seen.cookies);
  // A session the booking app handed over for an earlier visitor (kept aside, lib/handoff.ts) is
  // dropped: the account page would otherwise offer to switch this rider into that account.
  return json({ ok: true, name: row.name || "" }, 200, [cookie(ACCOUNT_COOKIE, encodeSession(session), ACCOUNT_MAX_AGE), cookie(HANDOFF_COOKIE, "", 0), ...kept, ...seen.cookies]);
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  deviceOut(req, decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE)));
  // The session kept aside by a hand-back goes too: on a shared computer, the next person to sign in
  // was offered "Switch to <the last rider>" for five minutes, and one tap signed them in as them.
  return json({ ok: true }, 200, [cookie(ACCOUNT_COOKIE, "", 0), cookie(PENDING_COOKIE, "", 0, PENDING_PATH), cookie(HANDOFF_COOKIE, "", 0), ...(await keepDrop(req))]);
}
