import { DEFAULT_SHARE_IMAGE, langPath, SITE_NAME, SITE_URL } from "@/lib/seo";
import { geoData, type EventCity } from "@/lib/structured-data";
import type { XpKindFacts } from "./facts";
import type { XpKind } from "./kinds";
import { xpPriceText, xpShortDay, xpWhen } from "./kind-view";
import { xpPublic, xpTime, type XpResolved, type XpSession } from "./session";

// What a link to a kind's page, or to one of its dates, says of itself (the owner's picks XB03-B and XF01,
// 2026-12-01): its own title ("Saturday Social Ride · Sat 5 Dec"), a line built from facts (its time, its place, its
// price or the word Free) and a shorter one for a shared link's card, its own picture, and, on a PUBLIC date alone,
// schema.org Event data a search engine can list. A members' date, and every date of a kind only some visitors see,
// carries no Event data and stays out of search engines (the pages say so through `closed`). Nothing here holds a number
// of people or of places (XL06-B): an offer is in stock or sold out, in words. Plain logic, so it can be tested.

type MoneyWords = { free: string; price: { from: string; bike: string; person: string } };

/** Facts joined by the site's middle dot, kept to about a line of a preview: a fact that would run past `max`
 *  characters is left out whole, never cut. */
export function xpFactLine(parts: readonly (string | null | undefined)[], max = 110): string {
  let out = "";
  for (const p of parts) {
    const t = (p ?? "").trim();
    if (!t) continue;
    const next = out ? `${out} · ${t}` : t;
    if (next.length > max && out) break;
    out = next;
  }
  return out;
}

/** The picture a shared link shows: the kind's first staff photo; else the kind's own card (its colour and its name,
 *  1200 x 630, built by scripts/xp-share-images.mjs into public/share/xp) for a kind every visitor sees and the public
 *  texts name; else none, and the site's own picture stands in (lib/seo.ts). The card is drawn in English and in
 *  Arabic; every other language shows the English one. */
export function xpShareImage(kind: Pick<XpKind, "slug" | "public" | "nameKey">, locale: string, photo?: { src: string } | null): string | undefined {
  if (photo?.src && /^(?:https?:\/\/|\/(?!\/))/.test(photo.src)) return photo.src;
  return kind.public && kind.nameKey ? `/share/xp/${kind.slug}${locale === "ar" ? "-ar" : ""}.jpg` : undefined;
}

/** The pictures a date's Event data lists: the kind's card in the three shapes search engines ask for - wide, 4:3 and
 *  square, all drawn by scripts/xp-share-images.mjs - so each place that shows one has it whole. A staff photo stands
 *  alone, and so does the site's own picture for a kind with no card. */
export function xpEventImages(kind: Pick<XpKind, "slug" | "public" | "nameKey">, locale: string, photo?: { src: string } | null): string[] {
  const own = xpShareImage(kind, locale, photo);
  if (!own || own === photo?.src) return [own ?? DEFAULT_SHARE_IMAGE];
  return [own, ...["4x3", "1x1"].map((shape) => own.replace(/\.jpg$/, `-${shape}.jpg`))];
}

/** About what WhatsApp shows of a card's line before it cuts it. */
const SHARE_LINE = 80;

/** `description` is the search result's; `shareDescription` the shorter line of a shared link's card (lib/seo.ts pageMeta). */
export type XpMeta = { path: string; title: string; description?: string; shareDescription?: string; image?: string; noindex: boolean };

/** A date's place by its name; "" for one named by its meeting point alone, which tells the reader of a shared link nothing. */
const placeSaid = (s: Pick<XpSession, "place"> | null): string => (s?.place && !s.place.meet ? s.place.name : "");

/** A kind's own address: its name, and its pitch or what its dates say (the usual pattern or the next date, the
 *  place, the price). Where they do not all fit a card's line, the pitch is what gives way: when, where and how much
 *  come first there. */
