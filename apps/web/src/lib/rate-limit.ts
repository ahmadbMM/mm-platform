import { getCloudflareContext } from "@opennextjs/cloudflare";
import { clientIp, ipNet } from "./sign-in-guard";

// Requests a script could repeat without end, each costing a log line or database reads: the page
// error reports (/api/log-error), the page speed reports (/api/vitals) and the pop-ups' checks every page makes for a signed-in rider
// (/api/account/pending-waiver, /api/account/pending-share, /api/account/pending-rating: one count
// for the three), and the waitlist claim page (/api/claim: a token cannot be guessed, but each try is
// a database read), and the feedback form (/api/feedback, Care 2026-12-03: no account, so each send is counted here as
// well as by the database's own day limits), and a Petromin registration's Wallet pass (/api/petromin-pass, "pass": no account,
// each try a call to the booking app and a database read) and the staff preview's token (/api/preview, "preview": each
// made-up token is a question to the database), and what browsers refused by the site's policy (/api/csp-report: a log
// line each). The Origin check stops another site's pages, not a script. A connection gets 30 of
// each kind a minute (Cloudflare's rate limiter, API_LIMIT in wrangler.jsonc) - far more than a
// rider's pages ask for. With no limiter (a local run) or no address, every request goes through, as
// the sign-in's (lib/sign-in-guard.ts).

type Limiter = { limit(o: { key: string }): Promise<{ success: boolean }> };

type Binding = "API_LIMIT" | "API_WIDE_LIMIT" | "ASK_WIDE_LIMIT";
function limiter(name: Binding = "API_LIMIT"): Limiter | undefined {
  try { return (getCloudflareContext().env as Partial<Record<Binding, Limiter>>)[name]; } catch { return undefined; }
}

export type LimitKind = "log-error" | "vitals" | "account-check" | "account-save" | "booking" | "live" | "claim" | "pay" | "ask" | "feedback" | "market" | "market-photo" | "passkey" | "pass" | "preview" | "csp-report" | "keep";
/** The kinds counted per signed-in account, each with its ceiling for the connection as a whole. */
const CEILING: Partial<Record<LimitKind, Binding>> = {
  "account-check": "API_WIDE_LIMIT", "account-save": "API_WIDE_LIMIT", booking: "API_WIDE_LIMIT", live: "API_WIDE_LIMIT", ask: "ASK_WIDE_LIMIT",
  market: "API_WIDE_LIMIT", "market-photo": "API_WIDE_LIMIT", pay: "API_WIDE_LIMIT",
};

/** False once this connection has made the minute's requests of this kind. `who` counts one account on its own
 *  (the Ask pages, "ask": a room answering from one Wi-Fi shares an address, and thirty requests a minute between
 *  them would hold their answers back - each account gets the thirty; the page read with no account, which can only
 *  watch, counts on the Ask pages' ceiling alone).
 *  A signed-in account's other requests are counted per account too (bug hunt 2026-11-18: fifteen members on a venue's
 *  Wi-Fi used up one thirty between them, and the pop-ups a rider cannot skip were let through), each kind with counts of
 *  its own (2026-12-25), so what the pages ask by themselves never uses up what a rider presses:
 *  - "account-check": the pop-ups every page asks for, the marks that one was shown, and the lists a page reads;
 *  - "account-save": what the rider presses - a pop-up's or a form's Save, a change to a booking, I'm coming, a Wallet pass;
 *  - "booking": the booking itself (POST /api/booking);
 *  - "live": the live map, which asks every ten seconds;
 *  - "market", and "market-photo" for the Marketplace's photo uploads, counted apart so a listing's ten photos never use up
 *    the thirty its other requests have (lib/market/route.ts);
 *  - "pay": the pay and store routes, by the signed-in account (lib/pay/http.ts), and a payment's return from the gateway
 *    by that payment's own id, so one shopper's return is never refused its settle for what the others on the same Wi-Fi
 *    asked (full review 2026-12-24).
 *  The connection as a whole gets a wider ceiling for each kind (API_WIDE_LIMIT, 600 a minute), so a script that makes up
 *  a new account id for each request is still held: the id is the cookie's, not yet checked by the database, when the
 *  request is counted. The Ask pages' ceiling is wider still (ASK_WIDE_LIMIT, 6000 a minute): on a page staff pace, every
 *  phone of a room asks at the same moment, about three times a question. */
export async function withinLimit(req: Request, kind: LimitKind, get: () => Limiter | undefined = limiter, who = "", wide?: () => Limiter | undefined): Promise<boolean> {
  const l = get();
  const ip = clientIp(req);
  if (!l || !ip) return true;
  const net = ipNet(ip); // an IPv6 visitor by its /64
  const ceiling = CEILING[kind];
  if (ceiling && who) {
    const w = wide ? wide() : limiter(ceiling);
    try { if (w && !(await w.limit({ key: `${kind}:${net}` })).success) return false; } catch { /* a limiter that fails holds nobody */ }
  }
  // the sign-in the two sites share (api/account/keep) knows no account yet, and a room's phones share an address: the
  // wide count alone
  if ((kind === "ask" && !who) || kind === "keep") {
    const w = wide ? wide() : limiter(kind === "keep" ? "API_WIDE_LIMIT" : "ASK_WIDE_LIMIT");
    if (w) { try { return (await w.limit({ key: `${kind}:${net}` })).success; } catch { return true; } }
  }
  try { return (await l.limit({ key: `${kind}:${net}${who ? `:${who}` : ""}` })).success; } catch { return true; }
}
