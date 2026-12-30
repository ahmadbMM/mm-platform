// One small cache for what the site reads from the database and keeps for a while: the staff
// content and the Journal (lib/site.ts), the bike catalogue (lib/catalog.ts) and the rides
// (lib/rides.ts). Each is read once per Worker instance and served from memory for a minute; once
// the minute is up the copy is served as it is and refreshed behind the visitor, so nobody waits
// for the database after the first read. A failed refresh keeps the last good copy.
//
// The copies live on globalThis, not in this module. Next builds the proxy (src/proxy.ts) and the
// pages into separate bundles, each with its own copy of every module, so a module-level variable
// was two caches: the proxy's read never served the page's. And everyone asking at once shares one
// read: a cold render of Home asked the database for the same rows four times - the proxy, then
// the metadata, the page and the layout together - before the first answer was back. Next's own
// fetch memoisation does not apply to a fetch given an AbortSignal, which every read here is.
//
// Beyond memory, a copy is kept in Cloudflare's cache at the edge (edgeStore) for a week: a Worker
// instance that has only just started, and so has nothing in memory, still has the last good copy
// when the database cannot be reached. Without it, "nothing read" meant Coming Soon on and every
// page off - a database outage would have closed the whole site.
//
// The edge's copy also says when it was read (review 2026-12-24). Each Worker instance used to read the database for
// itself once a minute, whatever its neighbours had just read: several instances and locations meant the same rows
// asked for several times a minute, and every new instance began with its own full round of reads. An instance whose
// copy is due now looks at the edge first and takes a copy read within the ttl - dated from that read, so nothing is
// ever older than the one minute it always was - and asks the database only when there is none.
import { getCloudflareContext } from "@opennextjs/cloudflare";

// A shared read can be lost. On Cloudflare a read belongs to the request that started it, and when
// that request is cut off (the visitor left, or the Worker ran out of CPU time: error 1102) its fetch
// can be dropped with the promise never settling. Everyone else waiting on it then waited for good,
// and with the read still "in flight" no fresh one was ever started in that Worker instance. So a
// caller with nothing to show waits WAIT_MS at most, on a timer of its own, and then takes the edge's
// copy (or nothing); and a read still pending after LOST_MS is given up, the next caller starting a
// fresh one. Every read already has its own timeout (2.5 to 8 seconds), so neither limit is reached
// while a read is merely slow.
const WAIT_MS = 5_000;
const LOST_MS = 15_000;

type Slot<T> = { at: number; value: T | null; inflight: Promise<T | null> | null; since: number };
type Store = Map<string, Slot<unknown>>;
const STORE: unique symbol = Symbol.for("mm.cache");
const store = (): Store => ((globalThis as { [STORE]?: Store })[STORE] ??= new Map());

/** Somewhere a copy outlives this Worker instance (the edge): read when a cold read fails, written
 *  after every fresh read. */
export type Keep<T> = {
  read(): Promise<T | null>;
  /** `at`: when the value was read (the clock memo runs on). */
  write(value: T, at?: number): Promise<void>;
  /** The copy with the time it was read, when the store knows it (null: no copy, or one that does not say). */
  dated?(): Promise<{ at: number; value: T } | null>;
};

export type MemoOptions<T> = {
  /** How long a copy is served without a fresh read, in milliseconds. */
  ttl: number;
  /** How long "nothing could be read" is held when there is no copy at all (the store's categories, 2026-11-19: a cold
   *  start during a failed read must not stand for a whole ttl); unset: the ttl. */
  failTtl?: number;
  /** The read; null when it could not be read. It is given the copy it replaces, so a read of
   *  several things can keep the parts that failed; its `keep` then leaves the edge's copy as it is, or every other
   *  instance takes the half read for a fresh one (lib/rides.ts loadRides). */
  read: (prev: T | null) => Promise<T | null>;
  keep?: Keep<T>;
  /** Asked once the read is in: how long its copy is served when only a part of it could be read, or null for the ttl. */
  partTtl?: () => number | null;
  /** Wait for the read once the copy is past the ttl, instead of taking the copy as it is: for a reader that comes once an
   *  hour and is nobody's page load (the sitemap), which would otherwise always be given what was true an hour ago. The
   *  copy still stands in when the read fails or takes longer than the wait. */
  settled?: boolean;
  /** The clock, for tests. */
  now?: number;
  /** How long a caller with no copy waits for a read (WAIT_MS): less for a read no page should be held for (the rain
   *  warning's band, lib/rain-warning-data.ts), and for tests. */
  wait?: number;
};

