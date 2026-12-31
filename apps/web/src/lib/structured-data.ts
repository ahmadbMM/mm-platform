import { DEFAULT_SHARE_IMAGE, SITE_ALT_NAMES, SITE_NAME, SITE_NAME_AR, SITE_URL, langPath, oneName } from "@/lib/seo";
import { BOOKING_URL } from "@/lib/links";
import type { CatalogModel } from "@/lib/catalog";
import { holidaysOf } from "@/lib/store-hours";
import { riyadhClock } from "@/lib/workshop-days";
import { siteSchema } from "@/content/pages/site";

// Structured data (schema.org JSON-LD) for search engines: the site's name, who the company is and
// where its two branches are (Home), the Journal's articles, the bike catalogue's models and where
// each catalogue page sits. A ride's own Event data is lib/xp/kind-meta.ts's, on its date's page
// alone: search engines take one event a page, at that event's own address, so no list of rides
// carries any. Everything comes from what staff set on the site; nothing here is shown to visitors.
// Every "@type" is one schema.org defines (a type it does not is no business, no event, nothing):
// lib/__tests__/structured-data.test.ts keeps the list.
type Sec = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const N = (v: unknown) => (typeof v === "number" ? v : NaN);
/** A link staff set, when it leads to another site; "" for anything else (a page of this one). */
const webLink = (v: unknown) => (/^https?:\/\//.test(S(v)) ? S(v) : "");
const abs = (u: string) => (/^https?:\/\//.test(u) ? u : `${SITE_URL}${u.startsWith("/") ? "" : "/"}${u}`);
const hour = (h: number) => `${String(Math.min(23, Math.max(0, Math.floor(h === 24 ? 23 : h)))).padStart(2, "0")}:${h === 24 ? "59" : "00"}`;

const DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

/** A pin staff gave ("latitude,longitude") as search engines read it, or undefined for anything that is not two
 *  coordinates on the globe. */
export function geoData(pin: unknown): object | undefined {
  const m = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(S(pin).replace(/\s+/g, ""));
  const latitude = Number(m?.[1]), longitude = Number(m?.[2]);
  return m && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { "@type": "GeoCoordinates", latitude, longitude } : undefined;
}

/** A branch's address from the one line staff write ("Thu Al-Nurayn St, Al Sharafeyah, Jeddah 23218"): the postcode at its
 *  end is a field of its own, and the town that closes the line is not said again in the street. Both branches are in Jeddah. */
function addressData(line: string, locale: string): object | undefined {
  if (!line) return undefined;
  const ar = locale === "ar";
  const post = /(?:^|\D)(\d{5})(?:-\d{4})?\s*$/.exec(line)?.[1];
  const street = (post ? line.slice(0, line.lastIndexOf(post)) : line).replace(/[\s,،]+$/, "").replace(/\s*[,،]\s*(?:Jeddah|جدة)$/i, "");
  return {
    "@type": "PostalAddress", streetAddress: street || undefined, postalCode: post,
    addressLocality: ar ? "جدة" : "Jeddah", addressRegion: ar ? "منطقة مكة المكرمة" : "Makkah Province", addressCountry: "SA",
  };
}

/** The days a line of staff's names ("Sunday, Tuesday", "Sun & Tue"), in the week's order. None when it says anything
 *  else ("Sun-Thu", "Fri closed"): no hours are better than the wrong days. */
function daysOf(line: string): string[] {
  const said = line.toLowerCase().split(/[\s,،&/]+|\band\b/).filter(Boolean)
    .map((w) => DAYS.find((d) => w.length > 2 && `${d.toLowerCase()}s`.startsWith(w)));
  return said.every(Boolean) ? DAYS.filter((d) => said.includes(d)) : [];
}

/** A branch's pin; not the one the site came with once staff gave the branch another directions link: it has moved. */
function pinOf(c: Sec, pin: string, map: string): object | undefined {
  const first = (id: string) => { const d = siteSchema.sections.find((x) => x.id === "contact")?.fields.find((f) => f.id === id)?.def; return S(d && typeof d === "object" && "en" in d ? d.en : d); };
  return S(c[pin]) === first(pin) && S(c[map]) !== first(map) ? undefined : geoData(c[pin]);
}

const MAP_LANG: Record<string, string> = { tl: "fil", zh: "zh-CN" }; // where Google writes one of the site's languages another way
/** The map on Home: the store's pin up close, by the same rule as the store's place in the page's data (an address staff moved
 *  without its pin has none); without a pin, the search by name it always was, which showed the whole city. */
export function storeMap(c: Sec, locale: string): string {
  const at = pinOf(c, "mapsPin", "mapsHref") as { latitude: number; longitude: number } | undefined;
  return `https://www.google.com/maps?q=${at ? `${at.latitude},${at.longitude}&z=16` : "Micromobility+Jeddah+Saudi+Arabia"}&hl=${MAP_LANG[locale] ?? locale}&output=embed`;
}

const hoursData = (days: readonly string[], open: number, close: number): object[] | undefined =>
  days.length && Number.isFinite(open) && Number.isFinite(close)
    ? [{ "@type": "OpeningHoursSpecification", dayOfWeek: days.map((d) => `https://schema.org/${d}`), opens: hour(open), closes: hour(close) }]
    : undefined;

/** The site itself, the company, and its two branches - the store and the pop-up at the Corniche Circuit - each with its
 *  address, its pin and its hours, for Home. `site` is the resolved "site" page. The site's name is said here once, with the
 *  names it also goes by: Google shows it above every result. */
export function companyData(site: Record<string, Sec>, locale: string, today = riyadhClock(new Date()).slice(0, 10)): object[] {
  const c = site.contact ?? {}, legal = site.legal ?? {}, social = site.social ?? {};
  // its accounts elsewhere, each branch's Google Business Profile among them, so a search engine ties the map's listing to the site
  // and the booking app, the company's other address
  const sameAs = [...new Set([BOOKING_URL.replace(/\/$/, ""), ...[...Object.values(social), c.googleProfile, c.jccGoogleProfile].map(webLink).filter(Boolean)])];
  const web = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    url: `${SITE_URL}/`,
    name: SITE_NAME,
    alternateName: SITE_ALT_NAMES,
    publisher: { "@id": `${SITE_URL}/#organization` },
  };
  const org = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    alternateName: SITE_ALT_NAMES,
    legalName: S(legal.legalName) || undefined,
    url: SITE_URL,
    logo: abs("/site/logo-dark.png"),
    email: S(c.email) || undefined,
    telephone: S(c.phone) || undefined,
    foundingDate: "2016",
    sameAs,
  };
  // schema.org's BikeStore: a Store, which is a LocalBusiness, the family Google reads a branch's address and hours from
  const branch = (id: string, b: { name: string; alternateName?: string; address: string; map: string; pin: object | undefined; hours: object[] | undefined; special?: object[] }) => ({
    "@context": "https://schema.org",
    "@type": "BikeStore",
    "@id": `${SITE_URL}/#${id}`,
    name: b.name,
    alternateName: b.alternateName,
    url: langPath(SITE_URL + "/", locale),
    image: abs(DEFAULT_SHARE_IMAGE),
    parentOrganization: { "@id": `${SITE_URL}/#organization` },
    telephone: S(c.phone) || undefined,
    email: S(c.email) || undefined,
    hasMap: b.map || undefined,
    geo: b.pin,
    address: addressData(b.address, locale),
    openingHoursSpecification: b.hours,
    specialOpeningHoursSpecification: b.special?.length ? b.special : undefined,
  });
  const store = branch("store", {
    name: SITE_NAME, alternateName: SITE_NAME_AR, address: S(c.address), map: webLink(c.googleProfile) || S(c.mapsHref), pin: pinOf(c, "mapsPin", "mapsHref"),
    hours: hoursData(c.fridayClosed === true ? DAYS.filter((d) => d !== "Friday") : DAYS, N(c.openHour), N(c.closeHour)),
    // the holidays still ahead; a day opened and closed at 00:00 is a day the store is shut
    special: holidaysOf(c).filter((h) => h.until >= today).map((h) => ({ "@type": "OpeningHoursSpecification", validFrom: h.from, validThrough: h.until, opens: h.closed ? "00:00" : hour(h.openHour), closes: h.closed ? "00:00" : hour(h.closeHour) })),
  });
  // the pop-up's hours only once staff have named its days: a guess would send riders to a closed booth
  const jcc = S(c.jccName) && S(c.jccAddress)
    ? [branch("jcc", { name: oneName(S(c.jccName)), address: S(c.jccAddress), map: webLink(c.jccGoogleProfile) || S(c.jccHref), pin: pinOf(c, "jccPin", "jccHref"), hours: hoursData(daysOf(S(c.jccDays)), N(c.jccOpenHour), N(c.jccCloseHour)) })]
    : [];
  return [web, org, store, ...jcc];
}

