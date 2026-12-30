import { edgeStore, memo, resetMemo } from "./memo";
import { marketSwitch } from "./market/core";
import { testimonialsOn } from "./testimonials";
import { publicKeyHeaders } from "./public-key";

// The public website's launch state. micromobility.sa is controlled from the staff page
// (owner, 2026-09-24): its Website section writes public.site_content, and this file reads it.
//
// While the site is Coming Soon, it shows only the Coming Soon screen: every other page (the
// unfinished login included) is sent back to it, and search engines are asked to keep out. The
// NFC bike pages (/bikes/42, formerly /b/42) and the /store forward to the Salla shop keep working.
//
// Staff turn Coming Soon off with the switch in the staff page (Website). Home exists, so that
// switch is now the one thing that opens the site (released 2026-09-25; the staff page's
// SITE_PAGES marks Home built to match). Setting this back to false closes the site whatever the
// switch says.
export const HOME_BUILT = true;

// Tests only: MM_TEST_SITE_OPEN=1 (CI's page checks, local audits) treats the site as open and
// every page as switched on, whatever staff have set, so pages can be checked while the real site
// is Coming Soon. It is a server setting that is never set on the Worker.
export const TEST_OPEN = process.env.MM_TEST_SITE_OPEN === "1";

// Tests only: MM_TEST_MARKET_ON=1 treats the Marketplace's launch switch as on, whatever staff have set, so its header
// link, its menu entries and its sitemap and search entries can be checked while the real switch is off. Like
// MM_TEST_SITE_OPEN it is a server setting that is never set on the Worker; it is a setting of its own because the
// site's page checks (MM_TEST_SITE_OPEN) are written for the header as visitors have it today.
export const MARKET_TEST_ON = process.env.MM_TEST_MARKET_ON === "1";

/** Whether the site's state has to be read at all: not while it is closed whatever staff say. */
export const siteCanOpen = () => HOME_BUILT || TEST_OPEN;

export type SiteContent = Record<string, unknown>;

const TTL_MS = 60_000; // a staff save shows within a minute
const KEY = "site-content:";

// What a copy was read as: its newest save and how many keys it had (full review 2026-12-24). The whole content was
// downloaded again every minute by every Worker instance though staff change it a few times a day; now a refresh asks
// for those two alone (one tiny row and a count) and keeps the copy it has while both stand. A save or a new key moves
// the stamp (the site_content_stamp trigger), a deleted key the count. Held on globalThis beside the copies (lib/memo.ts
// says why), by the copy itself: a copy from the edge, which has no stamp, is read whole.
type Stamp = { at: string; n: number };
const STAMPS: unique symbol = Symbol.for("mm.site-content.stamps");
const stamps = (): WeakMap<SiteContent, Stamp> => ((globalThis as { [STAMPS]?: WeakMap<SiteContent, Stamp> })[STAMPS] ??= new WeakMap());

/** One read of site_content with the public key; null when it could not be read. `prev` is the copy held: it is
 *  returned as it is when nothing was saved, added or removed since it was read. */
async function readRows(filter: string, fetchImpl: typeof fetch, prev: SiteContent | null = null): Promise<SiteContent | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const headers = { ...publicKeyHeaders(key), Accept: "application/json" };
  try {
    const held = prev ? stamps().get(prev) : undefined;
    if (prev && held) {
      const probe = await fetchImpl(`${url}/rest/v1/site_content?select=updated_at&${filter}&order=updated_at.desc&limit=1`, {
        headers: { ...headers, Prefer: "count=exact" }, cache: "no-store", signal: AbortSignal.timeout(2500),
      });
      if (probe.ok) {
        const top = (await probe.json()) as { updated_at?: unknown }[];
        const n = /\/(\d+)$/.exec(probe.headers?.get("content-range") ?? "")?.[1];
        const at = Array.isArray(top) ? (top.length ? top[0]?.updated_at : "") : null;
        if (n !== undefined && Number(n) === held.n && typeof at === "string" && at === held.at) return prev;
      }
    }
    const res = await fetchImpl(`${url}/rest/v1/site_content?select=key,value,updated_at&${filter}`, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as { key: string; value: unknown; updated_at?: unknown }[];
    if (!Array.isArray(rows)) return null;
    const out: SiteContent = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    // stamped only when every row says when it was saved (the newest of them, as the probe's order gives it)
    if (rows.every((r) => typeof r.updated_at === "string")) stamps().set(out, { at: rows.reduce((m, r) => ((r.updated_at as string) > m ? (r.updated_at as string) : m), ""), n: rows.length });
    return out;
  } catch {
    return null; // unreachable or slow
  }
}

/**
 * Everything staff have set, as { key: value }. Read once per Worker instance and kept for a minute
 * (lib/memo.ts: everyone asking at once shares the read, a copy past the minute is served while it
 * is refreshed, and the last good copy - this instance's, else the edge's - stands in for a failed
 * read). With nothing ever read, null: every caller falls back to the site's own defaults, which
 * keep the site on Coming Soon. The Journal's articles are read only by the Journal's pages
 * (loadJournalContent): they are the one part of the content that grows, and every page reads this.
 * `settled`: wait for the refresh of a copy past its minute (the sitemap, lib/memo.ts).
 */
