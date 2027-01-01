import { rpcServer } from "@/lib/account";
import { json, meteredSession, unreachable } from "@/lib/account-route";
import { memberCardOf } from "@/lib/member-card";

// POST /api/account/member-card: Replace my card (rentals 20270101150000), with the id and token from the account cookie only.
// The account gets a new code; the old one, and a Wallet pass that carries it, stop working. {ok} or {ok: false, error}:
// many (five times in a day), member (no Community member any more: there is no card), busy (this site's own meter), signin, generic. The page reads the new card itself.
export async function POST(req: Request) {
  const w = await meteredSession(req);
  if ("refuse" in w) return w.refuse;
  const r = await rpcServer<{ ok?: boolean; error?: string }>("customer_card_replace", { p_id: w.session.id, p_token: w.session.token });
  if (unreachable(r) || r.status >= 400 || !r.data) return json({ ok: false, error: "generic" }, 502);
  if (memberCardOf(r.data)) return json({ ok: true });
  if (r.data.error === "denied") return json({ ok: false, error: "signin" }, 401);
  if (r.data.error === "member") return json({ ok: false, error: "member" }, 409);
  return r.data.error === "busy" ? json({ ok: false, error: "many" }, 400) : json({ ok: false, error: "generic" }, 502);
}
