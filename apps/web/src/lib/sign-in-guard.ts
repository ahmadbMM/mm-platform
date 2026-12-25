import { getCloudflareContext } from "@opennextjs/cloudflare";

// What stands between the sign-in form and a password-guessing script. customer_login already
// locks one email or mobile, and one account, after repeated failures; that does nothing against
// one password tried across many accounts. So a connection gets 10 sign-in tries a minute here
// (Cloudflare's rate limiter, wrangler.jsonc), 60 once the site has its key to the database (MM_SITE_KEY: a room
// signing in on one Wi-Fi is then let through), and - once its keys are set - every try carries a
// Cloudflare Turnstile check. Neither can lock anyone out when it is not there: no limiter (a
// local run) lets every try through, and no Turnstile secret means no check.

type Limiter = { limit(o: { key: string }): Promise<{ success: boolean }> };
type Env = { LOGIN_LIMIT?: Limiter; LOGIN_WIDE_LIMIT?: Limiter; MM_SITE_KEY?: string; TURNSTILE_SECRET_KEY?: string };

function env(): Env {
  try { return getCloudflareContext().env as Env; } catch { return {}; }
}

/** The visitor's address, as Cloudflare saw it. */
export const clientIp = (req: Request) => req.headers.get("cf-connecting-ip") || "";

/** What the tries are counted against: an IPv4 address whole, an IPv6 address's /64. A phone or a server is handed a
 *  whole /64, so a script giving every try a new address in it was never counted twice. An address that cannot be
 *  read is used as it is. */
export function ipNet(ip: string): string {
  if (!ip.includes(":")) return ip;
  if (ip.includes(".")) return ip.slice(ip.lastIndexOf(":") + 1); // an IPv4 address written as IPv6 (::ffff:203.0.113.9)
  const [head, tail] = ip.toLowerCase().split("::");
  const a = head ? head.split(":") : [], b = tail ? tail.split(":") : [];
  const groups = tail === undefined ? a : [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b];
  const net = groups.slice(0, 4);
  return net.length === 4 && net.every((g) => /^[0-9a-f]{1,4}$/.test(g)) ? `${net.map((g) => parseInt(g, 16).toString(16)).join(":")}::/64` : ip;
}

/** False once this connection has used its tries for the minute. The wider count (LOGIN_WIDE_LIMIT) only with the site's
 *  key: without it the database counts every wrong try on this site under Cloudflare's one address (lib/account.ts
 *  forVisitor), and one connection could lock the sign-in for everybody in a minute. */
export async function withinTries(req: Request): Promise<boolean> {
  const e = env();
  const limiter = (e.MM_SITE_KEY || process.env.MM_SITE_KEY) && e.LOGIN_WIDE_LIMIT ? e.LOGIN_WIDE_LIMIT : e.LOGIN_LIMIT;
  const ip = clientIp(req);
  if (!limiter || !ip) return true;
  try { return (await limiter.limit({ key: `sign-in:${ipNet(ip)}` })).success; } catch { return true; }
}

/** The form a check is drawn on (components/account/Turnstile.tsx), which Cloudflare names in its answer. */
export type CheckAction = "signin" | "signup";
type Verdict = { success?: boolean; hostname?: string; action?: string; "error-codes"?: string[] };

/** Whether the Turnstile check passes: true when Turnstile is not set up. A token passes only on the site and the form
 *  it was made on: one solved on another address, or on the sign-up and spent on the sign-in, is refused. */
export async function passesCheck(req: Request, token: string, action: CheckAction, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const secret = env().TURNSTILE_SECRET_KEY || process.env.TURNSTILE_SECRET_KEY || "";
  if (!secret) return true;
  if (!token) return false;
  const body = new FormData();
  body.set("secret", secret);
  body.set("response", token.slice(0, 2048));
  body.set("idempotency_key", crypto.randomUUID()); // the second try is the same check, not a token used twice
  const ip = clientIp(req);
  if (ip) body.set("remoteip", ip);
  const v = (await verdict(body, fetchImpl)) ?? (await verdict(body, fetchImpl));
  if (v && v.success !== true) return false;
  const host = new URL(req.url).hostname;
  // no answer at all: refused too, as Cloudflare advises
  const wrong = !v ? "no answer from Cloudflare" : v.hostname !== host ? `solved on ${v.hostname}, not ${host}` : v.action !== action ? `solved for ${v.action}, not ${action}` : "";
  if (!wrong) return true;
  // said in the log: a widget set up for another address would refuse every rider
  console.warn(JSON.stringify({ kind: "turnstile", refused: wrong }));
  return false;
}

/** Cloudflare's answer about a token; null when there is none: it cannot be reached, or the fault is its own. */
async function verdict(body: FormData, fetchImpl: typeof fetch): Promise<Verdict | null> {
  try {
    const r = await fetchImpl("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, signal: AbortSignal.timeout(5000) });
    const v = (await r.json()) as Verdict;
    return r.status >= 500 || v["error-codes"]?.includes("internal-error") ? null : v;
  } catch {
    return null;
  }
}