export type EventCity = "Jeddah" | "Riyadh" | "Thuwal";
/** The city a session is in, for its address in Event data, from its place as staff wrote it and as the page names it, in
 *  English or Arabic: one that says Jeddah ("Riyadh Street, Jeddah" too), else Riyadh, else KAUST's Thuwal; null when it names none. الرياض as a word of its own: "sports" (الرياضية) starts with the same letters. */
export function eventCity(...places: (string | null | undefined)[]): EventCity | null {
  const p = places.filter(Boolean).join(" · ");
  if (/jeddah|جد[ةه]/i.test(p)) return "Jeddah";
  if (/\briyadh\b|الرياض(?![\u0621-\u064a])/i.test(p)) return "Riyadh";
  return /\bkaust\b|\bthuwal\b|كاوست/i.test(p) ? "Thuwal" : null;
}

/** The Help page's questions and answers (FAQPage), or null when it has none. An answer is plain text: any markup in
 *  what staff wrote is left out. */
export function faqData(items: { q: string; a: string }[]): object | null {
  const plain = (v: string) => v.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const list = items.map((x) => ({ q: plain(x.q), a: plain(x.a) })).filter((x) => x.q && x.a);
  if (!list.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: list.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })),
  };
}

/** One Journal article. */
export function articleData(p: { title: string; excerpt: string; date: string; cover: string; slug: string }, locale: string): object {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: p.title,
    description: p.excerpt || undefined,
    datePublished: p.date || undefined,
    image: abs(p.cover || DEFAULT_SHARE_IMAGE),
    mainEntityOfPage: langPath(`${SITE_URL}/journal/${p.slug}`, locale),
    author: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    publisher: { "@type": "Organization", name: SITE_NAME, logo: { "@type": "ImageObject", url: abs("/site/logo-dark.png") } },
  };
}

