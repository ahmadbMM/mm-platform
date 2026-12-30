import { forVisitor, rpcServer } from "@/lib/account";
import { bodyOf, json, meteredSession, unreachable } from "@/lib/account-route";
import { FRIEND_ERRORS, friendCode, friendIdOk } from "@/lib/friends";
import type { RpcCall } from "@/lib/rpc-types";

// POST /api/account/friends {op, code | id}: My Account's Friends (the booking app's, rentals 20261231180000), with the id
// and token from the account cookie only. op: "peek" says whose code it is, by first name; "connect" connects the two
// accounts; "new" ends the account's code and makes another; "remove" ends a connection; "cancel" takes back a place booked
// for a friend. {ok, first?, code?} or {ok: false, error}: none, self, already, full, busy, late, signin, generic.
export async function POST(req: Request) {
  const w = await meteredSession(req);
  if ("refuse" in w) return w.refuse;
  const b = await bodyOf(req), op = b.op, a = { p_id: w.session.id, p_token: w.session.token };
  let call: RpcCall;
  if (op === "peek" || op === "connect") {
    const code = friendCode(b.code);
    if (!code) return json({ ok: false, error: "none" }, 400);
    call = forVisitor(req, op === "peek" ? "customer_friend_peek" : "customer_friend_connect", { ...a, p_code: code });
  } else if (op === "new") call = ["customer_friend_code", { ...a, p_new: true }];
  else if (op === "remove" && friendIdOk(b.id)) call = ["customer_friend_remove", { ...a, p_link: b.id }];
  else if (op === "cancel" && typeof b.id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(b.id)) call = ["customer_friend_cancel", { ...a, p_entry: b.id }];
  else return json({ ok: false, error: "generic" }, 400);
  const r = await rpcServer<{ ok?: boolean; error?: string; first?: string; code?: string }>(...call);
  if (unreachable(r) || r.status >= 400 || !r.data) return json({ ok: false, error: "generic" }, 502);
  if (r.data.ok === true) return json({ ok: true, ...(typeof r.data.first === "string" ? { first: r.data.first } : {}), ...(typeof r.data.code === "string" ? { code: r.data.code } : {}) });
  const e = String(r.data.error ?? "");
  if (e === "denied") return json({ ok: false, error: "signin" }, 401);
  return json({ ok: false, error: (FRIEND_ERRORS as readonly string[]).includes(e) ? e : op === "cancel" ? "late" : "generic" }, 400);
}
