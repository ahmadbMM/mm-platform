import { describe, expect, it } from "vitest";
import { breadcrumbData, eventsData, faqData, productData } from "../structured-data";
import type { CatalogModel } from "../catalog";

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

// The rides on the Events page (lib/structured-data.ts eventsData): each at its own address, a price only where known.
describe("eventsData", () => {
  const e = { name: "Night Ride", date: "2026-12-30", times: ["21:00", "23:00"] as [string, string], gather: false, place: "Jeddah", full: false };
  it("gives each ride its own address and says a known price in riyals, none where it is not known", () => {
    const [a, b] = eventsData([{ ...e, url: "https://experiences.micromobility.sa/?ev=jcc&session=2026-12-30" }, { ...e, url: "https://experiences.micromobility.sa/?ev=event&session=2026-12-31-ev", price: 57.5 }]) as { url: string; offers: Record<string, unknown> }[];
    expect(a.url).toBe("https://experiences.micromobility.sa/?ev=jcc&session=2026-12-30");
    expect(a.offers).toEqual({ "@type": "Offer", url: a.url, availability: "https://schema.org/InStock" });
    expect(b.url).not.toBe(a.url);
    expect(b.offers).toMatchObject({ url: b.url, price: 57.5, priceCurrency: "SAR" });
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
