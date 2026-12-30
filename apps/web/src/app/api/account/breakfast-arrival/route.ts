import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { crossSiteRead } from "@/lib/cross-site";
import type { RpcCall } from "@/lib/rpc-types";
import { arrivalOf } from "@/lib/breakfast-arrival";

// GET /api/account/breakfast-arrival?s=<session>: how riders arrive at a Saturday ride's breakfast (the photo of the
// entrance, where the bikes go, what the venue has), for the account that holds that ride's breakfast pass; {} for anyone
// else and for a venue that has given none, or none approved yet (customer_breakfast_arrival decides, not this route).
const json = (body: unknown, status = 200, cache = "no-store, private") =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": cache } });

/** The function is new with rentals migration 20261231171900: lib/rpc-names.ts lists it once it is generated again. */
const ask = (args: { p_id: string; p_token: string; p_session: string }) => ["customer_breakfast_arrival", args] as unknown as RpcCall;

export async function GET(req: Request) {
  const foreign = crossSiteRead(req);
  if (foreign) return foreign;
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ error: "signin" }, 401);
  const session = new URL(req.url).searchParams.get("s") || "";
  if (!/^[\w-]{1,60}$/.test(session)) return json({ error: "generic" }, 400);
  if (!(await withinLimit(req, "account-check", undefined, acct.id))) return json({ error: "busy" }, 429);
  const r = await rpcServer<Record<string, unknown>>(...ask({ p_id: acct.id, p_token: acct.token, p_session: session }));
  if (r.status !== 200) return json({ error: "generic" }, 502);
  const a = arrivalOf(r.data);
  // The photo is the heavy part: the browser keeps what it read for ten minutes. Nothing yet is asked again.
  return a ? json(a, 200, "private, max-age=600") : json({});
}
