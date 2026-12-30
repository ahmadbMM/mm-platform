import { describe, expect, it } from "vitest";
import { LOCALE_CODES } from "@/i18n/locales";
import { SHARE_LOGO, SITE_ALT_NAMES, SITE_NAME, oneName, pageMeta, shareTitleOf, tabTitle } from "../seo";

// What every page says of itself to search engines and on a shared link (lib/seo.ts pageMeta).

type Card = { images?: unknown; title: string; description?: string; siteName?: string; locale?: string; alternateLocale?: string[] };
const meta = (o: Partial<Parameters<typeof pageMeta>[0]> = {}) => {
  const m = pageMeta({ path: "/club", locale: "en", title: `The Club · ${SITE_NAME}`, ...o });
  return { title: m.title, description: m.description, og: m.openGraph as unknown as Card, tw: m.twitter as unknown as Card };
};

describe("a shared link's card", () => {
  it("says the page's title without the company's name, which stays in the tab's and the search result's", () => {
    const { title, og, tw } = meta();
    expect(title).toBe("The Club · MicroMobility");
    expect(og.title).toBe("The Club");
    expect(tw.title).toBe("The Club");
    expect(og.siteName).toBe("MicroMobility");
    // a date's own day is part of its name, not of the company's
    expect(shareTitleOf("Open Sports Day · Sun 27 Dec · MicroMobility")).toBe("Open Sports Day · Sun 27 Dec");
    expect(shareTitleOf("يوم الرياضة المفتوح · الأحد، 27 ديسمبر · MicroMobility")).toBe("يوم الرياضة المفتوح · الأحد، 27 ديسمبر");
  });
  it("an Arabic page's title ends with the name in Arabic, in the tab and the search result; the card still leaves it out", () => {
    const ar = meta({ locale: "ar", title: `التجارب · ${SITE_NAME}` });
    expect([ar.title, ar.og.title, ar.og.siteName]).toEqual(["التجارب · مايكروموبيليتي", "التجارب", "MicroMobility"]);
    expect(meta({ locale: "ar", title: "مايكروموبيليتي - دراجات فاخرة" }).title).toBe("مايكروموبيليتي - دراجات فاخرة");
    expect(meta({ locale: "ur", title: `تجربات · ${SITE_NAME}` }).title).toBe("تجربات · MicroMobility");
    expect(tabTitle("الخزائن | MicroMobility", "ar")).toBe("الخزائن · مايكروموبيليتي");
  });
  it("takes the name off its end alone, however it was typed there, and is never left empty", () => {
    for (const t of ["Lockers | MicroMobility", "Lockers · Micromobility", "Lockers · MicroMobility "]) expect(shareTitleOf(t), t).toBe("Lockers");
    expect(shareTitleOf("MicroMobility - Premium Bikes in Jeddah")).toBe("MicroMobility - Premium Bikes in Jeddah");
    expect(shareTitleOf("Riding with MicroMobility")).toBe("Riding with MicroMobility");
    expect(shareTitleOf("MicroMobility")).toBe("MicroMobility");
    expect(shareTitleOf(" · MicroMobility")).toBe("MicroMobility"); // a page whose own words are missing
  });
  it("takes a title and a line of its own where the page gives them, and the page's otherwise", () => {
    expect(meta({ description: "The long one, for a search result." }).og.description).toBe("The long one, for a search result.");
    const { title, description, og, tw } = meta({ shareTitle: "Join the Club", description: "The long one.", shareDescription: "The short one." });
    expect([title, description]).toEqual(["The Club · MicroMobility", "The long one."]);
    expect(og).toMatchObject({ title: "Join the Club", description: "The short one." });
    expect(tw).toMatchObject({ title: "Join the Club", description: "The short one." });
    expect(meta().og.description).toBeUndefined();
  });
  it("shows the logo on every page, one with a picture of its own too", () => {
    for (const o of [{}, { image: "/site/home/hero.jpg" }, { locale: "ar", image: "/share/xp/saturday-ride-ar.jpg" }]) {
      expect(meta(o).og.images).toEqual([SHARE_LOGO]);
      expect(meta(o).tw.images).toEqual([SHARE_LOGO]);
    }
  });
  it("names the page's other languages, never its own nor one the page does not exist in", () => {
    const en = meta().og, ar = meta({ locale: "ar" }).og;
    expect(en.locale).toBe("en_GB");
    expect(en.alternateLocale).toHaveLength(LOCALE_CODES.length - 1);
    expect(en.alternateLocale).toContain("ar_SA");
    expect(en.alternateLocale).not.toContain("en_GB");
    expect(ar.locale).toBe("ar_SA");
    expect(ar.alternateLocale).toContain("en_GB");
    expect(ar.alternateLocale).not.toContain("ar_SA");
    expect(new Set([ar.locale, ...ar.alternateLocale!])).toEqual(new Set([en.locale, ...en.alternateLocale!]));
    const noArabic = meta({ missing: ["ar"] }).og;
    expect(noArabic.alternateLocale).not.toContain("ar_SA");
    expect(noArabic.alternateLocale).toHaveLength(LOCALE_CODES.length - 2);
  });
});

describe("the company's name", () => {
  it("is spelt one way in every title, whatever staff's words or a translation write", () => {
    expect(meta({ title: `The Micromobility Club · ${SITE_NAME}` })).toMatchObject({ title: "The MicroMobility Club · MicroMobility", og: { title: "The MicroMobility Club" } });
    expect(meta({ title: "Micromobility – Vélos haut de gamme à Djeddah" })).toMatchObject({ title: "MicroMobility – Vélos haut de gamme à Djeddah", og: { title: "MicroMobility – Vélos haut de gamme à Djeddah" } });
    expect(oneName("Micromobilityクラブ")).toBe("MicroMobilityクラブ");
    expect(oneName("micromobility.sa")).toBe("micromobility.sa"); // an address, not the name
  });
  it("lists its other spellings with the Arabic one, never itself", () => {
    expect(SITE_ALT_NAMES).toContain("مايكروموبيليتي");
    expect(SITE_ALT_NAMES).not.toContain(SITE_NAME);
  });
});
