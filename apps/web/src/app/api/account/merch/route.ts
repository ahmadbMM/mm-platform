import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { jsonCapped, TOO_BIG } from "@/lib/capped-body";
import { emAbsent } from "@/lib/emergency";
import { cookieValue } from "@/lib/live";
import { merchRefusal, orderBody, refOf, stockLines } from "@/lib/merch";
import { readMerchFor } from "@/lib/merch-server";
import { withinLimit } from "@/lib/rate-limit";
import { crossSiteRead } from "@/lib/cross-site";

// The MMC x KAUST collection (micromobility.sa/merch, lib/merch.ts; rentals migration 2026120212xxxx_merch_kaust), through
// the booking app's own functions with the account cookie's id and token, as its collection page does:
//   GET  {ok: true, signedIn, merch} (merch as lib/merch.ts reads it): customer_merch for a signed-in rider (their price, the bank details, their orders),
//        merch_public otherwise; {ok: false, error: "absent"} while the database has neither.
//   POST {action: "order", lines, pickup, proof, proofName?, ref?, total?}: customer_merch_order, with the reference the page made
//        for the transfer note (the database keeps it when free, else makes another: the answer's is the one). The prices are the database's (the
//        rider's tier), never the page's; the receipt (a picture the page made small, or a PDF of 2 MB at most, as a
//        data: URL) is required. Answers {ok: true, ref, total}, or {ok: false, error, lines?}: "invalid" for a body it
//        cannot read, "signin", "closed", "stock" (with the sold-out lines), "proof", "reused" (the same receipt on
//        another order), "pickup" (the KAUST Triathlon's collection is over), "price" (with
//        `total`, what the order comes to now: not the one the page showed and sent, 2026-12-25), "limit"
//        (three orders already wait for the check), "absent", "busy" or "generic".
//   POST {action: "cancel", ref}: customer_merch_cancel, while the order waits; "gone" once it no longer does.
// Only this site's pages may post; a connection sends 30 a minute at most.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });
// the receipt (3 MB at most, as the database takes it) with the rest of the body
const MAX_BODY = 3_200_000;

export async function GET(req: Request) {
  const foreign = crossSiteRead(req);
  if (foreign) return foreign;
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  // signed out too, by the connection: every read here is one of the database
  if (!(await withinLimit(req, "account-check", undefined, acct?.id))) return json({ ok: false, error: "busy" }, 429);
  const { merch, signedIn } = await readMerchFor(acct);
  if (!merch) return json({ ok: false, error: "absent" }, 404);
  return json({ ok: true, signedIn, merch });
}

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  if (Number(req.headers.get("content-length") || 0) > MAX_BODY) return json({ ok: false, error: "invalid" }, 413);
  if (!(await withinLimit(req, "account-save", undefined, acct.id))) return json({ ok: false, error: "busy" }, 429);
  // read no further than MAX_BODY: a chunked body has no Content-Length for the check above
  const body = await jsonCapped(req, MAX_BODY);
  if (body === TOO_BIG) return json({ ok: false, error: "invalid" }, 413);
  const action = body && typeof body === "object" ? (body as { action?: unknown }).action : null;

  let r: Awaited<ReturnType<typeof rpcServer<unknown>>>;
  if (action === "cancel") {
    const ref = refOf((body as { ref?: unknown }).ref);
    if (!ref) return json({ ok: false, error: "invalid" }, 400);
    r = await rpcServer<unknown>("customer_merch_cancel", { p_id: acct.id, p_token: acct.token, p_ref: ref });
  } else if (action === "order") {
    const b = orderBody(body);
    if (!b) return json({ ok: false, error: "invalid" }, 400);
    r = await rpcServer<unknown>("customer_merch_order",
      { p_id: acct.id, p_token: acct.token, p_lines: b.lines, p_pickup: b.pickup, p_proof: b.proof, p_proof_name: b.proofName, p_ref: b.ref,
        ...(b.total === null ? {} : { p_total: b.total }) }, 20_000); // named only when the page sent it: an older function has no p_total
  } else return json({ ok: false, error: "invalid" }, 400);

  if (r.status === 0 || r.status >= 500) return json({ ok: false, error: "generic" }, 502);
  if (r.status >= 400) {
    if (emAbsent(r)) return json({ ok: false, error: "absent" }, 404);
    if (/RATE_LIMITED/.test(r.message)) return json({ ok: false, error: "busy" }, 429);
    const e = merchRefusal(null, `${r.message} ${r.details ?? ""}`);
    return json({ ok: false, error: e }, e === "signin" ? 401 : e === "generic" ? 502 : 409);
  }
  const d = r.data && typeof r.data === "object" ? (r.data as Record<string, unknown>) : null;
  if (d && d.ok === true) {
    if (action === "cancel") return json({ ok: true });
    const ref = refOf(d.ref);
    return ref ? json({ ok: true, ref, total: Number(d.total) || 0 }) : json({ ok: false, error: "generic" }, 502);
  }
  if (r.data == null) return json({ ok: false, error: "signin" }, 401); // null: a token the database refused
  const e = merchRefusal(d);
  return json({ ok: false, error: e, ...(e === "stock" ? { lines: stockLines(d) } : e === "price" ? { total: Number(d?.total) || 0 } : {}) }, e === "signin" ? 401 : e === "generic" ? 502 : 409);
}
