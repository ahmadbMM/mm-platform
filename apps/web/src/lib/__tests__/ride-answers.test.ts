import { describe, expect, it } from "vitest";
import { xpSchema } from "@/content/pages/xp";
import { xpAnswers } from "@/content/xp-answers";
import { XP_ANSWER_WORDS } from "@/content/xp-answers.words";
import { LOCALE_CODES } from "@/i18n/locales";
import { xpFacts } from "../xp/facts";
import { hotMonth, outdoorRide, weatherAnswers, withMore } from "../xp/weather-answers";

// The answers a ride's page carries since 2026-12-30: the Good to know lines (18-A), a circuit night's three for parents (21-C),
// and the two weather questions, which show nothing until staff answer them (16-A). And the AlUla trip's plan by day (22).

const qs = (kind: string, d = {}) => xpAnswers(kind, "en", d)?.faq.map((x) => x.q) ?? [];

describe("the Good to know lines on a ride's page", () => {
  it("the size on every ride that rents bikes; the queue number and coming early on a circuit night alone", () => {
    for (const k of ["jcc", "saturday", "wed", "petromin", "snd96"]) expect(qs(k), k).toContain("How is my bike's size chosen?");
    for (const k of ["fri", "swim", "t100r"]) expect(qs(k), k).not.toContain("How is my bike's size chosen?");
    for (const k of ["yoga", "blood", "event", "alula", "runher"]) expect(xpAnswers(k, "en", {}), k).toBeNull();
    for (const q of ["What do I show at the booth?", "Should I come early?"]) { expect(qs("jcc")).toContain(q); for (const k of ["saturday", "wed", "petromin"]) expect(qs(k), k).not.toContain(q); }
  });
});

describe("a circuit night's answers for parents", () => {
  it("say the age, the kids' bikes and the lessons, and nothing of who signs, where to sit or which sessions", () => {
    const faq = xpAnswers("jcc", "en", { cap: 3, learn: "Sign up for a lesson" })!.faq;
    expect(faq.find((x) => x.q === "From what age can children ride?")?.a).toBe("From 5 years old.");
    expect(faq.find((x) => x.q === "Are there bikes for children?")?.a).toContain("up to 144 cm");
    expect(faq.at(-1)).toMatchObject({ q: "Can my child learn to ride?", link: { href: "/experiences/learn", label: "Sign up for a lesson" } });
    expect(JSON.stringify(faq)).not.toMatch(/sign for|guardian|parents? can|seat/i);
    expect(faq).toHaveLength(9);
  });
  it("leave the lessons out while they take no sign-ups, and stay on the circuit night's page", () => {
    expect(qs("jcc")).not.toContain("Can my child learn to ride?");
    for (const k of ["saturday", "wed", "fri"]) expect(qs(k, { learn: "x" }).join(), k).not.toMatch(/child/i);
  });
});

describe("the weather's questions", () => {
  const said = { "xp.general.weather": { en: "We say so here.", ar: "نقولها هنا." }, "xp.general.heat": { en: "Bring water.", ar: "" } };
  it("are the outdoor rides'", () => {
    for (const k of ["jcc", "saturday", "wed", "fri", "petromin", "snd96"] as const) expect(outdoorRide(k), k).toBe(true);
    for (const k of ["swim", "yoga", "paint", "farm", "arena", "blood", "alula", "event"] as const) expect(outdoorRide(k), k).toBe(false);
  });
  it("show nothing in any language while staff have answered neither", () => {
    for (const l of LOCALE_CODES) for (const c of [null, {}, { "xp.general.weather": { en: " ", ar: "" } }]) expect(weatherAnswers(c, l, "2026-07-01"), l).toEqual([]);
    const g = xpSchema.sections[0].fields.filter((f) => f.id === "weather" || f.id === "heat");
    expect(g.map((f) => f.def)).toEqual([{ en: "", ar: "" }, { en: "", ar: "" }]);
  });
  it("say the weather all year and the heat from May to October", () => {
    expect(weatherAnswers(said, "en", "2026-12-31")).toEqual([{ q: "What if the weather is bad?", a: "We say so here." }]);
    expect(weatherAnswers(said, "en", "2026-07-01").map((x) => x.q)).toEqual(["What if the weather is bad?", "Is it too hot to ride?"]);
    expect(["2026-04-30", "2026-05-01", "2026-10-31", "2026-11-01"].map(hotMonth)).toEqual([false, true, true, false]);
    expect(weatherAnswers(said, "ar", "2026-01-01")[0]).toEqual({ q: XP_ANSWER_WORDS.ar.Qweather, a: "نقولها هنا." });
  });
  it("ask in the answer's own language: a language staff have not written gets the English pair", () => {
    const en = { q: "What if the weather is bad?", a: "We say so here." };
    expect(weatherAnswers(said, "ur", "2026-01-01")).toEqual([en]);
    expect(weatherAnswers(said, "ar", "2026-07-01")[1]).toEqual({ q: "Is it too hot to ride?", a: "Bring water." });
    expect(weatherAnswers({ "xp.general.weather": { ...said["xp.general.weather"], ur: "یہاں" } }, "ur", "2026-01-01")).toEqual([{ q: XP_ANSWER_WORDS.ur.Qweather, a: "یہاں" }]);
    expect(weatherAnswers({ "xp.general.weather": { en: "", ar: "نقولها هنا." } }, "en", "2026-01-01")).toEqual([]);
  });
  it("are added once, never beside the same question staff wrote themselves", () => {
    expect(withMore([{ q: "A", a: "1" }], [{ q: "a ", a: "2" }, { q: "B", a: "3" }]).map((x) => x.a)).toEqual(["1", "3"]);
  });
});

describe("the AlUla trip's plan by day", () => {
  it("is absent until staff write a day, and keeps each day's own number", () => {
    expect(xpFacts({}, "en").kinds.alula.days).toBeUndefined();
    expect(xpFacts({ "xp.alula.day1": { en: "Travel", ar: "السفر" }, "xp.alula.day3": { en: "Home", ar: "" } }, "en").kinds.alula.days).toEqual([{ n: 1, text: "Travel" }, { n: 3, text: "Home" }]);
    expect(xpFacts({ "xp.jcc.day1": { en: "x", ar: "x" } }, "en").kinds.jcc.days).toBeUndefined();
  });
});
