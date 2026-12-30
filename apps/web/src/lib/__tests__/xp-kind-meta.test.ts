import { existsSync, readFileSync, statSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { xpKindWords } from "@/components/xp/XpKind.words";
import { xpWords } from "@/components/xp/xp.words";
import { toSession, type RideSession } from "../rides";
import { XP_KINDS, xpKindFor } from "../xp/kinds";
import { xpFacts } from "../xp/facts";
import { xpDateMeta, xpEventImages, xpEventLd, xpFactLine, xpKindMeta, xpShareImage } from "../xp/kind-meta";
import { xpSitemapPaths } from "../xp/kind-sitemap";
import type { XpSession } from "../xp/session";
import { at, FACTS, free, xs } from "./xp-kind-fixtures";

// What a link to a kind's page or to one of its dates says of itself (lib/xp/kind-meta.ts; the owner's picks XB03-B and
// XF01): its title, its line of facts, its picture, and Event data on a public date alone. And the kinds' addresses in
// the sitemap, only once the switch is on for everyone (lib/xp/kind-sitemap.ts).

const EN = xpWords("en"), TODAY = "2026-12-01";
const o = { locale: "en", today: TODAY, words: EN };

describe("a date's own address", () => {
  const jcc = xs({ id: "2026-12-05", date: "2026-12-05", name: "Open Sports Day" });
  it("is titled with the name and the day, and described by its time, place and price", () => {
    const m = xpDateMeta(jcc, xpKindFor("jcc"), o);
    expect(m.path).toBe("/experiences/open-sports-day/2026-12-05");
    expect(m.title).toBe("Open Sports Day · Sat 5 Dec · MicroMobility");
    expect(m.description).toBe("8 PM – 10 PM · Jeddah Corniche Circuit · from SAR 57.50 per bike");
    expect(m.description!.length).toBeLessThanOrEqual(110);
    expect(m.shareDescription).toBe(m.description); // short enough for a shared link's card as it is
    expect(m.image).toBe("/share/xp/open-sports-day.jpg");
    expect(m.noindex).toBe(false);
  });
  it("gives a shared link's card a line of 80 characters at most, a fact that does not fit left out whole", () => {
    const far = { ...jcc, place: { name: "King Abdullah University of Science and Technology", map: null, pin: null } };
    const m = xpDateMeta(far, xpKindFor("jcc"), o);
    expect(m.description).toBe("8 PM – 10 PM · King Abdullah University of Science and Technology · from SAR 57.50 per bike");
    expect(m.shareDescription).toBe("8 PM – 10 PM · King Abdullah University of Science and Technology");
  });
  it("says Free on a free date, and in Arabic speaks Arabic with Western digits", () => {
    const yoga = free({ id: "y", date: "2026-12-06", kind: "yoga", name: "Hatha Yoga for Cyclists", start: "17:00", end: "18:30", place: { name: "SILKDEER", map: null, pin: null } });
    expect(xpDateMeta(yoga, xpKindFor("yoga"), o).description).toBe("5 PM – 6:30 PM · SILKDEER · Free");
    const ar = xpDateMeta({ ...jcc, name: "يوم الرياضة المفتوح" }, xpKindFor("jcc"), { locale: "ar", today: TODAY, words: xpWords("ar") });
    expect(ar.title).toContain("يوم الرياضة المفتوح");
    expect(ar.description).toContain("للدراجة");
    expect(`${ar.title} ${ar.description}`).not.toMatch(/[٠-٩]/);
    expect(ar.image).toBe("/share/xp/open-sports-day-ar.jpg");
  });
  it("keeps a members' date, and any date of a kind some visitors alone see, out of search engines", () => {
    expect(xpDateMeta(free({ id: "s", date: "2026-12-05", kind: "saturday", members: true }), xpKindFor("saturday"), o).noindex).toBe(true);
    const wed = xpDateMeta(free({ id: "w", date: "2026-12-09", kind: "wed" }), xpKindFor("wed"), o);
    expect(wed.noindex).toBe(true);
    expect(wed.image).toBeUndefined(); // the site's own picture stands in
  });
  it("shows the staff photo as its picture once there is one", () => {
    expect(xpDateMeta({ ...jcc, photo: { src: "/media/circuit.jpg", alt: "" } }, xpKindFor("jcc"), o).image).toBe("/media/circuit.jpg");
    expect(xpShareImage(xpKindFor("jcc"), "en", { src: "data:image/png;base64,AAAA" })).toBe("/share/xp/open-sports-day.jpg");
  });
});

describe("a kind's own address", () => {
  const every = xpKindWords("en").every;
  it("is titled with the kind's name and described by its pitch and what its dates say", () => {
    const dates = [free({ id: "a", date: "2026-12-05", kind: "saturday", start: "06:30", end: "08:30", place: { name: "Meeting point", map: null, pin: null, meet: true } }),
      free({ id: "b", date: "2026-12-12", kind: "saturday", start: "06:30", end: "08:30", place: { name: "Meeting point", map: null, pin: null, meet: true } })];
    const m = xpKindMeta(at("saturday", dates), { name: "Saturday Social Ride", facts: FACTS, locale: "en", today: TODAY, every, words: EN });
    const line = "Every Saturday · 6:30 AM – 8:30 AM · Free"; // "Meeting point" is no place to one who reads a shared link
    expect(xpDateMeta(dates[0], xpKindFor("saturday"), o).description).toBe("6:30 AM – 8:30 AM · Free");
    expect(m).toEqual({ path: "/experiences/saturday-ride", title: "Saturday Social Ride · MicroMobility", description: line, shareDescription: line, image: "/share/xp/saturday-ride.jpg", noindex: false });
    const pitched = xpKindMeta(at("saturday", dates), { name: "Saturday Social Ride", facts: { ...FACTS, pitch: "A social ride along the Corniche, for every level" }, locale: "en", today: TODAY, every, words: EN });
    expect(pitched.description).toMatch(/^A social ride along the Corniche, for every level · Every Saturday/);
    expect(pitched.shareDescription).toBe(line); // on a card when, where and how much stay, and the pitch gives way
  });
  it("keeps the day, the place and the price on a shared link's card, the day said short", () => {
    const one = [xs({ id: "a", date: "2026-12-27", start: "21:00", end: "23:00" })];
    const m = xpKindMeta(at("jcc", one), { name: "Open Sports Day", facts: FACTS, locale: "en", today: TODAY, every, words: EN });
    expect(m.description).toBe("Sunday · 27 Dec · 9 PM – 11 PM · Jeddah Corniche Circuit · from SAR 57.50 per bike");
    expect(m.shareDescription).toBe("Sun 27 Dec · 9 PM – 11 PM · Jeddah Corniche Circuit · from SAR 57.50 per bike");
    expect(m.shareDescription!.length).toBeLessThanOrEqual(80);
    // between dates: the pitch and the place, in their own order while they fit
    const kt = xpKindMeta(at("ktri", []), { name: "KAUST Triathlon", facts: { ...FACTS, pitch: "Swim · Bike · Run", placeName: "KAUST Urban Beach" }, locale: "en", today: TODAY, every, words: EN });
    expect(kt.shareDescription).toBe("Swim · Bike · Run · KAUST Urban Beach");
  });
  it("has no description when nothing is known, and stays out of search for a kind some visitors alone see", () => {
    const none = xpKindMeta(at("workshop", []), { name: "T100 Triathlon Prep", facts: FACTS, locale: "en", today: TODAY, every, words: EN });
    expect(none.description).toBeUndefined();
    expect(none.shareDescription).toBeUndefined();
    expect(none.noindex).toBe(false);
    expect(xpKindMeta(at("farm", []), { name: "x", facts: FACTS, locale: "en", today: TODAY, every, words: EN })).toMatchObject({ noindex: true, image: undefined });
  });
  it("leaves a fact out whole rather than cut it", () => {
    expect(xpFactLine(["a".repeat(60), "b".repeat(60), "c"], 110)).toBe("a".repeat(60));
    expect(xpFactLine(["", null, undefined, " x "])).toBe("x");
  });
});

describe("Event data (schema.org)", () => {
  const jcc = xs({ id: "2026-12-05", date: "2026-12-05", name: "Open Sports Day" });
  const ld = (s: XpSession, more: Omit<Parameters<typeof xpEventLd>[1], "locale"> = {}) => xpEventLd(s, { locale: "en", ...more });
  const place = (d: unknown) => (d as { location: { name: string; address: Record<string, unknown>; geo?: unknown } }).location;
  it("is given for a public date: its name, Riyadh's times, its place and pin, its price and whether a place can be had", () => {
    expect(ld(jcc, { images: ["/share/xp/open-sports-day.jpg"] })).toEqual({
      "@context": "https://schema.org", "@type": "Event", name: "Open Sports Day", description: undefined,
      startDate: "2026-12-05T20:00:00+03:00", endDate: "2026-12-05T22:00:00+03:00",
      eventStatus: "https://schema.org/EventScheduled", eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      location: { "@type": "Place", name: "Jeddah Corniche Circuit", address: { "@type": "PostalAddress", addressLocality: "Jeddah", addressCountry: "SA" }, geo: { "@type": "GeoCoordinates", latitude: 21.624565, longitude: 39.106812 } },
      image: ["https://micromobility.sa/share/xp/open-sports-day.jpg"],
      url: "https://micromobility.sa/experiences/open-sports-day/2026-12-05?lang=en",
      offers: { "@type": "Offer", url: "https://micromobility.sa/experiences/open-sports-day/2026-12-05?lang=en", price: 57.5, priceCurrency: "SAR", availability: "https://schema.org/InStock" },
      organizer: { "@type": "Organization", name: "MicroMobility", url: "https://micromobility.sa" },
    });
  });
  it("says the town of its kind's place, and the street staff gave on the dates held there alone", () => {
    const facts = (locale: "en" | "ar", content: Record<string, unknown> | null = null) => xpFacts(content, locale).kinds;
    // the race at KAUST is in Thuwal, not in Jeddah; every other kind is in Jeddah, in Arabic on the Arabic page
    const kt = free({ id: "k", date: "2026-12-05", kind: "ktri", place: { name: "KAUST Urban Beach", map: null, pin: null } });
    expect(place(ld(kt, { at: facts("en").ktri })).address).toEqual({ "@type": "PostalAddress", streetAddress: undefined, addressLocality: "Thuwal", addressCountry: "SA" });
    expect(place(ld(kt, { at: facts("ar").ktri })).address.addressLocality).toBe("ثول");
    expect(place(ld(jcc, { at: facts("en").jcc })).address.addressLocality).toBe("Jeddah");
    expect(place(ld(jcc, { at: facts("ar").jcc })).address.addressLocality).toBe("جدة");
    expect(xpFacts(null, "fr").kinds.ktri.city).toBe("Thuwal"); // written in English and Arabic alone: search engines read it, visitors do not
    const at2 = facts("en", { "xp.jcc.street": { en: "Al Corniche Rd", ar: "طريق الكورنيش" }, "xp.jcc.city": { en: "", ar: "" } }).jcc;
    expect(place(ld(jcc, { at: at2 })).address).toMatchObject({ streetAddress: "Al Corniche Rd", addressLocality: "Jeddah" }); // a town cleared reads as Jeddah
    const elsewhere = { ...jcc, place: { name: "Obhur Marina", map: null, pin: null } };
    expect(place(ld(elsewhere, { at: at2 })).address.streetAddress).toBeUndefined();
    expect(place(ld(elsewhere, { at: at2 })).geo).toBeUndefined();
  });
  it("lists the kind's card in the three shapes search engines ask for, a staff photo or the site's picture alone", () => {
    expect(xpEventImages(xpKindFor("jcc"), "en")).toEqual(["/share/xp/open-sports-day.jpg", "/share/xp/open-sports-day-4x3.jpg", "/share/xp/open-sports-day-1x1.jpg"]);
    expect(xpEventImages(xpKindFor("jcc"), "ar")).toEqual(["/share/xp/open-sports-day-ar.jpg", "/share/xp/open-sports-day-ar-4x3.jpg", "/share/xp/open-sports-day-ar-1x1.jpg"]);
    expect(xpEventImages(xpKindFor("jcc"), "en", { src: "/media/circuit.jpg" })).toEqual(["/media/circuit.jpg"]);
    expect(xpEventImages(xpKindFor("t100r"), "en")).toEqual(["/site/og.jpg"]);
    expect((ld(jcc, { images: xpEventImages(xpKindFor("jcc"), "en") }) as { image: string[] }).image[2]).toBe("https://micromobility.sa/share/xp/open-sports-day-1x1.jpg");
    expect((ld(jcc) as { image?: string[] }).image).toBeUndefined();
  });
  it("says 0 on a free date, sold out on a full one, no price where none is told, and the next day for an end past midnight", () => {
    const yoga = free({ id: "y", date: "2026-12-06", kind: "yoga", start: "17:00", end: "18:30", place: { name: "SILKDEER", map: null, pin: null } });
    const y = ld(yoga) as { offers: Record<string, unknown>; location: Record<string, unknown> };
    expect(y.offers).toMatchObject({ price: 0, priceCurrency: "SAR", availability: "https://schema.org/InStock" });
    expect(y.location.geo).toBeUndefined();
    expect((ld({ ...jcc, status: "full", bookable: false }) as { offers: Record<string, unknown> }).offers.availability).toBe("https://schema.org/SoldOut");
    expect((ld({ ...jcc, status: "waitlist" }) as { offers: Record<string, unknown> }).offers.availability).toBe("https://schema.org/SoldOut");
    const untold = xs({ id: "v", date: "2026-12-05", kind: "vlap", unit: null, from: false });
    delete untold.priceFrom;
    expect((ld(untold) as { offers: Record<string, unknown> }).offers).not.toHaveProperty("price");
    expect((ld({ ...jcc, start: "22:00", end: "00:30" }) as { endDate: string }).endDate).toBe("2026-12-06T00:30:00+03:00");
    expect((ld({ ...jcc, end: null }) as { endDate?: string }).endDate).toBeUndefined();
  });
  it("is absent for a members' date, for a kind some visitors alone see, and for a date with no time", () => {
    expect(ld(free({ id: "s", date: "2026-12-05", kind: "saturday", members: true }))).toBeNull();
    for (const kind of ["farm", "paint", "wed", "petromin"] as const) expect(ld(free({ id: "m", date: "2026-12-05", kind })), kind).toBeNull();
    expect(ld({ ...jcc, start: null, end: null })).toBeNull();
  });
  it("never holds a number of places or people, whatever the date's state", () => {
    for (const s of [jcc, { ...jcc, status: "few" as const }, { ...jcc, status: "waitlist" as const }, { ...jcc, status: "full" as const, bookable: false }]) {
      const text = JSON.stringify(ld(s, { images: xpEventImages(xpKindFor("jcc"), "en"), description: "An evening on the circuit", at: xpFacts(null, "en").kinds.jcc }));
      expect(text).not.toMatch(/capacity|remaining|attendee|inventory|maximum|spots?|seats?|left/i);
    }
  });
});

describe("the kinds' share pictures (scripts/xp-share-images.mjs)", () => {
  const script = readFileSync("scripts/xp-share-images.mjs", "utf8");
  it("exist in English and in Arabic for every kind everyone sees and the public texts name, in its own colour and in three shapes", async () => {
    const wanted = XP_KINDS.filter((k) => k.public && k.nameKey);
    expect(wanted.length).toBeGreaterThan(8);
    for (const k of wanted) {
      expect(script, k.slug).toContain(`["${k.slug}", "${k.color}",`);
      for (const locale of ["en", "ar"]) {
        const shapes = xpEventImages(k, locale);
        expect(shapes[0]).toBe(xpShareImage(k, locale));
        for (const [i, height] of [630, 900, 1200].entries()) {
          const file = `public${shapes[i]}`;
          expect(existsSync(file), file).toBe(true);
          const size = statSync(file).size;
          expect(size, file).toBeGreaterThan(10_000);
          expect(size, file).toBeLessThan(300_000); // well under what WhatsApp will fetch
          expect(await sharp(file).metadata(), file).toMatchObject({ format: "jpeg", width: 1200, height });
        }
      }
    }
  });
  it("name no kind that only some visitors see, nor the two events whose words are the server's alone", () => {
    for (const k of XP_KINDS.filter((x) => !x.public || !x.nameKey)) {
      expect(script).not.toContain(`["${k.slug}"`);
      expect(xpShareImage(k, "en")).toBeUndefined();
    }
    expect(script).not.toMatch(/Farm House|Blood Donation|Petromin/i);
  });
});

describe("the sitemap's addresses (xpSitemapPaths)", () => {
  const row = (id: string, date: string, kind: string | null, more: Record<string, unknown> = {}): RideSession => toSession({
    id, session_date: date, status: "open", title: null, ride_kind: kind, event_kind: kind ? "community" : "regular", bike_slots: JSON.stringify({ _time: "20:00 - 22:00" }),
    open_to_all: true, paid_ride: !kind, capacity: 40, needs_approval: false, location: null, meet_url: null, cancelled_at: null, draft: false, opens_at: null, ...more,
  }, false, true)!;
  const NOW = "2026-12-01T12:00";
  const sessions = [row("j", "2026-12-06", null), row("y", "2026-12-07", "yoga"), row("s", "2026-12-05", "saturday", { open_to_all: false }), row("f", "2026-12-08", "farm"), row("old", "2026-11-20", "swim")];
  it("are empty until staff switch the rebuilt Experiences on for everyone", () => {
    expect(xpSitemapPaths(null, sessions, NOW)).toEqual([]);
    expect(xpSitemapPaths({}, sessions, NOW)).toEqual([]);
    expect(xpSitemapPaths({ "experiences.v2.on": false }, sessions, NOW)).toEqual([]);
  });
  it("then list each public kind with a date ahead open to everyone, and nothing else", () => {
    const paths = xpSitemapPaths({ "experiences.v2.on": true }, sessions, NOW);
    expect(paths).toEqual(["/experiences/open-sports-day", "/experiences/yoga"]);
    // not the members' Saturday date's kind, not the members' kind, not a kind whose only date has passed, never a date
    expect(paths.join(" ")).not.toMatch(/saturday-ride|farm-night|pool|\d{4}-\d{2}-\d{2}/);
  });
});
