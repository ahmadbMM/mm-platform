import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { Session } from "./account-core";
import { rpcServer } from "./account";
import { cookieValue } from "./live";

// A sign-in on a phone or computer the account was never used on is said to the rider, in Updates and in the dot of the
// header (the booking app's own notice, rentals 20261231171300). This browser has a random number of its own in a cookie;
// the database keeps a fingerprint of it for each account, with the kind of device and the browser, and says how many new
// sign-ins the rider has not read yet (customer_device_seen). The number opens nothing: it only tells this browser from
// another. The rider sees the notice alone; the devices themselves are shown to admins in the booking app, and to nobody
// here.
//
// The site's server asks for the rider, so it sends the browser's own words about itself (p_ua). A Mac with a touch screen
// is an iPad, which only the page can tell: the number then ends in "p". The account forms read and write the same cookie
// (forms/shared/account.js), so a browser is one device to all of them.
//
// Only answers under /api set the cookie, never a page: the edge keeps pages for everyone (lib/page-cache.ts).
export const DEVICE_COOKIE = "mm_dev";
const YEAR = 34_560_000; // 400 days, the longest a browser keeps one

type Device = { id: string; pad: boolean };
export function deviceIn(value: string | null | undefined): Device | null {
  const m = /^([0-9a-f]{32})(p?)$/.exec(value ?? "");
  return m ? { id: m[1], pad: m[2] === "p" } : null;
}
const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
const line = (d: Device) => `${DEVICE_COOKIE}=${d.id}${d.pad ? "p" : ""}; Path=/; Max-Age=${YEAR}; Secure; SameSite=Lax`;

/** How many new sign-ins an answer says are unread; 0 for a refusal, no answer, or a database without the function. */
export const newSignIns = (raw: unknown): number => {
  const d = raw as { ok?: unknown; n?: unknown } | null, n = d?.ok === true ? Math.floor(Number(d.n)) : 0;
  return n > 0 ? n : 0;
};

/** This browser is in use by this account: what is unread, and the Set-Cookie line when the browser had no number yet
 *  (none while the database has no such function).
 *  `fresh`: it signed in just now, by hand. `pad`: the page says it is an iPad. Never longer than 1.5 s, and never in the
 *  way: a database that does not answer says nothing is unread. */
export async function deviceSeen(req: Request, s: Session, o: { fresh?: boolean; pad?: boolean } = {}): Promise<{ n: number; cookies: string[] }> {
  const held = deviceIn(cookieValue(req.headers.get("cookie"), DEVICE_COOKIE));
  const d: Device = held ? { id: held.id, pad: held.pad || o.pad === true } : { id: newId(), pad: o.pad === true };
  const r = await rpcServer<unknown>("customer_device_seen", {
    p_id: s.id, p_token: s.token, p_device: d.id, p_fresh: o.fresh === true, p_out: false, p_ua: (req.headers.get("user-agent") ?? "").slice(0, 600), p_ipad: d.pad,
  }, 1500);
  return { n: r.status === 200 ? newSignIns(r.data) : 0, cookies: r.status === 404 || (held && held.pad === d.pad) ? [] : [line(d)] };
}

/** Signed out: the device keeps its place, without the sign-in. Behind the answer. */
export function deviceOut(req: Request, s: Session | null): void {
  const d = deviceIn(cookieValue(req.headers.get("cookie"), DEVICE_COOKIE));
  if (!s || !d) return;
  const p = rpcServer<unknown>("customer_device_seen", { p_id: s.id, p_token: s.token, p_device: d.id, p_out: true }, 2500).catch(() => undefined);
  try { getCloudflareContext().ctx.waitUntil(p); } catch { /* not on Cloudflare: it runs on */ }
}

export type SignInNews = { id: number; at: string; computer: boolean; unread: boolean };
/** customer_signin_news' answer as Updates lists it, newest first; none for anything else. */
export function newsOf(raw: unknown): SignInNews[] {
  const d = raw as { ok?: unknown; rows?: unknown } | null;
  if (d?.ok !== true || !Array.isArray(d.rows)) return [];
  return d.rows.flatMap((r: { id?: unknown; at?: unknown; k?: unknown; unread?: unknown } | null) =>
    r && Number.isSafeInteger(Number(r.id)) && Number(r.id) > 0 ? [{ id: Number(r.id), at: typeof r.at === "string" ? r.at : "", computer: r.k === "computer", unread: r.unread === true }] : []);
}
