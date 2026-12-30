import { describe, expect, it } from "vitest";
import { resolvePage } from "../content";
import { HELP_TOPICS, helpAnswers, helpSchema } from "@/content/pages/help";

// micromobility.sa/help's "Rides & bookings" tab (2026-11-16): the second tab, its answers the booking app's Account > Help
// shows too (rider-help.js RH_QA, whose English and Arabic these are word for word; it finds its own translations by this
// English). The other tabs keep their ids, which are where staff's saved answers live (site_content help.topics.<id>).
describe("the Help page's Rides & bookings tab", () => {
  it("is the second tab, the others keeping their ids", () => {
    expect([...HELP_TOPICS]).toEqual(["faq", "rides", "delivery", "returns", "warranty"]);
    const ids = helpSchema.sections.find((s) => s.id === "topics")!.fields.map((f) => f.id);
    expect(ids).toEqual(["faqTab", "faq", "ridesTab", "rides", "deliveryTab", "delivery", "returnsTab", "returns", "warrantyTab", "warranty"]);
  });
  it("asks how to book a ride once, in this tab, and not in the first one too", () => {
    const t = resolvePage(helpSchema, null, "en").topics;
    expect((t.faq as { q: string }[]).map((x) => x.q)).toEqual(["Where are you and what are your hours?", "How do I book a bike service?"]);
  });
  it("sends a bike service to WhatsApp and the phone while the Workshop page is off, unless staff wrote an answer of their own", () => {
    const faq = (l: "en" | "fr", content: Record<string, unknown> | null = null) => (resolvePage(helpSchema, content, l).topics.faq as { q: string; a: string }[]).map((x) => ({ q: x.q, a: x.a }));
    const en = faq("en"), fr = faq("fr");
    expect(en[1].a).toMatch(/^Request it on the Workshop page:/);
    expect(helpAnswers(en, en, null)).toEqual(en); // the page is on
    expect(helpAnswers(en, en, "Message us")).toEqual([en[0], { ...en[1], a: "Message us" }]);
    expect(helpAnswers(fr, en, "Écrivez-nous")).toEqual([fr[0], { ...fr[1], a: "Écrivez-nous" }]); // known by its English on every page
    const own = [{ q: "How do I book a bike service?", a: "Come by any day." }];
    expect(helpAnswers(own, own, "Message us")).toEqual(own);
  });
  it("holds the booking app's six answers, in English and Arabic as written there", () => {
    const en = resolvePage(helpSchema, null, "en").topics, ar = resolvePage(helpSchema, null, "ar").topics;
    expect(en.ridesTab).toBe("Rides & bookings");
    expect(ar.ridesTab).toBe("الجولات والحجوزات");
    expect((en.rides as { q: string }[]).map((x) => x.q)).toEqual(["How do I book?", "Can I cancel my booking?", "Where do we meet?", "Do I need my own helmet?", "What if I need help during a ride?", "I left something behind."]);
    expect((ar.rides as { q: string }[])[5].q).toBe("ماذا عن الأغراض المنسية بعد الجولة؟");
    expect((resolvePage(helpSchema, null, "fr").topics.rides as { q: string }[])[0].q).toBe("Comment réserver ?");
  });
});
