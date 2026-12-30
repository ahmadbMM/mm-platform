import { experiencesSchema } from "@/content/pages/experiences";
import { XP_FACT_KINDS, xpSchema } from "@/content/pages/xp";
import { XP_SERVER_KINDS } from "@/content/pages/xp-server";
import { farmWords } from "@/content/farm-words";
import { friAbout } from "@/content/fri-words";
import { t100About } from "@/content/t100-words";
import { tyouthAbout } from "@/content/tyouth-words";
import { resolvePage, resolveSection, type Locale } from "@/lib/content";
import type { RideKind } from "@/lib/rides";
import type { SiteContent } from "@/lib/site";
import { serverL } from "@/i18n/dicts";
import { XP_KINDS } from "./kinds";

// What staff say about each kind of session and about every session (content/pages/xp.ts), read for one language and
// typed the way the pages use it. Server code only: it reads the site's dictionaries (lib/content.ts) and the Farm House
// Night's words, which are the server's. A fact staff left empty is "" or an empty list, and the page leaves its row out.
// A kind's About, when staff wrote none, is the text its dates' Details already say (Experiences > Next dates, the same
// text the booking app reads; the Farm House Night's from the server's words, the Blood Donation event's none), with its
// {gather} {start} {end} {collect} left in for the page to fill from the date (lib/xp/session.ts xpFill).

/** `link`: the way on from an answer (the lessons' sign-up). */
export type XpFaq = { q: string; a: string; link?: { href: string; label: string } };
export type XpPhoto = { src: string; alt: string };
export type XpKindFacts = {
  /** One line about the kind. */
  pitch: string;
  /** A paragraph; may hold {gather} {start} {end} {collect} (xpFill). */
  about: string;
  /** Victory Lap alone, "" (or absent) on any other kind: the About of a date with one time ("The event starts at {start}. ...";
   *  the dates' aboutVl1), in place of `about` on such a date while `about` is the dates' own text (not one written for
   *  this page). */
  aboutOne?: string;
  /** How long it lasts in minutes, 0 when not said: used for a date with no end time of its own. */
  minutes: number;
  /** Where it is, said when the date itself names no place. */
  placeName: string;
  /** Its town, and the street of `placeName`, for search engines alone (lib/xp/kind-meta.ts xpEventLd). */
  city: string;
  street: string;
  /** "lat,lng" for the map picture and Directions, or "". */
  pin: string;
  /** Its route or distance in words ("6.17 km a lap"). */
  route: string;
  /** Who usually leads it; a date's own host wins (XpSession.host). */
  host: string;
  included: string[];
  bring: string[];
  /** What you'll do, in order (XF19). */
  steps: string[];
  /** The AlUla trip alone: what each day holds, `n` its number (content/pages/xp.ts TRIP_DAYS). In place of `steps`; absent
   *  while staff wrote none. */
  days?: { n: number; text: string }[];
  faq: XpFaq[];
  /** Staff's photos, 4:3; empty until they upload one (the kind's drawn art shows meanwhile). */
  photos: XpPhoto[];
};
export type XpGeneral = {
  /** 0 until staff fill it: the rating line is left out. */
  googleRating: number; googleCount: number; googleUrl: string;
  sinceLine: string;
  quotesOn: boolean;
  /** Saved riders (lib/xp/riders-on.ts reads the same key for the booking routes). */
  ridersOn: boolean;
  privateOn: boolean; privateText: string;
  /** The review's two rows (XK04-B). */
  payRow: string; cancelRow: string;
  /** Days ahead a session shows the weather; 0 is off. */
  weatherDays: number;
  /** The fewest ratings before a kind's average shows. */
  ratingMin: number;
};
export type XpFacts = { general: XpGeneral; kinds: Record<RideKind, XpKindFacts> };

type Sec = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const N = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const rows = (v: unknown) => (Array.isArray(v) ? (v as Sec[]) : []);
const PIN = /^-?\d{1,2}(?:\.\d{1,8})?,-?\d{1,3}(?:\.\d{1,8})?$/;

/** A pin as "lat,lng" (spaces dropped), or "" for anything that is not two coordinates on the globe. */
export function xpPin(v: unknown): string {
  const p = S(v).replace(/\s+/g, "");
  if (!PIN.test(p)) return "";
  const [lat, lng] = p.split(",").map(Number);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? p : "";
}

export const EMPTY_KIND_FACTS: XpKindFacts = { pitch: "", about: "", aboutOne: "", minutes: 0, placeName: "", city: "", street: "", pin: "", route: "", host: "", included: [], bring: [], steps: [], faq: [], photos: [] };