/**
 * The value under `key`: from memory while the copy is fresh; the copy as it is, refreshed behind
 * the caller, once it is not (`settled`: after the refresh); read - once, shared by everyone asking at once - when there is none.
 * Null only when nothing has ever been read and neither the read nor `keep` has it; that null is
 * held for the ttl too, so an unreachable database is asked again once a minute, not on every page.
 * A caller with no copy waits for the read WAIT_MS at most (see LOST_MS above).
 */
export async function memo<T>(key: string, o: MemoOptions<T>): Promise<T | null> {
  const now = o.now ?? Date.now();
  const s = store();
  let slot = s.get(key) as Slot<T> | undefined;
  if (!slot) s.set(key, (slot = { at: -Infinity, value: null, inflight: null, since: now }));
  if (now - slot.at < (slot.value === null ? (o.failTtl ?? o.ttl) : o.ttl)) return slot.value;
  if (slot.inflight && now - slot.since > LOST_MS) slot.inflight = null; // lost: read afresh
  if (!slot.inflight) {
    const own = slot;
    const p: Promise<T | null> = run(own, o, now).finally(() => { if (own.inflight === p) own.inflight = null; });
    own.inflight = p;
    own.since = now;
  }
  const refresh = slot.inflight as Promise<T | null>;
  if (slot.value === null || o.settled) return waitFor(slot, refresh, o);
  background(refresh);
  return slot.value;
}

const LATE: unique symbol = Symbol("late");

/** The read, for a caller with nothing to show meanwhile (or one that waits for it, `settled`): WAIT_MS at most, on this caller's own
 *  timer, then the edge's copy (kept in the slot for everyone after) or null. */
async function waitFor<T>(slot: Slot<T>, refresh: Promise<T | null>, o: MemoOptions<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<typeof LATE>((r) => { timer = setTimeout(() => r(LATE), o.wait ?? WAIT_MS); });
  try {
    const got = await Promise.race([refresh, late]);
    if (got !== LATE) return got;
  } finally {
    clearTimeout(timer);
  }
  if (slot.value === null && o.keep) {
    // the read may land while the edge is asked: its fresh copy is never replaced by the edge's older one (or by nothing)
    try { const kept = await o.keep.read(); if (slot.value === null) slot.value = kept; } catch { /* nothing kept */ }
  }
  return slot.value;
}

/** One read into the slot: a fresh copy replaces the old one (and goes to `keep`); a failed read
 *  keeps the old one, or takes `keep`'s when there is none. The slot is dated from when the read
 *  started, so a failure too is tried again only after the ttl. */
async function run<T>(slot: Slot<T>, o: MemoOptions<T>, now: number): Promise<T | null> {
  let at = now;
  try {
    // another Worker instance read it within the ttl: its copy is taken, dated from its read, and the database not asked
    const near = o.keep?.dated ? await o.keep.dated().catch(() => null) : null;
    if (near && near.value !== null && near.at > slot.at && now - near.at < o.ttl) {
      slot.value = near.value;
      at = Math.min(near.at, now);
      return slot.value;
    }
    const fresh = await o.read(slot.value);
    if (fresh !== null) {
      slot.value = fresh;
      const part = o.partTtl?.();
      if (part != null) at = now - o.ttl + part;
      if (o.keep) await o.keep.write(fresh, now);
    } else if (slot.value === null && o.keep) {
      slot.value = await o.keep.read();
    }
  } catch {
    // a read that throws counts as failed
  } finally {
    slot.at = at; // the read leaves `inflight` itself (memo), so a read given up never clears a newer one
  }
  return slot.value;
}

