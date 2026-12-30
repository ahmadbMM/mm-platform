import { describe, expect, it } from "vitest";
import { PAGES } from "@/content";
import { XP_FACT_KINDS, xpSchema } from "@/content/pages/xp";
import { LOCALE_CODES } from "@/i18n/locales";
import { rentsBikes } from "../event-info";
import type { RideKind } from "../rides";
import { BOOTH_PIN } from "../tickets";
import { xpFacts, xpPin } from "../xp/facts";
import { XP_KINDS } from "../xp/kinds";

// What staff say of each kind of session (content/pages/xp.ts, read by lib/xp/facts.ts): the fields the Website editor
// offers, the facts each kind starts with - only what the site already states - and how an empty one reads.

const KINDS = XP_KINDS.map((k) => k.kind);

describe("the facts' schema", () => {
  it("is offered to the staff editor (/api/site-schema), after the Experiences page's own", () => {
    const pages = PAGES.map((p) => p.page);
    expect(pages).toContain("xp");
    expect(pages.indexOf("xp")).toBe(pages.indexOf("experiences") + 1);
    expect(PAGES.find((p) => p.page === "xp")).toBe(xpSchema);
  });
  it("has the general fields, then one section a kind with the same fields each", () => {
    expect(xpSchema.sections[0].id).toBe("general");
    expect(xpSchema.sections[0].fields.map((f) => f.id)).toEqual(["googleRating", "googleCount", "googleUrl", "sinceLine", "quotesOn", "ridersOn", "privateOn", "privateText", "payRow", "cancelRow", "weatherDays", "ratingMin", "weather", "heat"]);
    const kinds = xpSchema.sections.slice(1);
    expect(kinds.map((s) => s.id)).toEqual(XP_FACT_KINDS.map((k) => k[0]));
    for (const s of kinds) expect(s.fields.map((f) => f.id), s.id).toEqual(["pitch", "about", "minutes", "placeName", "city", "street", "pin", "route", "host", "included", "bring", "steps", "faq", "photos", ...(s.id === "alula" ? ["day1", "day2", "day3"] : [])]); // the trip's plan, a day each
    expect(new Set(xpSchema.sections.map((s) => s.id)).size).toBe(xpSchema.sections.length);
  });
  it("describes every kind but the three whose words are the server's alone, and names none of them", () => {
    const described = XP_FACT_KINDS.map((k) => k[0] as RideKind).sort();
    expect(described).toEqual(KINDS.filter((k) => k !== "blood" && k !== "farm" && k !== "fri" && k !== "t100r" && k !== "tyouth").sort());
    const schema = JSON.stringify(xpSchema);
    for (const word of ["Blood", "blood", "Farm", "farm", "Nawar", "المزرعة", "التبرع", "Friday", "الجمعة", "Saudi Arabia T100", "MICROMOBILITY15", "T100 السعودية", "Triathlon Youth", "للناشئين"]) expect(schema, word).not.toContain(word);
  });
});

