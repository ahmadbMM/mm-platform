import { SITE_URL, langPath } from "@/lib/seo";
import type { XpKindFacts } from "./facts";
import { xpShareImage } from "./kind-meta";
import { XP_KINDS, type XpKind, type XpSlug, type XpUnit } from "./kinds";
import { xpOfKind, xpPublic, type XpSession } from "./session";

// The rides anyone can book, as data for a booking partner (app/api/xp/feed/route.ts): what a connectivity partner needs
// to show them with a Book link on our Google Business Profile (Google's Things to do; DEPLOY.md, "Google Maps and Things to
// do"). Its operator booking module takes bike rentals and outdoor activities, at a final price that everyone may pay, on
// a page of ours that sells that very thing - so a date is here only while anyone at all can book it at the price said:
// never a members' date or one members book first, one for men or for women alone, one held by a tag or a ride code, one
// where staff approve each rider, one booked on another site, a full one, nor a number of places. Plain logic, so it can be tested.

export type XpFeedDate = {
  /** The date's own name: an event's title, else its kind's. */
  name: string;
  /** Riyadh's day and times; no end when the session says none. */
  date: string; start: string; end: string | null;
  place: string | null;
  /** In SAR, VAT included, 0 when it is free; `from` when the bike type changes it. `per`: a bike or a person. */
  price: number; from: boolean; per: XpUnit | null;
  url: string;
};
export type XpFeedKind = { id: XpSlug; name: string; text: string | null; image: string | null; url: string; dates: XpFeedDate[] };

// Victory Lap's price is told to those who may book it alone (lib/xp/session.ts xpPrice): theirs, whoever asks
const forAnyone = (s: XpSession): boolean =>
  xpPublic(s) && s.kind !== "vlap" && s.gender !== "male" && s.gender !== "female" && !s.early && !s.approval && !s.byCode && !s.out
  && s.bookable && (s.status === "open" || s.status === "few") && !!s.start && (s.free || s.priceFrom != null);

const abs = (href: string) => (/^https?:\/\//.test(href) ? href : `${SITE_URL}${href}`);

/** Each kind the public texts name that has such a date, with its dates, soonest first. */
export function xpFeed(o: { sessions: readonly XpSession[]; names: Record<XpKind["kind"], string>; facts: Record<XpKind["kind"], Pick<XpKindFacts, "pitch" | "photos">>; locale: string }): XpFeedKind[] {
  const link = (path: string) => abs(langPath(path, o.locale));
  return XP_KINDS.filter((k) => k.public && k.nameKey).map((k) => {
    const image = xpShareImage(k, o.locale, o.facts[k.kind].photos[0]);
    return {
      id: k.slug, name: o.names[k.kind], text: o.facts[k.kind].pitch || null, image: image ? abs(image) : null, url: link(`/experiences/${k.slug}`),
      dates: xpOfKind(o.sessions, k.slug).filter(forAnyone).map((s) => ({
        name: s.name, date: s.date, start: s.start!, end: s.end, place: s.place?.name || null, price: s.free ? 0 : s.priceFrom!, from: s.from, per: s.unit, url: link(s.href),
      })),
    };
  }).filter((k) => k.dates.length > 0);
}
