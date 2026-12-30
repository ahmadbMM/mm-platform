import { describe, expect, it } from "vitest";
import { createElement, type ReactElement } from "react";
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import ComingUp from "@/components/home/ComingUp";
import MerchHome from "@/components/merch/MerchHome";
import T100Row from "@/components/t100/T100Row";
import { xpAppRows, xpAppUp } from "@/components/xp/XpAppHome";
import { homeSchema } from "@/content/pages/home";
import { NO_LOOK } from "../merch";
import { resolvePage } from "../content-core";
import { UP_SENT, xpComingUp, xpOver } from "../xp/coming-up";
import type { XpSession } from "../xp/session";

const render = renderUntyped as (el: ReactElement) => string;

// The top of the site's Home (the owner's picks 1, 3 and 7, 2026-12-30): the two slim rows, Coming up, the quiz's links.
const s = (id: string, date: string, more: Partial<XpSession> = {}): XpSession => ({
  id, kind: "jcc", slug: "open-sports-day", date, dateSlug: date, href: `/experiences/open-sports-day/${date}`, bookHref: `/experiences/open-sports-day/${date}/book`, name: "Open Sports Day",
  start: "21:00", end: "23:00", minutes: 120, priceFrom: 57.5, from: true, unit: "bike", free: false, status: "open", bookable: true, members: false, featured: false, ...more,
});
const LIST = [
  s("wl", "2099-01-01", { status: "waitlist" }), s("full", "2099-01-01", { status: "full", bookable: false }), s("mem", "2099-01-02", { kind: "saturday", members: true }),
  s("t100", "2099-01-02", { kind: "t100r" }), s("farm", "2099-01-02", { kind: "farm" }), s("early", "2099-01-02", { status: "membersFirst", bookable: false }), s("later", "2099-01-02", { status: "notOpen", bookable: false }),
  s("a", "2099-01-03"), s("few", "2099-01-04", { kind: "swim", status: "few", name: "Triathlon Pool Session", priceFrom: 35, from: false }), s("c", "2099-01-05", { kind: "yoga", free: true, priceFrom: undefined, name: "Yoga" }), s("d", "2099-01-06"), s("e", "2099-01-07"), s("f", "2099-01-08"),
];

describe("Coming up on Home", () => {
  it("is Experiences' own Coming up for a visitor who is not signed in", () => {
    const three = xpComingUp(LIST, 3).map((x) => x.id);
    expect(three).toEqual(["a", "few", "c"]);
    expect(three).toEqual(xpAppUp(LIST, xpAppRows(LIST, false, {}), false, []).map((x) => x.id));
    expect(xpComingUp(LIST)).toHaveLength(UP_SENT);
  });
  it("knows when a date is over, past midnight too, and a date without a time at the end of its day", () => {
    expect(xpOver(s("x", "2026-12-31"))).toBe(Date.parse("2026-12-31T23:00:00+03:00"));
    expect(xpOver(s("x", "2026-12-31", { start: "22:00", end: "01:00" }))).toBe(Date.parse("2027-01-01T01:00:00+03:00"));
    expect(xpOver(s("x", "2026-12-31", { end: null }))).toBe(Date.parse("2026-12-31T21:00:00+03:00"));
    expect(xpOver(s("x", "2026-12-31", { start: null, end: null }))).toBe(Date.parse("2027-01-01T00:00:00+03:00"));
  });
  it("says each date's day, name, hours and price with Book, and never a status or a place left", () => {
    const html = render(createElement(ComingUp, { locale: "en", sessions: xpComingUp(LIST), today: "2026-12-30" }));
    expect(html.match(/class="hm-up-d"/g)).toHaveLength(3);
    expect(html).toContain("from SAR 57.50");
    expect(html).toContain("<bdi>SAR 35</bdi>");
    expect(html).toContain("<bdi>Free</bdi>");
    expect(html).toContain('href="/experiences/open-sports-day/2099-01-03/book"');
    expect(html).not.toMatch(/spots|Few|Waitlist/);
    expect(render(createElement(ComingUp, { locale: "en", sessions: [], today: "2026-12-30" }))).toBe("");
  });
});

describe("the slim rows", () => {
  const data = { at: Date.parse("2027-04-23T00:00:00+03:00"), now: Date.parse("2026-12-30T12:00:00+03:00"), open: true };
  it("T100: the logo, the days left, and the page the card opened", () => {
    const row = (o: object) => render(createElement(T100Row, { locale: "en", data, href: "/experiences/saudi-arabia-t100", ...o }));
    expect(row({})).toContain('href="/experiences/saudi-arabia-t100"');
    expect(row({})).toContain("113 days left");
    expect(row({ mine: true })).toContain('href="/bookings"');
    expect(row({ data: { ...data, open: false } })).toContain('target="_blank"');
  });
  it("the collection: its name, staff's own where they wrote one, and /merch", () => {
    const html = render(createElement(MerchHome, { locale: "en", who: null, look: { ...NO_LOOK, show: { ...NO_LOOK.show, popup: false } } }));
    expect(html).toContain("MMC x KAUST");
    expect(html).toContain('href="/merch"');
    expect(html).not.toContain("<img");
  });
});

describe("the bike quiz", () => {
  it("has a link per bike, empty until staff fill it, beside the Store's and the second button's words", () => {
    const q = resolvePage(homeSchema, { "home.quiz.cityHref": { href: "https://shop.example/tourist" } }, "en").quiz as Record<string, unknown>;
    expect([q.roadHref, q.cityHref, q.trailHref, q.ctaHref, q.ride]).toEqual(["", "https://shop.example/tourist", "", "/store", "Ride one first"]);
  });
});