describe("the facts a kind starts with", () => {
  const en = xpFacts(null, "en"), ar = xpFacts(null, "ar");
  it("are only what the site already states", () => {
    // the circuit evening: two hours (9 PM to 11 PM), at the circuit, the booth's pin, 6.17 km a lap, a helmet with every bike
    expect(en.kinds.jcc).toMatchObject({ minutes: 120, placeName: "Jeddah Corniche Circuit", pin: BOOTH_PIN, route: "6.17 km a lap", included: ["Helmet"], bring: [], steps: [], faq: [], photos: [], host: "", pitch: "" });
    expect(ar.kinds.jcc).toMatchObject({ minutes: 120, placeName: "حلبة كورنيش جدة", pin: BOOTH_PIN, route: "6.17 كم للفة", included: ["خوذة"] });
    // yoga: ninety minutes with Jassim Alsaady, bring a mat
    expect(en.kinds.yoga).toMatchObject({ minutes: 90, host: "Jassim Alsaady", bring: ["Your yoga mat, and wear comfortable clothing"], included: [] });
    expect(ar.kinds.yoga.host).toBe("جاسم الساعدي");
    expect(en.kinds.ktri.placeName).toBe("KAUST Urban Beach");
    expect(ar.kinds.ktri.placeName).toBe("الشاطئ الحضري في كاوست");
    // in Jeddah, but for the race at KAUST; no street is stated anywhere
    for (const [id] of XP_FACT_KINDS) expect([en.kinds[id].city, ar.kinds[id].city, en.kinds[id].street], id).toEqual(id === "ktri" ? ["Thuwal", "ثول", ""] : ["Jeddah", "جدة", ""]);
  });
  it("a helmet is included wherever bikes are rented, and nowhere else is anything promised", () => {
    for (const k of KINDS) {
      expect(en.kinds[k].included, k).toEqual(rentsBikes(k) ? ["Helmet"] : []);
      if (k !== "jcc" && k !== "yoga") expect(en.kinds[k].minutes, k).toBe(0);
      expect([en.kinds[k].steps, en.kinds[k].faq, en.kinds[k].photos], k).toEqual([[], [], []]);
    }
    expect(JSON.stringify(en)).not.toMatch(/rent a helmet|helmet rental/i);
  });
  it("a kind's About, until staff write one, is the text its dates' Details already say", () => {
    expect(en.kinds.jcc.about).toBe("An evening on the circuit. Collect your bike from {collect}; the session runs {start} to {end}. Pay at the booth.");
    expect(en.kinds.yoga.about).toMatch(/^Ninety minutes of Hatha Yoga/);
    expect(en.kinds.snd96.about).toMatch(/^A ride for the Kingdom/);
    expect(en.kinds.blood.about).toBe("");
    expect(xpFacts({ "xp.jcc.about": { en: "Our own words.", ar: "كلماتنا." } }, "en").kinds.jcc.about).toBe("Our own words.");
  });
  it("the Farm House Night's About is a Community member's alone", () => {
    expect(en.kinds.farm.about).toBe("");
    expect(xpFacts(null, "en", { member: false }).kinds.farm.about).toBe("");
    expect(xpFacts(null, "en", { member: true }).kinds.farm.about).toMatch(/farm/);
    expect(JSON.stringify(xpFacts(null, "en"))).not.toMatch(/Farm House|Nawar|Blood Donation/);
  });
  it("the general lines: the booth and the free cancellation as the owner picked them, no rating until staff fill one", () => {
    expect(en.general).toEqual({ googleRating: 0, googleCount: 0, googleUrl: "", sinceLine: "Riding in Jeddah since 2016", quotesOn: false, ridersOn: false, privateOn: true,
      privateText: "A group or a company? Ask for your own session", payRow: "At the booth, on arrival", cancelRow: "Free, any time before the start", weatherDays: 5, ratingMin: 20 });
    expect(ar.general.payRow).toBe("عند الكشك، لدى الوصول");
  });
  it("read in every language, each kind with every field", () => {
    for (const locale of LOCALE_CODES) {
      const f = xpFacts(null, locale);
      expect(Object.keys(f.kinds).sort(), locale).toEqual([...KINDS].sort());
      for (const k of KINDS) expect(Object.keys(f.kinds[k]).sort(), `${locale} ${k}`).toEqual(Object.keys(en.kinds.jcc).sort());
      expect(f.kinds.jcc.minutes).toBe(120);
      expect(f.general.payRow.trim(), locale).not.toBe("");
    }
  });
});

