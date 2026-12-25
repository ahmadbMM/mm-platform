import { edgeStore, memo, resetMemo } from "./memo";
import { getJson, readSessions, rideKind, type RideKind } from "./rides";
import { riyadhClock } from "./workshop-days";

// When the sitemap's pages last changed (app/sitemap.ts, its <lastmod>). Google reads that date only where it is
// "consistently and verifiably accurate", so each one is a date the database keeps of the thing itself: when staff saved a
// page's text, when a bike model was last edited, when a session was added. A page with no such date says none, nothing is
// ever stamped "now", and a date still to come (a phone whose clock runs ahead) is left out.
// Read for the sitemap alone, and only these columns: the pages' own reads (lib/site.ts, lib/catalog.ts, lib/rides.ts) are
// made every minute, and a date nobody sees would ride along in each.

export type SitemapDates = {
  /** The site's content (site_content), by key: when staff saved it. */
  content: Record<string, string>;
  /** The published models of the bike catalogue, by id: when staff last saved one, its photos and colours with it. */
  models: Record<string, string>;
  /** The kinds of session, each by the newest day staff added a date of it, ahead or past: `open` of the dates open to
   *  everyone, `any` of the members' too. Past and called-off dates count, so the day never goes back once a date has
   *  passed. A date made as a draft and opened later counts from the day it was made (nothing keeps the day it opened). */
  kinds: Partial<Record<RideKind, { any?: string; open?: string }>>;
};

const TTL_MS = 60_000;
const KEY = "sitemap-dates";

/** The sessions that are or were on the site: open and full ones, one closed as Full, no waitlist (lib/rides.ts
 *  SESSION_STATUS_SHOWN), one called off, and one of an earlier day whatever staff closed it as; never a draft. */
const wasShown = (today: string) =>
  `or=(status.in.(open,full),and(status.eq.closed,or(bike_slots.like.*_fbk*,cancelled_at.not.is.null,session_date.lt.${today}),draft.not.is.true))`;

function byKind(rows: unknown, now: number): SitemapDates["kinds"] {
  const out: SitemapDates["kinds"] = {};
  for (const r of Array.isArray(rows) ? (rows as Record<string, unknown>[]) : []) {
    const ms = Date.parse(String(r?.created_at));
    if (!(ms <= now)) continue;
    const at = new Date(ms).toISOString(), k = (out[rideKind(r)] ??= {});
    k.any = newestOf([k.any, at]);
    if (r.event_kind !== "community" || r.open_to_all === true) k.open = newestOf([k.open, at]); // as toSession's `members`
  }
  return out;
}

function dated(rows: unknown, id: string, at: string, now: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of Array.isArray(rows) ? (rows as Record<string, unknown>[]) : []) {
    const ms = Date.parse(String(r?.[at]));
    if (typeof r?.[id] === "string" && ms <= now) out[r[id]] = new Date(ms).toISOString();
  }
  return out;
}

/** The three reads, the newest first, so the database's 1,000 rows a request never cut off a date that counts. */
async function readDates(fetchImpl: typeof fetch, now: number): Promise<SitemapDates | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const today = riyadhClock(new Date(now)).slice(0, 10);
  const [content, models, sessions] = await Promise.all([
    getJson(fetchImpl, `${url}/rest/v1/site_content?select=key,updated_at&order=updated_at.desc&limit=1000`, key),
    getJson(fetchImpl, `${url}/rest/v1/catalog_models?select=id,updated_at&published=is.true&order=updated_at.desc&limit=1000`, key),
    readSessions(fetchImpl, url, key, `select=created_at,ride_kind,event_kind,open_to_all&${wasShown(today)}&order=created_at.desc&limit=1000`),
  ]);
  return { content: dated(content, "key", "updated_at", now), models: dated(models, "id", "updated_at", now), kinds: byKind(sessions, now) };
}

/** The dates, kept a minute like the lists they go with. All or nothing: when one read fails the last good copy stands in
 *  (this instance's, else the edge's, lib/memo.ts), so a page's date never comes and goes. Null when nothing has ever been
 *  read: the sitemap then says no dates. A copy past its minute is read again first (`settled`): nobody but the sitemap
 *  asks for these, so a copy refreshed behind the caller was always as old as the last search engine's visit. */
export async function loadSitemapDates(fetchImpl: typeof fetch = fetch, now: number = Date.now()): Promise<SitemapDates | null> {
  return memo<SitemapDates>(KEY, { ttl: TTL_MS, now, settled: true, read: () => readDates(fetchImpl, now).catch(() => null), keep: edgeStore(KEY) });
}

/** For tests: forget the cached copy. */
export function resetSitemapDates(): void {
  resetMemo(KEY);
}

/** The newest of some dates; undefined when none is known. */
export function newestOf(dates: Iterable<string | undefined>): string | undefined {
  let newest: string | undefined;
  for (const d of dates) if (d && (!newest || d > newest)) newest = d;
  return newest;
}

/** When staff last saved anything under these keys, each given as its start ("about.", "page.about."). */
export const savedAt = (dates: SitemapDates | null, ...starts: string[]): string | undefined =>
  newestOf(Object.entries(dates?.content ?? {}).map(([key, at]) => (starts.some((s) => key.startsWith(s)) ? at : undefined)));
