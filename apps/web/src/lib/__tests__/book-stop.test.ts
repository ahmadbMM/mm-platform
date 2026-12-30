import { describe, expect, it } from "vitest";
import { createElement, type ReactElement } from "react";
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import { bookStopDetail, bookStopFrom, bookStopLine, bookStopOf, bookStopOn } from "../book-stop";
import { bizOf } from "../biz";
import { MDT_STOPS, refusalOf } from "../booking";
import { BOOK_STOP_WORDS, bookStopRefused } from "../../components/experiences/BookStop.words";
import BookStopNote from "../../components/experiences/BookStopNote";
import { LOCALES } from "../../i18n/locales";

// The switch that stops new bookings (the owner, 2026-12-30): the booking app's staff set it, both sites say it.
const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;
const STOP = { until: "2099-01-10T20:30:00Z", en: "The circuit is closed tonight.", ar: "الحلبة مغلقة الليلة." };
const NOW = Date.parse("2099-01-10T09:00:00Z");

describe("new bookings stopped until an hour", () => {
  it("is read from the public settings, and is nothing without a readable end or past it", () => {
    const b = bizOf({ "biz.public": { book_stop: STOP } } as never).bookStop;
    expect(b).toEqual({ ...STOP, until: "2099-01-10T20:30:00.000Z" });
    expect(bookStopOn(b, NOW)).toBe(true);
    expect(bookStopOn(b, Date.parse(STOP.until))).toBe(false);
    expect(bizOf({}).bookStop).toBeNull();
    for (const v of [null, "x", [], {}, { until: "soon" }]) expect(bookStopOf(v)).toBeNull();
  });
  it("says the owner's line in the page's language, the other one where only one was written", () => {
    const b = bookStopOf(STOP)!;
    expect([bookStopLine(b, "ar"), bookStopLine(b, "en"), bookStopLine(b, "fr")]).toEqual([STOP.ar, STOP.en, STOP.en]);
    expect(bookStopLine({ ...b, en: "" }, "en")).toBe(STOP.ar);
  });
  it("words the database's refusal: the line, then until when, and stops a booking of several dates", () => {
    const err = { code: "P0001", message: "BOOKINGS_STOPPED", details: STOP.until, hint: JSON.stringify({ en: STOP.en, ar: STOP.ar }) };
    expect(refusalOf(err)).toBe("book_stopped");
    expect(MDT_STOPS).toContain("book_stopped");
    expect(bookStopRefused(bookStopDetail(err), "en")).toMatch(/^The circuit is closed tonight\. New bookings are paused until Sat,? 10 Jan, 11:30 PM\.$/);
    expect(bookStopRefused(bookStopDetail(err), "ar")).toContain(STOP.ar);
    // no words with it (a change to a booking answers the detail alone), and no detail at all
    expect(bookStopRefused(bookStopDetail({ details: STOP.until }), "en")).toMatch(/^New bookings are paused until/);
    expect(bookStopFrom("not json")).toBeNull();
    expect(bookStopRefused(undefined, "en")).toBe(BOOK_STOP_WORDS.en.shut);
  });
  it("has its words in every language, each with its place for the moment", () => {
    for (const { code: l } of LOCALES) { expect(BOOK_STOP_WORDS[l].until).toContain("{0}"); expect(BOOK_STOP_WORDS[l].shut).not.toContain("{"); }
  });
  it("stands in a box at the top of Experiences", () => {
    const html = renderToStaticMarkup(createElement(BookStopNote, { stop: bookStopOf(STOP)!, locale: "ar" }));
    expect(html).toContain('role="status"');
    expect(html).toContain(STOP.ar);
  });
});
