import { describe, expect, it } from "vitest";
import { resolvePage } from "../content";
import { helpAbout, helpAboutHref } from "../help-about";
import { HELP_TOPICS, helpAnchor, helpSchema } from "@/content/pages/help";
import { answerParts, plainAnswer } from "../help-answer";

// micromobility.sa/help's "Rides & bookings" tab (2026-11-16): the tab the page opens on since 2026-12-30, its answers the
// booking app's Account > Help shows too (rider-help.js RH_QA, whose English and Arabic these are word for word; it finds its
// own translations by this English). The tabs keep their ids, which are where staff's saved answers live (help.topics.<id>).
type QA = { q: string; a: string };
const topics = (l: "en" | "ar" | "fr", content: Record<string, unknown> | null = null) => resolvePage(helpSchema, content, l).topics as unknown as Record<string, QA[]>;

describe("the Help page's tabs", () => {
  it("opens on the ride answers, then the store's, every tab with its fields", () => {
    expect([...HELP_TOPICS]).toEqual(["rides", "faq", "delivery", "returns", "warranty"]);
    const ids: string[] = helpSchema.sections.find((s) => s.id === "topics")!.fields.map((f) => f.id);
    for (const t of HELP_TOPICS) expect(ids).toEqual(expect.arrayContaining([t, `${t}Tab`]));
    expect(ids).toHaveLength(HELP_TOPICS.length * 2);
  });
  it("ships FAQ empty, so it is not shown until staff write in it", () => {
    expect(topics("en").faq).toEqual([]);
    expect(topics("en", { "help.topics.faq": [{ q: { en: "Q", ar: "س" }, a: { en: "A", ar: "ج" } }] }).faq).toEqual([{ q: "Q", a: "A" }]);
  });
  it("holds the ride answers in one order, in English and Arabic, with room for more", () => {
    const en = topics("en"), ar = topics("ar");
    expect(resolvePage(helpSchema, null, "en").topics.ridesTab).toBe("Rides & bookings");
    expect(resolvePage(helpSchema, null, "ar").topics.ridesTab).toBe("الجولات والحجوزات");
    expect(en.rides.map((x) => x.q)).toEqual(["How do I book?", "How much does it cost, and what is included?", "How do I pay?", "Who is each session for?", "What is the minimum age?",
      "Where do we meet?", "What should I bring?", "Do I need my own helmet?", "Can I reserve a locker?", "Can I cancel my booking?", "What if I need help during a ride?", "I left something behind.",
      "What accessibility help is there?", "Where is the store, and when is it open?"]);
    expect(ar.rides.every((x) => /[\u0600-\u06ff]/.test(x.q) && /[\u0600-\u06ff]/.test(x.a))).toBe(true);
    // the same addresses in both languages
    const links = (x: QA) => answerParts(x.a).flatMap((p) => ("href" in p ? [p.href] : []));
    expect(ar.rides.map(links)).toEqual(en.rides.map(links));
    const field = helpSchema.sections.find((s) => s.id === "topics")!.fields.find((f) => f.id === "rides")! as { maxItems: number };
    expect(field.maxItems).toBeGreaterThan(en.rides.length + 3);
    expect(topics("fr").rides[0].q).toBe("Comment réserver ?");
  });
  it("answers for a bike service with the store's own contacts, never the switched-off Workshop page, and opens it by name", () => {
    const at = topics("en").warranty.find((x) => helpAnchor(x.q) === "service")!;
    expect(at.a).toBe("Message us on WhatsApp or call the store with your bike and what it needs.");
    expect(JSON.stringify([topics("en"), topics("ar")])).not.toMatch(/Workshop page|صفحة الورشة/);
    expect(helpAnchor("How do I book?")).toBeUndefined();
  });
  it("says of prices and of the phone's text size only what holds: paid experiences, and the iPhone", () => {
    const en = topics("en").rides, ar = topics("ar").rides;
    expect(en[1].a).toMatch(/^A paid experience shows its price before you book\./);
    expect(ar[1].a).toMatch(/^يظهر سعر كل تجربة مدفوعة قبل الحجز\./);
    expect(en[12].a).toContain("On an iPhone the booking app follows the phone's text size, and the app's Account has a text size of its own.");
    expect(ar[12].a).toContain("على iPhone يتبع تطبيق الحجز حجم النص في الهاتف، وفي الحساب داخل التطبيق خيار خاص لحجم النص.");
  });
  it("names no ride that only Community members are shown (lib/farm.ts MEMBERS_EYES): the Wednesday one", () => {
    expect(JSON.stringify([topics("en").rides, topics("ar").rides])).not.toMatch(/Wednesday|الأربعاء/);
  });
  it("promises no reply time around the message form", () => {
    const c = resolvePage(helpSchema, null, "en").contact;
    expect([c.formText, c.doneTitle, c.doneText]).toEqual(["The team replies on WhatsApp or by phone.", "Message sent", ""]);
    expect(resolvePage(helpSchema, { "help.contact.doneText": { en: "Thank you.", ar: "شكرًا." } }, "en").contact.doneText).toBe("Thank you.");
  });
});

describe("an address in an answer", () => {
  it("is a link: a map by its word, a WhatsApp chat by its number, anything else by its address", () => {
    expect(answerParts("Here: https://maps.app.goo.gl/abc\nApply: https://www.micromobility.sa/community/registration/.\nAsk https://wa.me/966512345678")).toEqual([
      { text: "Here: " }, { href: "https://maps.app.goo.gl/abc", kind: "map", text: "" },
      { text: "\nApply: " }, { href: "https://www.micromobility.sa/community/registration/", kind: "web", text: "micromobility.sa/community/registration" },
      { text: ".\nAsk " }, { href: "https://wa.me/966512345678", kind: "phone", text: "+966 51 234 5678" }]);
  });
  it("leaves plain words, a plain http address and a broken one as they are", () => {
    for (const a of ["No. Helmets are required.", "See http://example.com", "See https://", ""]) expect(answerParts(a).map((p) => p.text).join("")).toBe(a);
    expect(answerParts("https://www.google.com/maps?q=1")[0]).toMatchObject({ kind: "map" });
    expect(answerParts("https://google.com.example.org/maps")[0]).toMatchObject({ kind: "web" });
  });
  it("is left out where a line cannot hold a link", () => {
    expect(plainAnswer("The circuit: https://maps.app.goo.gl/abc\nYour ticket shows where.")).toBe("The circuit.\nYour ticket shows where.");
    expect(plainAnswer("No. One comes with every bike.")).toBe("No. One comes with every bike.");
  });
});

// Help on a ticket (2026-12-30): the ride and its date travel in the address after its #, to the message box alone.
describe("what a message is about, from a ticket", () => {
  it("reads back what the ticket wrote, in any language", () => {
    for (const about of ["Open Sports Day · Sunday 4 Jan 2027", "يوم الرياضة المفتوح · الأحد 4 يناير 2027", "A & B #2 100%"]) {
      const href = helpAboutHref("/ar/help", about);
      expect(href.startsWith("/ar/help#about=")).toBe(true);
      expect(helpAbout(href.slice(href.indexOf("#")))).toBe(about);
    }
  });
  it("is nothing for a tab's address or a broken one, and one short line for any other", () => {
    for (const hash of ["", "#rides", "#message", "#about=", "#about=%E0%A4%A"]) expect(helpAbout(hash), hash).toBe("");
    expect(helpAbout("#about=a%0A%0Ab%09c")).toBe("a b c");
    expect(helpAbout(`#about=${"x".repeat(900)}`)).toHaveLength(160);
  });
});
