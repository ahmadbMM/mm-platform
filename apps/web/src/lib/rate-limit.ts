import { getCloudflareContext } from "@opennextjs/cloudflare";
import { clientIp, ipNet } from "./sign-in-guard";

// Requests a script could repeat without end, each costing a log line or database reads: the page
// error reports (/api/log-error) and the pop-ups' checks every page makes for a signed-in rider
// (/api/account/pending-waiver, /api/account/pending-share, /api/account/pending-rating: one count
// for the three), and the waitlist claim page (/api/claim: a token cannot be guessed, but each try is
// a database read), and the feedback form (/api/feedback, Care 2026-12-03: no account, so each send is counted here as
// well as by the database's own day limits), and a Petromin registration's Wallet pass (/api/petromin-pass, "pass": no account,
// each try a call to the booking app and a database read) and the staff preview's token (/api/preview, "preview": each
// made-up token is a question to the database). The Origin check stops another site's pages, not a script. A connection gets 30 of
// each kind a minute (Cloudflare's rate limiter, API_LIMIT in wrangler.jsonc) - far more than a
// rider's pages ask for. With no limiter (a local run) or no address, every request goes through, as
// the sign-in's (lib/sign-in-guard.ts).

type Limiter = { limit(o: { key: string }): Promise<{ success: boolean }> };

function limiter(name: "API_LIMIT" | "API_WIDE_LIMIT" = "API_LIMIT"): Limiter | undefined {
  try { return (getCloudflareContext().env as { API_LIMIT?: Limiter; API_WIDE_LIMIT?: Limiter })[name]; } catch { return undefined; }
}
const wideLimiter = () => limiter("API_WIDE_LIMIT");

/** False once this connection has made the minute's requests of this kind. `who` counts one account on its own
 *  (the Ask pages, "ask": a room answering from one Wi-Fi shares an address, and thirty requests a minute between
 *  them would hold their answers back - each account gets the thirty, a connection with no account shares them).
 *  The signed-in account's checks and actions ("account-check": the pop-ups every page asks for, Wallet, I'm coming, a
 *  bike report...) are counted per account too (bug hunt 2026-11-18: fifteen members on a venue's Wi-Fi used up one
 *  thirty between them, and the pop-ups a rider cannot skip were let through), and the connection as a whole gets a
 *  wider ceiling (API_WIDE_LIMIT, 600 a minute), so a script that makes up a new account id for each request is still
 *  held. The Marketplace's routes ("market", and "market-photo" for its photo uploads, counted apart so a listing's ten
 *  photos never use up the thirty its other requests have; lib/market/route.ts) are counted the same way: per account,
 *  under the connection's wider ceiling. So are the pay and store routes ("pay"; full review 2026-12-24): by the
 *  signed-in account (lib/pay/http.ts), and a payment's return from the gateway by that payment's own id, so one
 *  shopper's return is never refused its settle for what the others on the same Wi-Fi asked. The Ask pages' accounts
 *  are under the same ceiling, counted on its own (`ask:<net>`): the id is the cookie's, not yet checked by the
 *  database, when the request is counted. */
export type LimitKind = "log-error" | "account-check" | "claim" | "pay" | "ask" | "feedback" | "market" | "market-photo" | "passkey" | "pass" | "preview";
const PER_ACCOUNT: readonly LimitKind[] = ["account-check", "ask", "market", "market-photo", "pay"];
export async function withinLimit(req: Request, kind: LimitKind, get: () => Limiter | undefined = limiter, who = "", wide: () => Limiter | undefined = wideLimiter): Promise<boolean> {
  const l = get();
  const ip = clientIp(req);
  if (!l || !ip) return true;
  const net = ipNet(ip); // an IPv6 visitor by its /64
  if (PER_ACCOUNT.includes(kind) && who) {
    const w = wide();
    try { if (w && !(await w.limit({ key: `${kind}:${net}` })).success) return false; } catch { /* a limiter that fails holds nobody */ }
  }
  try { return (await l.limit({ key: `${kind}:${net}${who ? `:${who}` : ""}` })).success; } catch { return true; }
}