export async function loadSiteContent(fetchImpl: typeof fetch = fetch, now: number = Date.now(), settled = false): Promise<SiteContent | null> {
  return memo<SiteContent>(`${KEY}site`, { ttl: TTL_MS, now, settled, read: (prev) => readRows("key=not.like.journal.*", fetchImpl, prev), keep: edgeStore("site") });
}

/** For tests: forget the cached copies. */
export function resetSiteContent(): void {
  resetMemo(KEY);
}

/** The Journal's own content (journal.* keys), read only by the Journal's pages, kept the same way. */
export async function loadJournalContent(fetchImpl: typeof fetch = fetch, now: number = Date.now(), settled = false): Promise<SiteContent | null> {
  return memo<SiteContent>(`${KEY}journal`, { ttl: TTL_MS, now, settled, read: (prev) => readRows("key=like.journal.*", fetchImpl, prev), keep: edgeStore("journal") });
}

/** The pages staff switch on one at a time (staff page: Website > Pages; its SITE_PAGES lists
 *  the same keys). Home is not one of them - it opens with the Coming Soon switch. */
export const SWITCHED_PAGES = ["experiences", "workshop", "business", "help", "ambassadors", "club", "about", "events", "gallery", "routes", "journal", "account", "terms", "bikes"] as const;
export type SwitchedPage = (typeof SWITCHED_PAGES)[number];

/** A page is shown once staff switch it on - an explicit true, read the way the staff page reads
 *  it. Until then it is left out of the menus and its address goes to its stand-in (STAND_IN), else to Home. */
export function pageOn(content: SiteContent | null, page: SwitchedPage): boolean {
  return TEST_OPEN || content?.[`page.${page}.visible`] === true;
}

/** The switched page an address belongs to (/club, /help/..., and the old /en/club), or null. Bookings (/bookings, the
 *  rider's bookings, moved out of the account page on 2026-11-19) opens and closes with the account page. */
export function switchedPageOf(pathname: string): SwitchedPage | null {
  const m = pathname.match(/^(?:\/(?:en|ar))?\/([a-z_]+)(?:\/|$)/);
  if (m?.[1] === "bookings") return "account";
  return m && (SWITCHED_PAGES as readonly string[]).includes(m[1]) ? (m[1] as SwitchedPage) : null;
}

/** Where a page staff have not switched on sends its visitors meanwhile (the owner, 2026-12-30): the live page nearest to what
 *  they came for. A page without one goes to Home, as does one whose stand-in is a switched page that is off itself. Once the
 *  page is switched on its own address shows it again. */
export const STAND_IN: Partial<Record<SwitchedPage, string>> = {
  workshop: "/help#service", // Help's answer on booking a bike service
  bikes: "/store", // the online store (proxy.ts storeTarget)
  about: "/help",
  terms: "/privacy",
  ambassadors: "/club",
};

/** Where a request for a page staff have not switched on goes: its stand-in, else Home. An old /en/... or /ar/... address
 *  keeps its language: next-intl sends /ar/help on to /help in Arabic, and /ar to Home. */
export function hiddenPageTarget(pathname: string, content: SiteContent | null): string | null {
  const page = switchedPageOf(pathname);
  if (!page || pageOn(content, page)) return null;
  const lang = pathname.match(/^\/(?:en|ar)(?=\/)/)?.[0] ?? "", to = STAND_IN[page], its = to ? switchedPageOf(to.split("#")[0]) : null;
  return to && (!its || pageOn(content, its)) ? lang + to : lang || "/";
}

/** The Marketplace's launch switch (site_content 'marketplace.on', an explicit true; lib/market/core.ts), or the tests'
 *  own (MARKET_TEST_ON). While it is off every Marketplace address still opens; nothing on the site leads there. */
export const marketplaceOn = (content: SiteContent | null | undefined): boolean => MARKET_TEST_ON || marketSwitch(content);

/** The switched pages a visitor does not see, for the menus. Testimonials too, while their launch switch is off
 *  (site_content 'testimonials.on', lib/testimonials.ts): left out of the header, the search, the footer and My
 *  Account's shortcuts like a page staff have not switched on - but never sent to Home, since the page opens by its
 *  link whatever the switch says (it is not one of SWITCHED_PAGES). The Marketplace the same way, while its own
 *  launch switch is off ('marketplace.on'). */
export function hiddenPages(content: SiteContent | null): string[] {
  const off: string[] = SWITCHED_PAGES.filter((p) => !pageOn(content, p));
  if (!testimonialsOn(content)) off.push("testimonials");
  if (!marketplaceOn(content)) off.push("marketplace");
  return off;
}

/** Closed unless Home exists AND staff have explicitly switched Coming Soon off. */
export function isComingSoon(content: SiteContent | null, homeBuilt: boolean = HOME_BUILT): boolean {
  if (TEST_OPEN) return false;
  return !(homeBuilt && content?.["site.coming_soon"] === false);
}

/** A text staff set for this language, else the site's own wording. */
export function siteText(content: SiteContent | null, key: string, locale: string, fallback: string): string {
  const v = content?.[key];
  if (v && typeof v === "object") {
    const s = (v as Record<string, unknown>)[locale];
    if (typeof s === "string" && s.trim()) return s;
  }
  return fallback;
}