// Victory Lap 2nd Edition holds one time ("16:00"; the booking app's infoDtVl1, 2026-12-27): its date's About says when it starts
describe("Victory Lap's About for a date with one time", () => {
  it("is the dates' own one-time text, beside the doors-and-first-heat one", () => {
    const vl = xpFacts(null, "en").kinds.vlap;
    expect(vl.about).toMatch(/^Doors open at \{gather\} and the first heat starts at \{start\}\./);
    expect(vl.aboutOne).toBe("The event starts at {start}. Arrive at least 30 minutes before your heat to collect your race bib.");
    expect(xpFacts(null, "ar").kinds.vlap.aboutOne).toBe("تبدأ الفعالية الساعة {start}. الحضور قبل موعد دفعتك بثلاثين دقيقة على الأقل لاستلام رقم السباق.");
    expect(xpFacts(null, "fr").kinds.vlap.aboutOne).toBe("L’événement commence à {start}. Arrivez au moins 30 minutes avant votre vague pour récupérer votre dossard.");
    for (const l of LOCALE_CODES) expect(xpFacts(null, l).kinds.vlap.aboutOne, l).toMatch(/\{start\}/);
  });
  it("is staff's own when they write one, and left out when this page's About was written", () => {
    expect(xpFacts({ "experiences.dates.aboutVl1": { en: "Starts {start}.", ar: "يبدأ {start}." } }, "en").kinds.vlap.aboutOne).toBe("Starts {start}.");
    expect(xpFacts({ "xp.vlap.about": { en: "Our own words.", ar: "كلماتنا." } }, "en").kinds.vlap.aboutOne).toBe("");
    expect(xpFacts(null, "en").kinds.runher.aboutOne).toBe("");
  });
});

describe("what staff write", () => {
  it("replaces a default, and a value cleared shows nothing", () => {
    const f = xpFacts({
      "xp.jcc.minutes": 150, "xp.jcc.placeName": { en: "", ar: "" }, "xp.jcc.included": [{ text: { en: "Helmet", ar: "خوذة" } }, { text: { en: "Water", ar: "ماء" } }, { text: { en: " ", ar: "" } }],
      "xp.swim.host": { en: "Coach A", ar: "المدرب أ" }, "xp.swim.pin": { en: " 21.5 , 39.1 ", ar: "" },
      "xp.swim.faq": [{ q: { en: "Is there a locker?", ar: "هل توجد خزانة؟" }, a: { en: "Yes.", ar: "نعم." } }, { q: { en: "No answer", ar: "بلا جواب" }, a: { en: "", ar: "" } }],
      "xp.swim.photos": [{ image: { url: "/site/pool-1.jpg" }, alt: { en: "The pool", ar: "المسبح" } }, { image: { url: "javascript:alert(1)" } }, {}],
      "xp.swim.steps": [{ text: { en: "Warm up", ar: "إحماء" } }, { text: { en: "Swim", ar: "سباحة" } }],
      "xp.general.googleRating": 4.8, "xp.general.googleCount": 312, "xp.general.googleUrl": { href: "https://g.page/r/x" }, "xp.general.privateOn": false, "xp.general.weatherDays": 0,
    }, "en");
    expect(f.kinds.jcc).toMatchObject({ minutes: 150, placeName: "", included: ["Helmet", "Water"] });
    expect(f.kinds.swim).toMatchObject({ host: "Coach A", pin: "21.5,39.1", steps: ["Warm up", "Swim"], faq: [{ q: "Is there a locker?", a: "Yes." }], photos: [{ src: "/site/pool-1.jpg", alt: "The pool" }] });
    expect(f.general).toMatchObject({ googleRating: 4.8, googleCount: 312, googleUrl: "https://g.page/r/x", privateOn: false, weatherDays: 0 });
  });
  it("is never trusted with a number out of range or a pin that is not one", () => {
    const f = xpFacts({ "xp.jcc.minutes": -5, "xp.yoga.minutes": 99999, "xp.swim.minutes": "90", "xp.general.googleRating": 11, "xp.general.ratingMin": 1, "xp.jcc.pin": { en: "the booth", ar: "" } }, "en");
    expect([f.kinds.jcc.minutes, f.kinds.yoga.minutes, f.kinds.swim.minutes]).toEqual([120, 90, 0]);
    expect([f.general.googleRating, f.general.ratingMin]).toEqual([0, 20]);
    expect(f.kinds.jcc.pin).toBe("");
    for (const ok of ["21.624565,39.106812", "-33.9,18.4", "0,0", " 21.5 , 39.1 "]) expect(xpPin(ok), ok).toBe(ok.replace(/\s+/g, ""));
    for (const bad of ["", "21.6", "91,39", "21,181", "21.6;39.1", "21.6,39.1,5", "a,b", null, 21.6, "https://maps.app.goo.gl/x"]) expect(xpPin(bad), String(bad)).toBe("");
  });
});