export function xpKindMeta(at: XpResolved, o: { name: string; facts: Pick<XpKindFacts, "pitch" | "placeName" | "photos">; locale: string; today: string; every: string; words: MoneyWords }): XpMeta {
  const s = at.next ?? at.dates[0] ?? null;
  const when = (short: boolean) => xpWhen({ picked: null, dates: at.dates, next: at.next, locale: o.locale, today: o.today, every: o.every, short });
  const where = [placeSaid(s) || o.facts.placeName, s ? xpPriceText(s, o.words, o.locale) : ""];
  const card = [when(true), ...where], whole = xpFactLine([o.facts.pitch, ...card], Infinity);
  return {
    path: `/experiences/${at.kind.slug}`,
    title: `${o.name} · ${SITE_NAME}`,
    description: xpFactLine([o.facts.pitch, when(false), ...where]) || undefined,
    shareDescription: (whole.length <= SHARE_LINE ? whole : xpFactLine([...card, o.facts.pitch], SHARE_LINE)) || undefined,
    image: xpShareImage(at.kind, o.locale, o.facts.photos[0]),
    noindex: !at.kind.public,
  };
}

/** A date's own address: "<name> · <Sat 5 Dec>", and its time, its place and its price. */
export function xpDateMeta(s: XpSession, kind: XpKind, o: { locale: string; today: string; words: MoneyWords }): XpMeta {
  const facts = [xpTime(s, o.locale), placeSaid(s), xpPriceText(s, o.words, o.locale)];
  return {
    path: s.href,
    title: `${s.name} · ${xpShortDay(s.date, o.locale, o.today)} · ${SITE_NAME}`,
    description: xpFactLine(facts) || undefined,
    shareDescription: xpFactLine(facts, SHARE_LINE) || undefined,
    image: xpShareImage(kind, o.locale, s.photo),
    noindex: !xpPublic(s),
  };
}

const abs = (href: string) => (/^https?:\/\//.test(href) ? href : `${SITE_URL}${href}`);
const CITY_AR: Record<EventCity, string> = { Jeddah: "جدة", Riyadh: "الرياض", Thuwal: "ثول" };
const cityIn = (city: EventCity | undefined, locale: string) => city && (locale === "ar" ? CITY_AR[city] : city);
const stamp = (date: string, hhmm: string) => `${date}T${hhmm}:00+03:00`;
const nextDay = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** schema.org Event data for a public date staff called off, at the address it had (lib/xp/session.ts xpCalledOff), or
 *  null: every value as it was, as search engines ask, and cancelled. Only whether a place can still be had is left out:
 *  the row no longer says, and none can. */
export function xpCancelledLd(s: XpSession, o: Parameters<typeof xpEventLd>[1]): Record<string, unknown> | null {
  const ld = xpEventLd(s, o);
  return ld && { ...ld, eventStatus: "https://schema.org/EventCancelled", offers: { ...(ld.offers as Record<string, unknown>), availability: undefined } };
}

/** schema.org Event data for a date's own address, or null: only a date of a kind every visitor sees that is open to
 *  everyone (xpPublic), with a start. Its times are Riyadh's (+03:00); an end before its start is the next day's. The
 *  offer says the price (0 on a free date; no price at all where none is said to this visitor) and whether a place
 *  can still be had, never how many. The city is the one the date's own place says; `at` is what staff say of the
 *  kind's place (lib/xp/facts.ts): its town, for a place that says none, Jeddah when they say none either, and its street, said only of a date held at that very place - one that names its own is elsewhere. */
export function xpEventLd(s: XpSession, o: { locale: string; images?: readonly string[]; description?: string; at?: Pick<XpKindFacts, "placeName" | "city" | "street"> }): Record<string, unknown> | null {
  if (!xpPublic(s) || !s.start) return null;
  const url = abs(langPath(s.href, o.locale));
  const street = s.place?.name === o.at?.placeName ? o.at?.street : "";
  const price = s.free ? 0 : s.priceFrom;
  const sold = s.status === "full" || s.status === "waitlist";
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: s.name,
    description: o.description || undefined,
    startDate: stamp(s.date, s.start),
    endDate: s.end ? stamp(s.end > s.start ? s.date : nextDay(s.date), s.end) : undefined,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: s.place?.name
      ? {
          "@type": "Place", name: s.place.name,
          address: { "@type": "PostalAddress", streetAddress: street || undefined, addressLocality: cityIn(s.place.city, o.locale) || o.at?.city || cityIn("Jeddah", o.locale), addressCountry: "SA" },
          geo: geoData(s.place.pin),
        }
      : undefined,
    image: o.images?.length ? o.images.map(abs) : undefined,
    url,
    offers: {
      "@type": "Offer",
      url,
      ...(price != null ? { price: Number(price.toFixed(2)), priceCurrency: "SAR" } : {}),
      availability: sold ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
      ...(s.status === "notOpen" && s.opensAt ? { validFrom: new Date(s.opensAt).toISOString() } : {}),
    },
    organizer: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
  };
}