/** One model of the bike catalogue (lib/catalog.ts), offered as what a ride on it costs: a rental
 *  (LeaseOut), not a sale - the store sells on its own site. Search engines take a Product only with
 *  an offer (or reviews, which the catalogue has none of), so a model with no ride price gets none:
 *  null. */
export function productData(model: CatalogModel, locale: string, x: { path: string; image: string; category: string; description: string; price: number | null; bookUrl: string }): object | null {
  if (x.price === null || !(x.price > 0)) return null;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: [model.brand, model.name].map(S).filter(Boolean).join(" "),
    brand: S(model.brand) ? { "@type": "Brand", name: S(model.brand) } : undefined,
    image: abs(x.image || DEFAULT_SHARE_IMAGE),
    description: S(x.description) || undefined,
    category: S(x.category) || undefined,
    url: langPath(SITE_URL + x.path, locale),
    manufacturer: S(model.brand) ? { "@type": "Organization", name: S(model.brand) } : undefined,
    offers: {
      "@type": "Offer", price: x.price, priceCurrency: "SAR", availability: "https://schema.org/InStock",
      businessFunction: "http://purl.org/goodrelations/v1#LeaseOut", url: abs(x.bookUrl),
    },
  };
}

/** Where a catalogue page sits - Bikes › Road › Carbon › the model - for the trail search engines
 *  show under a result. The last item is the page itself, at its own address. */
export function breadcrumbData(items: { name: string; path: string }[], locale: string): object {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.name, item: langPath(SITE_URL + x.path, locale) })),
  };
}
