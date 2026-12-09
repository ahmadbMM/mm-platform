import { siteSchema } from "@/content/pages/site";
import { HANDOFF_NONCE_PARAM, HANDOFF_START_COOKIE, HANDOFF_START_MAX_AGE, HANDOFF_START_PATH } from "@/lib/account-core";
import { resolvePage } from "@/lib/content";
import { BOOKING_URL } from "@/lib/links";
import { loadSiteContent } from "@/lib/site";

// A hand-over to the booking app that should come back here signed in (?handoff=site; components/account/HandoffLink):
// this browser's note that it asked is a random nonce in an HttpOnly cookie sent to the hand-back route only (half an
// hour), and the same nonce rides in the booking-app link (?hn=). The booking app carries it back on its hand-back
// (api/account/handoff?code=…&hn=…), which signs in without asking only when the two match (bug hunt 2026-12-09,
// web-app-api0-1: the old note, a bare "1", let any code passed on as a link sign this browser in). `to` is the
// booking-app link, on the booking app's own address only (BOOKING_URL, or the one staff set in Website > Whole site).
export const dynamic = "force-dynamic";

const go = (to: string, ...cookies: string[]) => {
  const headers = new Headers({ location: to, "cache-control": "no-store", "referrer-policy": "no-referrer" });
  for (const c of cookies) headers.append("set-cookie", c);
  return new Response(null, { status: 303, headers });
};
const hostOf = (u: string) => { try { return new URL(u).host; } catch { return ""; } };

async function bookingHosts(): Promise<string[]> {
  const hosts = [hostOf(BOOKING_URL)];
  try {
    const links = (resolvePage(siteSchema, await loadSiteContent(), "en") as Record<string, Record<string, unknown>>).links ?? {};
    if (typeof links.booking === "string" && links.booking) hosts.push(hostOf(links.booking));
  } catch { /* the site's own address only */ }
  return hosts.filter(Boolean);
}

export async function GET(req: Request) {
  let to: URL;
  try { to = new URL(new URL(req.url).searchParams.get("to") ?? ""); } catch { return go(new URL("/account", req.url).toString()); }
  if (to.protocol !== "https:" || to.searchParams.get("handoff") !== "site" || !(await bookingHosts()).includes(to.host))
    return go(new URL("/account", req.url).toString());
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  to.searchParams.set(HANDOFF_NONCE_PARAM, nonce);
  return go(to.toString(), `${HANDOFF_START_COOKIE}=${nonce}; Path=${HANDOFF_START_PATH}; Max-Age=${HANDOFF_START_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`);
}