function kindFacts(sec: Sec, about: string): XpKindFacts {
  const days = [sec.day1, sec.day2, sec.day3].map((v, i) => ({ n: i + 1, text: S(v) })).filter((d) => d.text);
  const texts = (v: unknown) => rows(v).map((r) => S(r.text)).filter(Boolean);
  return {
    pitch: S(sec.pitch),
    about: S(sec.about) || about,
    aboutOne: "",
    minutes: Math.max(0, Math.round(N(sec.minutes))),
    placeName: S(sec.placeName),
    city: S(sec.city),
    street: S(sec.street),
    pin: xpPin(sec.pin),
    route: S(sec.route),
    host: S(sec.host),
    included: texts(sec.included),
    bring: texts(sec.bring),
    steps: texts(sec.steps),
    ...(days.length ? { days } : {}),
    faq: rows(sec.faq).map((r) => ({ q: S(r.q), a: S(r.a) })).filter((x) => x.q && x.a),
    photos: rows(sec.photos).map((r) => ({ src: S(r.image), alt: S(r.alt) })).filter((x) => x.src),
  };
}

/** Every kind's facts and the general ones, in one language. The Farm House Night's About is given for a Community
 *  member alone (`viewer.member`): for anyone else the facts hold no word of it (lib/farm.ts). The Friday Ride's with a
 *  date of it listed (`viewer.fri`: every visitor since 2026-12-10, lib/fri.ts). The Triathlon Youth Session's with a date
 *  of it listed (`viewer.tyouth`: its tag's holders alone are, lib/tyouth.ts). */
export function xpFacts(content: SiteContent | null, locale: Locale, viewer: { member?: boolean; fri?: boolean; t100?: boolean; tyouth?: boolean } = {}): XpFacts {
  const x = resolvePage(experiencesSchema, content, locale);
  // what each kind's Details say today (lib/event-info.ts dateText's table), by the field that holds it (lib/xp/kinds.ts
  // aboutKey, which the sitemap reads too)
  const own = Object.fromEntries(XP_KINDS.map((k) => {
    const [section, field] = (k.aboutKey ?? "").split(".");
    return [k.kind, S((x as Record<string, Sec | undefined>)[section]?.[field])];
  })) as Record<RideKind, string>;
  const details: Record<RideKind, string> = {
    ...own,
    farm: viewer.member ? farmWords(serverL(locale)).about : "",
    fri: viewer.fri ? friAbout(serverL(locale)) : "",
    // the Saudi Arabia T100 race's, the server's words too, only with a date of it listed (`viewer.t100`: staff's switch, lib/t100.ts)
    t100r: viewer.t100 ? t100About(serverL(locale)) : "",
    // the Triathlon Youth Session's only to a visitor listed a date of it (`viewer.tyouth`: its tag's holders, lib/tyouth.ts)
    tyouth: viewer.tyouth ? tyouthAbout(serverL(locale)) : "",
  };
  const kinds = Object.fromEntries((Object.keys(details) as RideKind[]).map((k) => [k, { ...EMPTY_KIND_FACTS, about: details[k] }])) as Record<RideKind, XpKindFacts>;
  for (const [id] of XP_FACT_KINDS) {
    const section = xpSchema.sections.find((s) => s.id === id);
    if (section) kinds[id] = kindFacts(resolveSection(xpSchema.page, section, content, locale) as Sec, details[id]);
  }
  // Victory Lap's date with one time has its own About (the booking app's infoDtVl1, 2026-12-27), unless this page's was written
  const vl1 = S((x as Record<string, Sec | undefined>).dates?.aboutVl1);
  if (vl1 && kinds.vlap.about === details.vlap) kinds.vlap = { ...kinds.vlap, aboutOne: vl1 };
  // the Friday Ride's and the Saudi Arabia T100 race's, the same way, with a date of them listed
  for (const s of XP_SERVER_KINDS) if (s.id === "fri" ? viewer.fri : viewer.t100) kinds[s.id] = kindFacts(resolveSection(xpSchema.page, s, content, locale) as Sec, details[s.id]);
  // the Triathlon Youth Session is no field of the public schema (its words are the server's, content/tyouth-words.ts): a
  // helmet comes with every bike, as on every ride that rents them
  kinds.tyouth = { ...kinds.tyouth, included: [serverL(locale)("Helmet", "خوذة")] };
  // the Friday Ride's facts say nothing it includes: no bike is rented on it, and nothing about bikes is said (the user,
  // 2026-12-10: "dont mention anything about bike rentals")
  const g = resolveSection(xpSchema.page, xpSchema.sections[0], content, locale) as Sec;
  return {
    general: {
      googleRating: N(g.googleRating), googleCount: Math.round(N(g.googleCount)), googleUrl: S(g.googleUrl), sinceLine: S(g.sinceLine),
      quotesOn: g.quotesOn === true, ridersOn: g.ridersOn === true, privateOn: g.privateOn === true, privateText: S(g.privateText),
      payRow: S(g.payRow), cancelRow: S(g.cancelRow), weatherDays: Math.round(N(g.weatherDays)), ratingMin: Math.round(N(g.ratingMin)) || 20,
    },
    kinds,
  };
}