/** A refresh nobody is waiting for. On Cloudflare the Worker is asked to stay until it has landed
 *  (ctx.waitUntil); elsewhere - tests, `next start` - the promise simply runs on. */
function background(p: Promise<unknown>): void {
  const quiet = p.then(() => undefined, () => undefined);
  try {
    getCloudflareContext().ctx.waitUntil(quiet);
  } catch {
    // not running on Cloudflare
  }
}

/** The copy under `key` while it is fresh (read within `ttl`), without starting a read; null otherwise. */
export function peek<T>(key: string, ttl: number, now: number = Date.now()): T | null {
  const slot = store().get(key) as Slot<T> | undefined;
  return slot && now - slot.at < ttl ? slot.value : null;
}

/** Tests only: forget every copy whose key starts with `prefix` (all of them, with none). */
export function resetMemo(prefix = ""): void {
  const s = store();
  for (const k of [...s.keys()]) if (k.startsWith(prefix)) s.delete(k);
}

/** Tests only: settles once every refresh in flight has landed. */
export async function memoSettled(): Promise<void> {
  await Promise.all([...store().values()].map((s) => s.inflight?.then(() => undefined, () => undefined)));
}

// The copy at the edge: Cloudflare's cache (caches.default), a week. The key is an address in name
// only; nothing answers there. Local runs and tests have no edge cache and skip this.
const EDGE_TTL = 7 * 24 * 60 * 60;
/** When the copy was read, on the copy itself (a header: an instance of an older deploy reads the same copy and ignores it). */
const EDGE_AT = "x-mm-read-at";
type EdgeCache = { match(k: string): Promise<Response | undefined>; put(k: string, r: Response): Promise<void> };
const edgeCache = (): EdgeCache | null => {
  try { return ((globalThis as { caches?: { default?: EdgeCache } }).caches?.default) ?? null; } catch { return null; }
};

/** Which database the copies come from: its project ref (abcd from https://abcd.supabase.co). The
 *  production and staging Workers answer in the same zone and so share one edge cache; without it
 *  in the key each overwrote the other's copy, and a failed read could show staging's content on
 *  the real site. */
export function edgeScope(url: string | undefined = process.env.NEXT_PUBLIC_SUPABASE_URL): string {
  try { return url ? new URL(url).hostname.split(".")[0].toLowerCase().replace(/[^a-z0-9-]/g, "") || "local" : "local"; } catch { return "local"; }
}

/** The copy kept at the edge under `kind` ("site", "journal", "catalog", "rides"). */
export function edgeStore<T extends object>(kind: string): Keep<T> {
  const key = `https://micromobility.sa/__site-content/${edgeScope()}/${kind}/v1`;
  return {
    async read() {
      try {
        const hit = await edgeCache()?.match(key);
        const data = hit ? await hit.json() : null;
        return data && typeof data === "object" ? (data as T) : null;
      } catch { return null; }
    },
    async write(value, at) {
      try {
        const headers: Record<string, string> = { "content-type": "application/json", "cache-control": `public, max-age=${EDGE_TTL}` };
        if (typeof at === "number" && Number.isFinite(at)) headers[EDGE_AT] = String(at);
        await edgeCache()?.put(key, new Response(JSON.stringify(value), { headers }));
      } catch { /* the edge copy is a convenience */ }
    },
    async dated() {
      try {
        const hit = await edgeCache()?.match(key);
        const at = hit ? Number(hit.headers.get(EDGE_AT)) : NaN;
        if (!hit || !Number.isFinite(at) || at <= 0) return null;
        const data = await hit.json();
        return data && typeof data === "object" ? { at, value: data as T } : null;
      } catch { return null; }
    },
  };
}
