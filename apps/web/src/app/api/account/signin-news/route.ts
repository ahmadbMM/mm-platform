import { ACCOUNT_COOKIE, ACCOUNT_MAX_AGE, encodeSession, type Session } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { bodyOf, json, meteredSession, unreachable } from "@/lib/account-route";
import { DEVICE_COOKIE, deviceIn } from "@/lib/device";
import { cookieLine } from "@/lib/handoff";
import { keepSignIn } from "@/lib/keep";
import { cookieValue } from "@/lib/live";

// POST /api/account/signin-news {id}: "Not me" beside a sign-in on a new device in Updates (lib/device.ts), as the
// booking app has it. Every other device is signed out first (customer_sign_out_all, which gives this one a new token);
// then the notice goes and staff read that it was not the rider (customer_signin_news); the page goes on to the new
// password. The answer is {ok: true}, or {ok: false, error}: signin, busy, invalid, generic (nothing was changed, or it
// is not known: the notice stays, and the button can be pressed again).
//
// The new token comes only with the answer, and one lost on the way here would sign the rider out with everybody else.
// So a one-time code is taken first (customer_handoff_create), which opens whatever token the account has by then.
export const dynamic = "force-dynamic";

const hex = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{48}$/.test(v);

async function othersOut(s: Session): Promise<Session | "signin" | "generic"> {
  const a = { p_id: s.id, p_token: s.token };
  const h = await rpcServer<string>("customer_handoff_create", a, 3000);
  if (h.status !== 200) return "generic";
  const r = await rpcServer<{ ok?: unknown; error?: unknown; session_token?: unknown }>("customer_sign_out_all", a);
  if (r.data?.ok === true && hex(r.data.session_token)) return { id: s.id, token: r.data.session_token };
  if (r.data?.ok === false && r.data.error === "signin") return "signin";
  if (!hex(h.data) || !(unreachable(r) || r.status === 200)) return "generic";
  const q = await rpcServer<{ id?: unknown; session_token?: unknown }[]>("customer_handoff_redeem", { p_code: h.data }), row = Array.isArray(q.data) ? q.data[0] : null;
  return row?.id === s.id && hex(row.session_token) && row.session_token !== s.token ? { id: s.id, token: row.session_token } : "generic";
}

export async function POST(req: Request) {
  const w = await meteredSession(req);
  if ("refuse" in w) return w.refuse;
  const id = Number((await bodyOf(req)).id), dev = deviceIn(cookieValue(req.headers.get("cookie"), DEVICE_COOKIE));
  if (!Number.isSafeInteger(id) || id < 1 || !dev) return json({ ok: false, error: "invalid" }, 400);
  const s = await othersOut(w.session);
  if (typeof s === "string") return json({ ok: false, error: s }, s === "signin" ? 401 : 502);
  await rpcServer<unknown>("customer_signin_news", { p_id: s.id, p_token: s.token, p_device: dev.id, p_not_me: id }, 3000);
  const res = json({ ok: true });
  for (const c of [cookieLine(ACCOUNT_COOKIE, encodeSession(s), ACCOUNT_MAX_AGE), ...(await keepSignIn(req, s))]) res.headers.append("set-cookie", c);
  return res;
}
