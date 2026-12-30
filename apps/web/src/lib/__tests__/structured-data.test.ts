import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { siteSchema } from "@/content/pages/site";
import { resolvePage, type Locale } from "../content";
import { breadcrumbData, companyData, eventCity, faqData, geoData, productData, storeMap } from "../structured-data";
import type { CatalogModel } from "../catalog";

type Node = Record<string, unknown>;
/** Home's data for a language, from what staff saved (nothing: the site's own words), each node by its @id. */
const home = (locale: Locale = "en", content: Record<string, unknown> | null = null) => {
  const nodes = companyData(resolvePage(siteSchema, content, locale) as unknown as Record<string, Node>, locale) as Node[];
  return Object.fromEntries(nodes.map((n) => [String(n["@id"]).replace("https://micromobility.sa/#", ""), JSON.parse(JSON.stringify(n)) as Node]));
};

// Home (lib/structured-data.ts companyData): the site's name, the company, and its two branches.
describe("companyData", () => {
  it("says the site's name once, with the names it also goes by, and whose site it is", () => {
    const { website, organization } = home();
    expect(website).toEqual({
      "@context": "https://schema.org", "@type": "WebSite", "@id": "https://micromobility.sa/#website", url: "https://micromobility.sa/",
      name: "MicroMobility", alternateName: ["Micromobility", "مايكروموبيليتي", "MMC"], publisher: { "@id": "https://micromobility.sa/#organization" },
    });
    expect(organization).toMatchObject({ "@type": "Organization", name: website.name, alternateName: website.alternateName, legalName: "MicroMobility Company Ltd." });
    expect(home("ar").website).toEqual(website); // one name in every language
  });
  it("gives the store as a BikeStore: its address in parts, its pin and its hours", () => {
    expect(home().store).toEqual({
      "@context": "https://schema.org", "@type": "BikeStore", "@id": "https://micromobility.sa/#store", name: "MicroMobility", alternateName: "مايكروموبيليتي",
      url: "https://micromobility.sa/?lang=en", image: "https://micromobility.sa/site/og.jpg", parentOrganization: { "@id": "https://micromobility.sa/#organization" },
      telephone: "+966566668818", email: "info@micromobility.sa", hasMap: "https://maps.app.goo.gl/zoJuVDraMQzDBD6f9",
      geo: { "@type": "GeoCoordinates", latitude: 21.5242616, longitude: 39.1902854 },
      address: { "@type": "PostalAddress", streetAddress: "Thu Al-Nurayn St, Al Sharafeyah", postalCode: "23218", addressLocality: "Jeddah", addressRegion: "Makkah Province", addressCountry: "SA" },
      openingHoursSpecification: [{ "@type": "OpeningHoursSpecification", opens: "14:00", closes: "22:00",
        dayOfWeek: ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"].map((d) => `https://schema.org/${d}`) }],
    });
    expect(home("ar").store.address).toEqual({ "@type": "PostalAddress", streetAddress: "شارع ذي النورين، الشرفية", postalCode: "23218", addressLocality: "جدة", addressRegion: "منطقة مكة المكرمة", addressCountry: "SA" });
  });
  it("gives the pop-up at the circuit as a branch of its own, its hours only once staff name its days", () => {
    const { jcc, store } = home();
    expect(jcc).toMatchObject({
      "@type": "BikeStore", name: "MicroMobility JCC Pop-up", hasMap: "https://maps.app.goo.gl/RgRGuy6gDT4F6Lve8", parentOrganization: store.parentOrganization,
      geo: { "@type": "GeoCoordinates", latitude: 21.6246875, longitude: 39.1068125 },
      address: { streetAddress: "Jeddah Corniche Circuit", addressLocality: "Jeddah", addressRegion: "Makkah Province", addressCountry: "SA" },
    });
    expect(jcc.address).not.toHaveProperty("postalCode");
    expect(jcc).not.toHaveProperty("openingHoursSpecification"); // never guessed: a wrong hour sends riders to a closed booth
    const days = (line: string) => (home("en", { "site.contact.jccDays": { en: line, ar: "" }, "site.contact.jccOpenHour": 20, "site.contact.jccCloseHour": 24 }).jcc.openingHoursSpecification as Node[] | undefined)?.[0];
    expect(days("Sunday, Tuesday")).toEqual({ "@type": "OpeningHoursSpecification", dayOfWeek: ["https://schema.org/Sunday", "https://schema.org/Tuesday"], opens: "20:00", closes: "23:59" });
    expect(days("tue & SUN")?.dayOfWeek).toEqual(["https://schema.org/Sunday", "https://schema.org/Tuesday"]);
    expect(days("Sundays and Tues")?.dayOfWeek).toEqual(["https://schema.org/Sunday", "https://schema.org/Tuesday"]);
    for (const line of ["evenings", "Sun\u2013Thu", "Sat-Thu", "Sat, Sun \u00b7 Fri closed", "every day but Friday"]) expect(days(line), line).toBeUndefined();
  });
  it("leaves the pop-up out once staff clear its name or address, and never puts a branch that moved at its old pin", () => {
    const none = { en: "", ar: "" }, at = { href: "https://maps.app.goo.gl/elsewhere" };
    expect(home("en", { "site.contact.jccName": none })).not.toHaveProperty("jcc");
    expect(home("en", { "site.contact.jccAddress": none })).not.toHaveProperty("jcc");
    expect(home("en", { "site.contact.jccHref": at }).jcc).not.toHaveProperty("geo");
    expect(home("en", { "site.contact.mapsHref": at }).store).not.toHaveProperty("geo");
    expect(home("en", { "site.contact.mapsHref": at, "site.contact.mapsPin": { en: "21.5,39.2", ar: "" } }).store.geo).toEqual({ "@type": "GeoCoordinates", latitude: 21.5, longitude: 39.2 });
  });
  it("shows the store on Home's map by its pin, in the page's language, and by its name once the address moved without one", () => {
    const at = { href: "https://maps.app.goo.gl/elsewhere" };
    const map = (locale: Locale, content: Record<string, unknown> = {}) => storeMap(resolvePage(siteSchema, content, locale).contact, locale);
    expect(map("en")).toBe("https://www.google.com/maps?q=21.5242616,39.1902854&z=16&hl=en&output=embed");
    expect(map("zh")).toContain("&hl=zh-CN&");
    expect(map("tl")).toContain("&hl=fil&");
    expect(map("ar", { "site.contact.mapsHref": at })).toBe("https://www.google.com/maps?q=Micromobility+Jeddah+Saudi+Arabia&hl=ar&output=embed");
    expect(map("ar", { "site.contact.mapsPin": { en: "javascript:1", ar: "" } })).toContain("q=Micromobility+Jeddah");
  });
  it("keeps a street as staff wrote it, taking off only a postcode at its end and the town that closes the line", () => {
    const at = (line: string) => home("en", { "site.contact.address": { en: line, ar: line } }).store.address as Node;
    expect(at("New St, Jeddah")).toMatchObject({ streetAddress: "New St" });
    expect(at("New St, Jeddah")).not.toHaveProperty("postalCode");
    expect(at("12 Old Jeddah 23218-4455")).toMatchObject({ streetAddress: "12 Old Jeddah", postalCode: "23218" });
    expect(at("7933 King Road")).toMatchObject({ streetAddress: "7933 King Road" });
    expect(at("Jeddah Corniche Circuit")).toMatchObject({ streetAddress: "Jeddah Corniche Circuit" });
  });
  it("leaves out a pin that is not one, and one staff cleared", () => {
    expect(home("en", { "site.contact.mapsPin": { en: "", ar: "" } }).store).not.toHaveProperty("geo");
    for (const bad of ["", "21.5", "91,39", "21,181", "21.6;39.1", "the store", null, 21.5, "https://maps.app.goo.gl/x"]) expect(geoData(bad), String(bad)).toBeUndefined();
    expect(geoData(" 21.5242616 , 39.1902854 ")).toEqual({ "@type": "GeoCoordinates", latitude: 21.5242616, longitude: 39.1902854 });
  });
});

// A type schema.org does not define is read as nothing: the store was once a "BicycleStore", which does not exist, and no
// search engine took it for a business. Every "@type" the site writes is one of these, each looked up on schema.org; look
// a new one up there before adding it. The store's and the Marketplace's are here too: they are on the staging branch.
describe("every @type the site writes", () => {
  const KNOWN = ["AggregateOffer", "AggregateRating", "Answer", "Article", "BikeStore", "Brand", "BreadcrumbList", "Event", "FAQPage", "GeoCoordinates", "ImageObject", "ListItem", "MerchantReturnPolicy", "Offer", "OpeningHoursSpecification", "Organization", "Person", "Place", "PostalAddress", "PriceSpecification", "Product", "PropertyValue", "QuantitativeValue", "Question", "Store", "UnitPriceSpecification", "WarrantyPromise", "WebSite"];
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.name === "__tests__" || e.name === "forms" ? [] : e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []);
  it("is one schema.org defines", () => {
    const used = new Set(files("src").flatMap((f) => [...readFileSync(f, "utf8").matchAll(/["']@type["']\s*:\s*(.{1,40})/g)].map((m) => /^["'](\w+)["']/.exec(m[1])?.[1] ?? `${f}: ${m[1]}`)));
    expect(used.size).toBeGreaterThan(10);
    expect([...used].filter((t) => !KNOWN.includes(t))).toEqual([]);
  });
});

// The breadcrumb trail search engines show under a catalogue page's result (lib/structured-data.ts).
describe("breadcrumbData", () => {
  it("lists the way to the page in order, each step at its address in the page's language", () => {
    expect(breadcrumbData([{ name: "Bikes", path: "/bikes" }, { name: "Road", path: "/bikes/road" }, { name: "Alvas DA54", path: "/bikes/road/carbon/da54" }], "ar")).toEqual({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Bikes", item: "https://micromobility.sa/bikes?lang=ar" },
        { "@type": "ListItem", position: 2, name: "Road", item: "https://micromobility.sa/bikes/road?lang=ar" },
        { "@type": "ListItem", position: 3, name: "Alvas DA54", item: "https://micromobility.sa/bikes/road/carbon/da54?lang=ar" },
      ],
    });
  });
});

// A catalogue model (lib/structured-data.ts productData): a Product only with what a ride costs.
describe("productData", () => {
  const model = { brand: "ALVAS", name: "DA54", ride_type: "Road" } as CatalogModel;
  const x = { path: "/bikes/road/alvas-da54", image: "/site/x.jpg", category: "Road", description: "A road bike.", bookUrl: "https://experiences.micromobility.sa/?lang=en" };
  it("offers a ride on it at its price in riyals, as a rental", () => {
    expect(productData(model, "en", { ...x, price: 75 })).toMatchObject({
      "@type": "Product", name: "ALVAS DA54",
      offers: { "@type": "Offer", price: 75, priceCurrency: "SAR", businessFunction: "http://purl.org/goodrelations/v1#LeaseOut", url: x.bookUrl },
    });
  });
  it("is left out for a model with no ride price, which search engines would refuse", () => {
    expect(productData(model, "en", { ...x, price: null })).toBeNull();
  });
});

// The city a session is in, for a date's own Event data (lib/xp/session.ts).
describe("eventCity", () => {
  it("is the one the place says, in English or Arabic, and none where it says no city", () => {
    expect(eventCity("حديقة الرياض")).toBe("Riyadh");
    expect(eventCity("Jeddah Corniche Circuit", null)).toBe("Jeddah");
    expect(eventCity("Riyadh Street, Jeddah")).toBe("Jeddah");
    expect(eventCity("الصالة الرياضية")).toBeNull(); // a sports hall, not Riyadh
    expect(eventCity(null, "KAUST Urban Beach")).toBe("Thuwal");
    expect(eventCity()).toBeNull();
  });
});

// The Help page's answers (lib/structured-data.ts faqData).
describe("faqData", () => {
  it("lists each question with its answer as plain text, and is nothing without one", () => {
    expect(faqData([{ q: "When are you open?", a: "Every day, <b>4 PM</b> to midnight." }, { q: " ", a: "x" }])).toEqual({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [{ "@type": "Question", name: "When are you open?", acceptedAnswer: { "@type": "Answer", text: "Every day, 4 PM to midnight." } }],
    });
    expect(faqData([])).toBeNull();
  });
});
