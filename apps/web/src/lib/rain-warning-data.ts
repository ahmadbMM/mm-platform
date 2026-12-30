// The read behind the rain warning's band (lib/rain-warning.ts; components/site/RainBand.tsx): the sessions whose
// settings carry a warning, as any visitor may read them, kept for a minute like the site's other reads (lib/memo.ts).
// Server only: the browser is handed the warnings' moments and nothing else.
import { edgeStore, memo, resetMemo } from "./memo";
import { missingColumn, readSessions } from "./rides";
import { riyadhClock } from "./workshop-days";
import { rainAhead, rainList, rainOf, type RainWindow } from "./rain-warning";

const TTL_MS = 60_000; // a warning staff save is on a page drawn within a minute of it
const KEY = "rain-warnings";
/** More sessions than staff would ever warn at once; the read is never longer. */
const MAX = 40;
/** How long a page with no copy yet waits for the read: the band is never what a slow database holds a page for. */
const WAIT_MS = 800;
/** How long a browser's own question waits for it: nothing on its page waits with it. */
const ASKED_MS = 3_000;
type Kept = { w: RainWindow[] };

/** The sessions asked for: the ones whose settings name a warning (bike_slots is text, so the word is looked for in it
 *  and each row is read properly after: rainOf), from yesterday in Riyadh on - a warning set on last night's session can
 *  run past midnight, and the booking app's riders read the same nights (its sessions_public) - whatever their status
 *  but deleted. Through list_sessions with no account, as every visitor's read (lib/rides.ts readSessions): a session
 *  only a tag's holders may see is not in it, so its warning lights no band (its own ticket still carries the box). */
export const rainQuery = (cols: string, from: string): string =>
  `select=${cols}&bike_slots=like.*_rain*&session_date=gte.${from}&status=neq.deleted&order=session_date.asc,id.asc&limit=${MAX}`;

/**
 * The warnings on now or still to come, soonest first, for the band at the top of every page. One small read (the rows
 * with a warning: usually none), made once per Worker instance and kept for a minute, shared with the other instances
 * through the edge's copy (lib/memo.ts): the database is asked about once a minute however many visitors there are,
 * and no page waits for it after an instance's first. A failed read keeps the copy held, whose warnings still end by
 * the clock. None under the site's browser checks (MM_TEST_SITE_OPEN, lib/site.ts: never set on the Worker): they read
 * the live database, and their pages must be the same at any hour, in any weather.
 */
export async function loadRainWindows(fetchImpl: typeof fetch = fetch, now: number = Date.now()): Promise<RainWindow[]> {
  return (await readRainWindows(fetchImpl, now)) ?? [];
}

/** Whether this site reads the warnings at all: what the band draws for, and what its browser may ask about. */
export const rainRead = (): boolean => process.env.MM_TEST_SITE_OPEN !== "1" && !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** The same read, null when nothing could be read. `settled` waits for a copy past its minute to be read again in place of
 *  being handed it: what a browser asks for (app/api/rain/route.ts) is as the sessions are now. */
export async function readRainWindows(fetchImpl: typeof fetch = fetch, now: number = Date.now(), settled = false): Promise<RainWindow[] | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!rainRead() || !url || !key) return [];
  const data = await memo<Kept>(KEY, {
    ttl: TTL_MS, now, wait: settled ? ASKED_MS : WAIT_MS, settled, keep: edgeStore<Kept>("rain"),
    read: async () => {
      const from = riyadhClock(new Date(now - 864e5)).slice(0, 10);
      const ask = (cols: string) => readSessions(fetchImpl, url, key, rainQuery(cols, from));
      // a database without the called-off column is asked without it: none of its sessions then reads as called off
      const rows = await ask("id,status,cancelled_at,bike_slots").catch((e) => { if (missingColumn(e)) return ask("id,status,bike_slots"); throw e; });
      if (!Array.isArray(rows)) throw new Error("sessions");
      return { w: (rows as unknown[]).flatMap((r) => { const w = r && typeof r === "object" ? rainOf(r as Record<string, unknown>) : null; return w ? [w] : []; }) };
    },
  }).catch(() => null);
  // an edge copy is only what was written there; one that is not a list of moments counts as none
  const held = rainList(data);
  return held && rainAhead(held, now);
}

/** For tests: forget the copy held. */
export function resetRainWindows(): void {
  resetMemo(KEY);
}
