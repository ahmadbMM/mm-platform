import { xpKindFor } from "../xp/kinds";
import type { RideKind } from "../rides";
import type { XpKindFacts, XpGeneral } from "../xp/facts";
import type { XpResolved, XpSession } from "../xp/session";

// Session records for the kind page's tests (lib/xp/session.ts XpSession), written by hand so each test says exactly
// what a date is: no database row, no reader.

/** One date: an open, paid circuit evening unless the test says otherwise. Its address follows its kind and day. */
export function xs(o: Partial<XpSession> & { id: string; date: string; kind?: RideKind }): XpSession {
  const kind = o.kind ?? "jcc";
  const k = xpKindFor(kind);
  const dateSlug = o.dateSlug ?? o.date;
  const href = `/experiences/${k.slug}/${dateSlug}`;
  return {
    kind, slug: k.slug, dateSlug, href, bookHref: `${href}/book`, name: `name:${kind}`,
    start: "20:00", end: "22:00", minutes: 120,
    place: { name: "Jeddah Corniche Circuit", map: "https://maps.example/jcc", pin: "21.624565,39.106812" },
    priceFrom: 57.5, from: true, unit: "bike", free: false,
    status: "open", bookable: true, members: false, featured: false,
    ...o,
  };
}

/** A free date of a kind that never says a price. */
export const free = (o: Partial<XpSession> & { id: string; date: string; kind: RideKind }): XpSession => {
  const s = xs({ ...o, free: true, unit: null, from: false });
  delete s.priceFrom;
  return s;
};

export const FACTS: XpKindFacts = { pitch: "", about: "", minutes: 0, placeName: "", city: "", street: "", pin: "", route: "", host: "", included: [], bring: [], steps: [], faq: [], photos: [] };
export const GENERAL: XpGeneral = {
  googleRating: 0, googleCount: 0, googleUrl: "", sinceLine: "Riding in Jeddah since 2016", quotesOn: false, ridersOn: false, privateOn: true, privateText: "",
  payRow: "At the booth, on arrival", cancelRow: "Free, any time before the start", weatherDays: 5, ratingMin: 20,
};

/** What an address names, from a kind's dates: the picked one (by id) or none, and its next date with places. */
export function at(kind: RideKind, dates: XpSession[], pickedId?: string | null, gone = false): XpResolved {
  const session = pickedId ? dates.find((s) => s.id === pickedId) ?? null : null;
  const next = dates.find((s) => s.id !== session?.id && s.bookable && (s.status === "open" || s.status === "few")) ?? null;
  return { kind: xpKindFor(kind), session, gone, next, dates };
}
