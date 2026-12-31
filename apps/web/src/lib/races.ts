import { intlOf } from "@/i18n/locales";
import { edgeStore, memo } from "./memo";
import { publicKeyHeaders } from "./public-key";
import type { Rpcs } from "./rpc-names";
import type { RideKind } from "./rides";

// The past races anyone may read of, a page each (/races/7-build-up-race) that search engines find: the race's name, day,
// place and distances, and nothing of who ran, how fast or how many. The database's public_races gives them, of the
// published results posts that are not for members alone; the results themselves stay behind the sign-in (/results).

export type PublicRace = {
  id: number;
  name: string;
  nameAr: string;
  /** Its day, YYYY-MM-DD. */
  date: string;
  sport: string;
  city: string;
  cityAr: string;
  distances: { en: string; ar: string }[];
  /** The kind of session it was, when staff tied one to its results. */
  kind: RideKind | null;
};

const S = (v: unknown, max = 160) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function readRaces(raw: unknown): PublicRace[] {
  return (Array.isArray(raw) ? (raw as Record<string, unknown>[]) : []).flatMap((r) => {
    const id = Number(r?.id), name = S(r?.name), date = S(r?.date);
    if (!Number.isInteger(id) || id < 1 || !name || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
    const distances = (Array.isArray(r.distances) ? (r.distances as Record<string, unknown>[]) : [])
      .map((d) => ({ en: S(d?.en, 80), ar: S(d?.ar, 80) })).filter((d) => d.en || d.ar);
    return [{ id, name, nameAr: S(r.name_ar), date, sport: S(r.sport, 20), city: S(r.city, 60), cityAr: S(r.city_ar, 60), distances, kind: (S(r.kind, 20) || null) as RideKind | null }];
  });
}

async function read(): Promise<PublicRace[] | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/public_races`, {
      method: "POST", headers: { ...publicKeyHeaders(key), "content-type": "application/json" }, body: JSON.stringify({} satisfies Rpcs["public_races"]),
      cache: "no-store", signal: AbortSignal.timeout(3000),
    });
    if (res.ok) return readRaces(await res.json());
    return res.status === 404 ? [] : null; // a database without the function yet: no race has a page
  } catch { return null; }
}

/** Every race with a page, newest first, kept a minute as the site's other reads are. */
export const loadRaces = async (): Promise<PublicRace[]> => (await memo<PublicRace[]>("races", { ttl: 60_000, read, keep: edgeStore("races") })) ?? [];

export const raceName = (r: PublicRace, locale: string) => (locale === "ar" && r.nameAr) || r.name;
export const raceCity = (r: PublicRace, locale: string) => (locale === "ar" && r.cityAr) || r.city || r.cityAr;
/** A day as a race says it, "26 December 2026", in the page's language. */
export const raceDay = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
/** A race's address: its number, then its name to read. */
export function racePath(r: Pick<PublicRace, "id" | "name">): string {
  const words = r.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-$/, "");
  return `/races/${r.id}${words ? `-${words}` : ""}`;
}
export const raceIdOf = (slug: string): number | null => { const m = /^([1-9]\d{0,8})(?:-|$)/.exec(slug); return m ? Number(m[1]) : null; };
