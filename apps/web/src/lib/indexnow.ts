import { SITE_HOST } from "./canonical-host";

// Telling Bing and the other IndexNow engines (indexnow.org) which of the site's addresses are new or changed, so a ride's
// page, an article or a bike is found within hours instead of at the next blind read of the whole sitemap.
// Once an hour the front Worker (edge.js, `scheduled`) reads the site's own public sitemap, compares it with the list it
// kept the time before and sends what differs: an address the list did not have, or one whose last change (<lastmod>,
// lib/sitemap-dates.ts) is newer. The addresses are the ones the sitemap gives everyone, and nothing else is read or sent.
// Off until the store for that list exists (wrangler.edge.jsonc; DEPLOY.md, "Telling Bing what is new"), and never from
// staging or a preview. While the site is Coming Soon its sitemap is empty: nothing is sent, and the list waits.

/** The word the engines look for at /<key>.txt (public/) before they take the site's addresses from us. Public by design. */
export const INDEXNOW_KEY = "73560a922748a3684105c137ce6d27fc";
const ENDPOINT = "https://api.indexnow.org/indexnow";
/** The most addresses one request may carry. */
const MOST = 10_000;
const KEPT = "sitemap";

type Env = { INDEXNOW?: { get(key: string): Promise<string | null>; put(key: string, value: string): Promise<void> }; MM_ENV?: string };
type Site = { fetch(req: Request): Promise<Response> };
/** An address and when it last changed, "" where the sitemap does not say. */
type Listed = Record<string, string>;

/** The sitemap's addresses, as app/sitemap.ts gives them. */
export function sitemapList(xml: string): Listed {
  const out: Listed = {};
  for (const [, entry] of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = /<loc>([^<]+)<\/loc>/.exec(entry);
    if (loc) out[loc[1]] = /<lastmod>([^<]+)<\/lastmod>/.exec(entry)?.[1] ?? "";
  }
  return out;
}

/** What to send: each address that is new or newer than on the last list, after the plain address it is a language of. */
export function newAddresses(list: Listed, last: Listed): string[] {
  const fresh = Object.keys(list).filter((u) => !(u in last) || list[u] > last[u]);
  return [...new Set(fresh.flatMap((u) => [u.split("?lang=")[0], u]))];
}

/** One look. The first only keeps the list: IndexNow is for what changes from then on, not for a whole site. A look that
 *  cannot read the site, or whose addresses the engines refuse, throws (Cloudflare marks the run failed) and leaves the
 *  list as it was, so the next hour sends them again. */
export async function tellIndexNow(env: Env, site: Site, fetchImpl: typeof fetch = fetch): Promise<void> {
  if (!env.INDEXNOW || env.MM_ENV) return;
  const res = await site.fetch(new Request(`https://${SITE_HOST}/sitemap.xml`));
  if (!res.ok) throw new Error(`indexnow: the sitemap answered ${res.status}`);
  const list = sitemapList(await res.text());
  if (!Object.keys(list).length) return;
  const kept = await env.INDEXNOW.get(KEPT);
  const last = kept === null ? null : (JSON.parse(kept) as Listed);
  const urls = last ? newAddresses(list, last) : [];
  for (let i = 0; i < urls.length; i += MOST) {
    const sent = await fetchImpl(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: SITE_HOST, key: INDEXNOW_KEY, urlList: urls.slice(i, i + MOST) }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!sent.ok) throw new Error(`indexnow: ${urls.length} addresses refused, ${sent.status}`);
  }
  if (urls.length) console.log(`indexnow: ${urls.length} addresses sent`);
  // the newest date each address has had: one that goes missing for an hour, or back when a ride has passed, is not news when it returns
  for (const u of Object.keys(list)) if (last && last[u] > list[u]) list[u] = last[u];
  const next = JSON.stringify(list);
  if (next !== kept) await env.INDEXNOW.put(KEPT, next);
}
