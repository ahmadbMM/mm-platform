import { describe, expect, it } from "vitest";
import { NEXT_STEP } from "@/components/forms/NextStep.words";
import { LEARN_PLUS } from "@/components/learn/LearnPlus.words";
import { LOCALE_CODES } from "@/i18n/locales";
import { bookableOf, formNext, nextOpenIn, type NextSteps } from "../next-step";
import type { RideData, RideSession } from "../rides";

// What a page that cannot take somebody offers instead: only what anybody can book, with every word in the page's language.
const now = new Date("2026-12-25T10:00:00Z");
const s = (o: object): RideSession => ({ id: "s1", kind: "jcc", date: "2026-12-27", times: ["20:00", "22:00"], title: null, full: false, fbk: false, left: 8, approval: false, members: false, free: false, gather: false, ...o }) as unknown as RideSession;
const data = (...sessions: RideSession[]): RideData => ({ sessions, prices: [{ type: "Hybrid", price: 57.5 }, { type: "Road", price: 75 }] }) as unknown as RideData;

describe("nextOpenIn", () => {
  it("finds the soonest night anybody can book, and nothing that needs a membership, a code or an approval", () => {
    expect(nextOpenIn(data(s({ fbk: true }), s({ id: "s2", date: "2026-12-29" })), null, now, true)?.id).toBe("s2");
    for (const o of [{ full: true }, { left: 0 }, { gender: "female" }, { members: true }, { approval: true }, { kind: "saturday" }, { kind: "wed" }]) {
      expect(nextOpenIn(data(s(o)), null, now, true), JSON.stringify(o)).toBeNull();
      expect(nextOpenIn(data(s(o)), null, now, false), JSON.stringify(o)).toBeNull();
    }
    expect(nextOpenIn(data(s({ kind: "yoga" })), null, now, false)).toBeNull(); // no bike
    expect(nextOpenIn(null, null, now, true)).toBeNull();
  });
  it("says its name, when, the price and the booking page", () => {
    const night = s({});
    const b = bookableOf(night, data(night), { "experiences.v2.on": true }, "en", now);
    expect(b.href).toBe("/experiences/open-sports-day/2026-12-27/book");
    expect(b.when).toMatch(/27 Dec/);
    expect(b.price).toMatch(/57\.50/);
    expect(bookableOf(night, data(night), { "experiences.v2.on": true }, "ar", now).price).toMatch(/57\.50/);
  });
});

const night = { name: "Open Sports Day", when: "Sun 27 Dec · 8 PM", price: "from SAR 57.50 per bike", href: "/n", day: "2026-12-27" };
const all: NextSteps = { night, ride: { ...night, name: "Another ride", href: "/r" }, dates: "/experiences", learn: "/experiences/learn" };
const none: NextSteps = { night: null, ride: null, dates: "/experiences", learn: null };
const own = { satCode: "", applyAgain: "" };
describe("formNext", () => {
  it("gives a full or closed form one button, and none when nothing can be booked", () => {
    expect(formNext("lockers", all, own, "en").full).toMatchObject({ go: "Book a circuit night", href: "/n", day: "2026-12-27" });
    expect(formNext("farmhouse", all, own, "ar").full).toEqual({ line: "", go: NEXT_STEP.ar.others, href: "/experiences" });
    for (const f of ["lockers", "farmhouse", "saturday"] as const) expect(formNext(f, none, own, "en").full).toBeNull();
  });
  it("says who gets a code, and when to apply again, only in the owner's words", () => {
    expect(formNext("saturday", none, own, "en").noCode).toMatchObject({ who: "", ride: null, join: { href: "/community/registration" } });
    expect(formNext("saturday", all, { ...own, satCode: "Members" }, "en").noCode).toMatchObject({ who: "Members", ride: { href: "/r" } });
    expect(formNext("community", all, own, "en").declined).toMatchObject({ again: "", steps: [{ href: "/n" }, { href: "/experiences/learn" }] });
    expect(formNext("community", none, own, "en").declined).toEqual({ again: "", title: "", steps: [] });
  });
  it("speaks every language of the site", () => {
    for (const table of [NEXT_STEP, LEARN_PLUS]) for (const l of LOCALE_CODES) {
      expect(Object.keys(table[l])).toEqual(Object.keys(table.en));
      for (const [k, v] of Object.entries(table[l])) expect(v.trim(), `${l} ${k}`).not.toBe("");
    }
  });
});
