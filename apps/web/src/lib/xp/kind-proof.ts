import { cache } from "react";
import { rpcServer } from "@/lib/account";
import { edgeScope, memo } from "@/lib/memo";
import type { RideKind } from "@/lib/rides";
import type { SiteContent } from "@/lib/site";
import { testimonialsOn, type TmAbout, type TmCard } from "@/lib/testimonials";
import { readTestimonials } from "@/lib/testimonials-server";
import { xpMonthYear } from "./kind-view";

// The proof a kind's page shows beside its title (the owner's picks XD05-D and XF10, 2026-12-01), read on the server:
//   - the kind's own average from the post-session ratings (the database's xp_kind_ratings(): one row a kind, the
//     average out of 5 and whether enough ratings stand behind it; never a count, never a name), kept ten minutes for
//     everyone and asked once a request. A database without the function, or one that does not answer, reads as no
//     rating, and the line is left out;
//   - up to two riders' own words from the site's Testimonials, unnamed: only what staff published (the public reader
//     the /testimonials page uses, lib/testimonials-server.ts readTestimonials, kept a minute), only while BOTH staff
//     switches are on (the Testimonials' launch switch and this page's "Show riders' quotes"), and only a testimonial's
//     words and the month it was published. Its writer's name, its photo and its "since" line are dropped here and
//     never reach the page, whatever name its writer chose to show on the Testimonials page.
// Plain logic (ratingOf, quotesOf) apart from the two reads, so it can be tested.

/** A kind's average out of 5 with one decimal, or null: not enough ratings yet, no such kind, or an answer that is not
 *  the function's. */
export function ratingOf(data: unknown, kind: string): number | null {
  if (!Array.isArray(data)) return null;
  for (const r of data) {
    const row = r as { kind?: unknown; avg?: unknown; enough?: unknown } | null;
    if (row?.kind !== kind) continue;
    const avg = typeof row.avg === "number" ? row.avg : typeof row.avg === "string" && row.avg.trim() ? Number(row.avg) : NaN;
    return row.enough === true && Number.isFinite(avg) && avg >= 1 && avg <= 5 ? Math.round(avg * 10) / 10 : null;
  }
  return null;
}

/** The fewest ratings the database asks for by itself (xp_kind_ratings). */
export const XP_RATING_MIN = 20;
/** Staff's "fewest ratings before a kind's average shows" as the function takes it: a whole number from 5 to 1000,
 *  anything else the database's own. */
export const ratingMinOf = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v >= 5 && v <= 1000 ? v : XP_RATING_MIN);
/** Whether an answer says the database has no such function (or none taking what was sent). */
const noFunction = (r: { status: number; code?: string }) => r.status === 404 || r.code === "PGRST202";

/** What a ratings read that did not answer 200 leaves: none only when the database has no such function; any other
 *  refusal (a rate limit, a grant or key being changed, a timeout) or no answer keeps the copy held. */
export const ratingsAfter = (r: { status: number; code?: string }, prev: unknown[] | null): unknown[] | null => (noFunction(r) ? [] : prev);

const readRatings = cache((min: number) => memo<unknown[]>(`xp-ratings:${edgeScope()}${min === XP_RATING_MIN ? "" : `:${min}`}`, {
  ttl: 600_000,
  read: async (prev) => {
    // staff's own minimum is sent only when it is not the database's (p_min); a database whose function does not take
    // it yet is asked as before, and answers with its own 20
    let r = await rpcServer<unknown>("xp_kind_ratings", min === XP_RATING_MIN ? {} : { p_min: min });
    if (min !== XP_RATING_MIN && noFunction(r)) r = await rpcServer<unknown>("xp_kind_ratings", {});
    if (r.status === 200) return Array.isArray(r.data) ? r.data : [];
    return ratingsAfter(r, prev);
  },
}));

/** The kind's average as its page says it (XF10), or null. `min`: staff's fewest ratings (XpGeneral.ratingMin). Never
 *  throws. */
export async function xpKindRating(kind: RideKind, min: number = XP_RATING_MIN): Promise<number | null> {
  try { return ratingOf(await readRatings(ratingMinOf(min)), kind); } catch { return null; }
}

export type XpQuote = { text: string; when: string };

/** What a testimonial may be about to stand on a kind's page: the Saturday ride's on the two community rides', a
 *  session's on the other rides with bikes, an event's on the events. The sessions without bikes (the pool, yoga, a
 *  workshop, the Farm House Night) show none: no testimonial names them, and a rider's words about a ride do not
 *  belong there. */
const ABOUT: Partial<Record<RideKind, TmAbout>> = {
  saturday: "saturday", wed: "saturday", fri: "saturday", jcc: "session", petromin: "session", snd96: "session",
  event: "event", runher: "event", vlap: "event", arena: "event", defe5k: "event", rm10k: "event", ktri: "event",
};
/** The longest a quote may be: a short one, as the owner picked. */
export const XP_QUOTE_MAX = 220;

/** Up to `max` published testimonials as unnamed quotes for a kind's page: those about its kind of session, short,
 *  written in the page's language (English and Arabic pages their own; every other language reads the English ones),
 *  the ones staff featured first, then the newest. Only the words and the month and year of publishing are taken. */
export function quotesOf(items: readonly TmCard[], kind: RideKind, locale: string, max = 2): XpQuote[] {
  const about = ABOUT[kind];
  if (!about) return [];
  const lang = locale === "ar" ? "ar" : "en";
  return items
    .filter((c) => c.about === about && c.lang === lang && c.body.trim().length <= XP_QUOTE_MAX && !!xpMonthYear(c.publishedAt, locale))
    .sort((a, b) => Number(b.featured) - Number(a.featured) || (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
    .slice(0, max)
    .map((c) => ({ text: c.body.trim().replace(/\s+/g, " "), when: xpMonthYear(c.publishedAt, locale) }));
}

/** The quotes a kind's page shows, or none: see the head of this file. Never throws. */
export async function xpQuotes(content: SiteContent | null, quotesOn: boolean, kind: RideKind, locale: string): Promise<XpQuote[]> {
  if (!quotesOn || !testimonialsOn(content) || !ABOUT[kind]) return [];
  // the page read is of this kind's own "about", so the other kinds' testimonials never push its own past the page
  try { return quotesOf((await readTestimonials(ABOUT[kind] ?? null, 0)).items, kind, locale); } catch { return []; }
}
