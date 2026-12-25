import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import XpCalendar from "@/components/xp/XpCalendar";
import XpHero from "@/components/xp/XpHero";
import XpList from "@/components/xp/XpList";
import { XP_LIST_WORDS, xpListWords, xpPrivateMessage } from "@/components/xp/XpList.words";
import { xpWords } from "@/components/xp/xp.words";
import { LOCALE_CODES } from "@/i18n/locales";
import { toSession, type RideKind, type RidePrice, type RideSession } from "../rides";
import type { TicketRow } from "../tickets";
import { xpBookHref, xpChips, xpHere, xpHeroOf, xpListHref, xpListQuery, xpMonth, xpNextBooking, xpNextWith, xpOfChip, xpPaneOf, xpPaneRef, xpRowHref, xpSplit, xpWhatsApp, type XpListQuery } from "../xp-list";
import { buildXpSessions, type XpBuildInput, type XpSession } from "../xp/session";

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;

// The list of sessions on /experiences (lib/xp-list.ts and the pieces that draw it, components/xp/XpList*.tsx, XpHero,
// XpCalendar; the owner's picks of 2026-12-01): what the address asks for, the chips, the session that leads the page,
// Featured first, where a row goes, a full date's next one, the visitor's next booking, the month.

const NOW = "2026-12-01T12:00", NOW_MS = Date.parse("2026-12-01T09:00:00Z"), TODAY = "2026-12-01"; // a Tuesday, noon in Riyadh
const PRICES: RidePrice[] = [{ type: "Road", price: 75 }, { type: "Hybrid", price: 57.5 }, { type: "Any", price: 57.5 }];
const NAMES = Object.fromEntries((["jcc", "saturday", "swim", "workshop", "petromin", "snd96", "event", "runher", "vlap", "defe5k", "arena", "blood", "yoga", "farm", "ktri", "paint", "wed"] as RideKind[])
  .map((k) => [k, `name:${k}`])) as Record<RideKind, string>;

type RowIn = { id: string; date: string; kind?: string | null; time?: string; status?: string; slots?: Record<string, unknown> } & Record<string, unknown>;
/** A sessions row as the database gives one, then as the site reads it (lib/rides.ts toSession). */
function sess({ id, date, kind = null, time = "21:00 - 23:00", status = "open", slots = {}, ...more }: RowIn): RideSession {
  const community = kind !== null && kind !== "snd96";
  const s = toSession({
    id, session_date: date, status, title: null, ride_kind: kind, event_kind: community ? "community" : "regular", bike_slots: JSON.stringify({ _time: time, ...slots }),
    open_to_all: true, paid_ride: !community, capacity: 40, needs_approval: false, location: null, meet_url: null, cancelled_at: null, draft: false, opens_at: null, ...more,
  }, false, true);
  if (!s) throw new Error(`no session for ${id}`);
  return s;
}
const held = (id: string, status: TicketRow["status"]): [string, TicketRow[]] => [id, [{ status, approval: null, partner: null, sessionId: id } as TicketRow]];
const build = (rows: RideSession[], viewer: Partial<XpBuildInput["viewer"]> = {}): XpSession[] => buildXpSessions({
  sessions: rows, prices: PRICES, facts: {}, locale: "en", now: NOW, nowMs: NOW_MS, viewer: { member: false, petromin: false, vlap: false, held: new Map(), ...viewer }, window: null, satLink: false,
  names: NAMES, enNames: NAMES, venue: { meetingPoint: "Meeting point", venueCircuit: "Jeddah Corniche Circuit", venueJyc: "Jeddah Yacht Club" }, circuitMap: "https://maps.example/jcc",
});

// A week as a visitor meets it: a members' Saturday ride, a circuit night, a pool session, yoga (featured as made), a
// ticketed event closed as fully booked and the next one with places, and a circuit night next month.
const WEEK = [
  sess({ id: "sat", date: "2026-12-03", kind: "saturday", time: "06:00 - 06:30", open_to_all: false, needs_approval: true }),
  sess({ id: "jcc", date: "2026-12-04" }),
  sess({ id: "swim", date: "2026-12-05", kind: "swim", time: "19:00 - 20:00" }),
  sess({ id: "yoga", date: "2026-12-06", kind: "yoga", time: "17:00 - 18:00" }),
  sess({ id: "ev1", date: "2026-12-09", kind: "event", time: "19:00 - 21:00", status: "closed", slots: { _fbk: 1 }, paid_ride: true, price: 130 }),
  sess({ id: "ev2", date: "2026-12-10", kind: "event", time: "19:00 - 21:00", paid_ride: true, price: 130 }),
  sess({ id: "jan", date: "2027-01-05" }),
];
const all = build(WEEK);
const by = (xs: XpSession[], id: string) => xs.find((s) => s.id === id)!;
const ids = (xs: readonly XpSession[]) => xs.map((s) => s.id);
const Q: XpListQuery = { home: "/experiences", view: "list", kind: null, month: null, day: null, s: null };
const text = (html: string) => html.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const rowsProps = (o: Partial<Parameters<typeof XpList>[0]> = {}) => ({
  sessions: all, all, locale: "en", today: TODAY, words: xpWords("en"), own: xpListWords("en"), q: Q, current: null, picked: false,
  titles: { featured: "Featured", upcoming: "Upcoming" }, empty: "No dates.", ...o,
});

describe("the kind chips (XL09-A)", () => {
  it("are one per kind with a date listed, in the registry's order, never a kind with none", () => {
    expect(xpChips(all).map((k) => k.slug)).toEqual(["open-sports-day", "saturday-ride", "pool", "yoga", "events"]);
    expect(xpChips([])).toEqual([]);
    expect(xpChips(build([WEEK[3]])).map((k) => k.kind)).toEqual(["yoga"]);
  });
  it("narrow the list to their kind, and All shows every date", () => {
    expect(ids(xpOfChip(all, "events"))).toEqual(["ev1", "ev2"]);
    expect(ids(xpOfChip(all, "open-sports-day"))).toEqual(["jcc", "jan"]);
    expect(ids(xpOfChip(all, null))).toEqual(ids(all));
  });
  it("have a short name in every language for every kind but the two whose names are the server's alone", () => {
    for (const locale of LOCALE_CODES) {
      const w = xpListWords(locale).short;
      for (const k of Object.keys(NAMES) as RideKind[]) {
        if (k === "farm" || k === "blood") expect(w[k], `${locale} ${k}`).toBeUndefined();
        else expect((w[k] ?? "").trim(), `${locale} ${k}`).not.toBe("");
      }
    }
    const en = xpListWords("en").short;
    expect([en.jcc, en.saturday, en.wed, en.swim, en.yoga, en.paint, en.ktri]).toEqual(["Sports Day", "Saturday", "Wednesday", "Pool", "Yoga", "Tee painting", "Triathlon"]);
    // short: none longer than its kind's own name
    for (const v of Object.values(en)) expect(v!.length).toBeLessThanOrEqual(14);
  });
});

describe("what the address asks of the list", () => {
  it("is nothing by default: the list, every kind, no session picked", () => {
    expect(xpListQuery({}, all)).toEqual(Q);
    expect(xpListQuery({ lang: "ar", utm_source: "x" }, all)).toEqual(Q);
  });
  it("reads the kind chip, and a kind with no date listed (or a word that is no kind) as All", () => {
    expect(xpListQuery({ kind: "pool" }, all).kind).toBe("pool");
    expect(xpListQuery({ kind: "t100" }, all).kind).toBeNull();
    expect(xpListQuery({ kind: "swim" }, all).kind).toBeNull();
    expect(xpListQuery({ kind: ["pool", "yoga"] }, all).kind).toBeNull();
  });
  it("reads the calendar view, its month and its day; /events is always the calendar", () => {
    expect(xpListQuery({ view: "calendar" }, all).view).toBe("calendar");
    expect(xpListQuery({ view: "month" }, all).view).toBe("list");
    expect(xpListQuery({}, all, "/events")).toMatchObject({ home: "/events", view: "calendar" });
    expect(xpListQuery({ view: "calendar", month: "2027-01" }, all)).toMatchObject({ month: "2027-01", day: null });
    expect(xpListQuery({ view: "calendar", day: "2026-12-05", month: "2027-01" }, all)).toMatchObject({ day: "2026-12-05", month: null });
    for (const bad of ["2026-13-01", "2026-02-30", "05-12-2026", "today"]) expect(xpListQuery({ view: "calendar", day: bad }, all).day, bad).toBeNull();
    expect(xpListQuery({ view: "calendar", month: "2026-13" }, all).month).toBeNull();
    // a day or a month means nothing to the plain list
    expect(xpListQuery({ day: "2026-12-05", month: "2027-01" }, all)).toMatchObject({ day: null, month: null });
  });
  it("reads the session beside the list as <kind>/<date>, only one the visitor is listed", () => {
    expect(xpListQuery({ s: "yoga/2026-12-06" }, all).s).toBe("yoga/2026-12-06");
    for (const bad of ["yoga/2026-12-07", "yoga", "nothing/2026-12-06", "yoga/2026-12-06/book", "../x", "farm-night/2026-12-06"]) expect(xpListQuery({ s: bad }, all).s, bad).toBeNull();
    expect(xpPaneOf(all, "events/2026-12-10")?.id).toBe("ev2");
    expect(xpPaneOf(all, null)).toBeNull();
    expect(xpPaneRef(by(all, "jcc"))).toBe("open-sports-day/2026-12-04");
  });
  it("names a second session of a kind on one day by its own date word", () => {
    const two = build([sess({ id: "a", date: "2026-12-05", kind: "yoga", time: "08:00 - 09:00" }), sess({ id: "b", date: "2026-12-05", kind: "yoga", time: "18:00 - 19:00" })]);
    expect(xpPaneRef(by(two, "b"))).toBe("yoga/2026-12-05-2");
    expect(xpPaneOf(two, "yoga/2026-12-05-2")?.id).toBe("b");
    expect(xpPaneOf(two, "yoga/2026-12-05")?.id).toBe("a");
  });
});

describe("the list's own addresses", () => {
  it("are /experiences with each choice in the query, in one order", () => {
    expect(xpListHref(Q)).toBe("/experiences");
    expect(xpListHref({ ...Q, kind: "pool" })).toBe("/experiences?kind=pool");
    expect(xpListHref({ ...Q, s: "yoga/2026-12-06" })).toBe("/experiences?s=yoga/2026-12-06");
    expect(xpListHref({ ...Q, kind: "yoga", s: "yoga/2026-12-06" })).toBe("/experiences?kind=yoga&s=yoga/2026-12-06");
    expect(xpListHref({ ...Q, view: "calendar" })).toBe("/experiences?view=calendar");
    expect(xpListHref({ ...Q, view: "calendar", kind: "pool", day: "2026-12-05", s: "pool/2026-12-05" })).toBe("/experiences?view=calendar&kind=pool&day=2026-12-05&s=pool/2026-12-05");
    expect(xpListHref({ ...Q, view: "calendar", month: "2027-01" })).toBe("/experiences?view=calendar&month=2027-01");
  });
  it("keep a calendar opened at /events there, and send its List to /experiences", () => {
    const e: XpListQuery = { ...Q, home: "/events", view: "calendar" };
    expect(xpListHref(e)).toBe("/events");
    expect(xpListHref({ ...e, kind: "yoga", day: "2026-12-06" })).toBe("/events?kind=yoga&day=2026-12-06");
    expect(xpListHref({ ...e, s: "yoga/2026-12-06" })).toBe("/events?s=yoga/2026-12-06");
    expect(xpListHref({ ...e, view: "list", month: null, day: null })).toBe("/experiences");
  });
  it("never carry a day or a month into the plain list, and round-trip through the reader", () => {
    expect(xpListHref({ ...Q, day: "2026-12-05", month: "2026-12" })).toBe("/experiences");
    const q = xpListQuery({ view: "calendar", kind: "events", day: "2026-12-10", s: "events/2026-12-10" }, all);
    const back = Object.fromEntries(new URL(xpListHref(q), "https://x.test").searchParams);
    expect(xpListQuery(back, all)).toEqual(q);
  });
});

describe("the session that leads the page (XL01-D)", () => {
  it("is the soonest a visitor can book: never a members' date for anyone but a member", () => {
    expect(xpHeroOf(all, { member: false })?.id).toBe("jcc");
    expect(xpHeroOf(build(WEEK, { member: true }), { member: true })?.id).toBe("sat");
  });
  it("is not one they already hold, one closed as fully booked, or one on its waitlist", () => {
    const mine = build(WEEK, { held: new Map([held("jcc", "waiting")]) });
    expect(by(mine, "jcc").held).toBe("booked");
    expect(xpHeroOf(mine, { member: false })?.id).toBe("swim");
    expect(xpHeroOf(xpOfChip(all, "events"), { member: false })?.id).toBe("ev2"); // ev1 is fully booked
    const wl = build([sess({ id: "full", date: "2026-12-04", status: "full" }), WEEK[3]]);
    expect(by(wl, "full").status).toBe("waitlist");
    expect(xpHeroOf(wl, { member: false })?.id).toBe("yoga");
  });
  it("is none when nothing can be booked, and follows the chosen chip", () => {
    expect(xpHeroOf([], { member: false })).toBeNull();
    expect(xpHeroOf(build([WEEK[0], WEEK[4]]), { member: false })).toBeNull();
    expect(xpHeroOf(xpOfChip(all, "yoga"), { member: false })?.id).toBe("yoga");
  });
  it("counts a members' date as the date's own row does: the Friday Ride is anyone's to open, a Petromin night its tag holders'", () => {
    const fri = build([sess({ id: "fr", date: "2026-12-04", kind: "fri", time: "05:30 - 06:00", open_to_all: false }), WEEK[3]]);
    expect(xpHeroOf(fri, { member: false })?.id).toBe("fr");
    const pm = build([sess({ id: "pn", date: "2026-12-04", kind: "petromin", open_to_all: false }), WEEK[3]], { petromin: true });
    expect(by(pm, "pn").members).toBe(true);
    expect(xpHeroOf(pm, { member: false, petromin: true })?.id).toBe("pn");
    expect(xpHeroOf(pm, { member: false })?.id).toBe("yoga");
  });
  it("skips a race entered on its own website", () => {
    const kt = build([sess({ id: "kt", date: "2026-12-04", kind: "ktri", time: "06:00 - 12:00", open_to_all: false }), WEEK[3]]);
    expect(by(kt, "kt").out).toBeTruthy();
    expect(xpHeroOf(kt, { member: false })?.id).toBe("yoga");
  });
  it("draws its day, name, time, price with the unit and one Book; a members' date its mark; never a count", () => {
    const html = renderToStaticMarkup(createElement(XpHero, { session: by(all, "jcc"), locale: "en", today: TODAY, words: xpWords("en") }));
    expect(text(html)).toBe("Friday · 4 Dec name:jcc 9 PM – 11 PM from ⃁ SAR 57.50 per bike Book");
    expect(html.match(/<a /g)?.length).toBe(1);
    expect(html).toContain('href="/experiences/open-sports-day/2026-12-04/book"');
    expect(html).not.toContain("<img"); // no photo from staff yet: the kind's drawn mark
    expect(html).toContain("xpl-hero-art");
    const sat = renderToStaticMarkup(createElement(XpHero, { session: by(build(WEEK, { member: true }), "sat"), locale: "en", today: TODAY, words: xpWords("en") }));
    expect(text(sat)).toBe("Thursday · 3 Dec name:saturday 6:30 AM Free Community members Book");
    expect(renderToStaticMarkup(createElement(XpHero, { session: null, locale: "en", today: TODAY, words: xpWords("en") }))).toBe("");
  });
  it("shows the kind's staff photo at 4:3 when there is one", () => {
    const withPhoto = { ...by(all, "yoga"), photo: { src: "/media/yoga.jpg", alt: "Yoga at sunset" } };
    const html = renderToStaticMarkup(createElement(XpHero, { session: withPhoto, locale: "en", today: TODAY, words: xpWords("en") }));
    expect(html).toContain("has-photo");
    expect(html).toMatch(/<img[^>]+alt="Yoga at sunset"[^>]+width="640"[^>]+height="480"/);
    expect(html).not.toContain("xpl-hero-art");
  });
  // both halves (web-components18-9 and the review of 2026-12-25): the page's largest picture on a phone, never drawn on a computer
  it("its photo is asked for first on a phone, never lazily; where the card is not drawn, nothing is downloaded for it", () => {
    const withPhoto = { ...by(all, "yoga"), photo: { src: "/media/yoga.jpg", alt: "Yoga at sunset" } };
    const html = renderToStaticMarkup(createElement(XpHero, { session: withPhoto, locale: "en", today: TODAY, words: xpWords("en") }));
    const drawn = /<picture><source media="\(min-width: (\d+)px\)" srcSet="data:image\/gif;base64,[\w+/]+=*"\/>(<img [^>]+>)<\/picture>/.exec(html);
    expect(drawn?.[2], html).toContain('fetchPriority="high"');
    expect(drawn?.[2]).not.toContain("loading=");
    // the width from which the source is the empty pixel is the one from which the stylesheet hides the card; the photo is
    // the only thing in its tile's grid, so it still fills it
    const css = readFileSync("src/components/xp/XpList.css", "utf8");
    expect(css.split(`@media (min-width: ${drawn?.[1]}px) {`)[1]).toMatch(/^[^@]*\n {2}\.xpl-hero \{ display: none; \}/);
    expect(css).toMatch(/\.xpl-hero-media picture \{ display: contents; \}\n\.xpl-hero-media source \{ display: none; \}/);
  });
});

describe("where Book and a row go (XL08-C)", () => {
  it("Book: the booking steps of a kind booked here, the session's page for one still handed on", () => {
    expect(xpBookHref(by(all, "jcc"))).toBe("/experiences/open-sports-day/2026-12-04/book");
    expect(xpBookHref(by(all, "yoga"))).toBe("/experiences/yoga/2026-12-06/book");
    // Run for Her is booked here since XB02-A; the Blood Donation event is still handed on
    const rh = build([sess({ id: "rh", date: "2026-12-04", kind: "runher", time: "05:30 - 06:00" })], { member: true })[0];
    expect(xpBookHref(rh)).toBe(rh.bookHref);
    const bd = build([sess({ id: "bd", date: "2026-12-04", kind: "blood", time: "16:00 - 21:00" })], { member: true })[0];
    expect(xpBookHref(bd)).toBe(bd.href);
    expect(xpBookHref({ ...by(all, "jcc"), kind: "saturday", byCode: true, bookHref: "/saturday?lang=en" })).toBe("/saturday?lang=en");
  });
  it("a row: straight to the booking of a kind with nothing to choose, its own page for a kind with riders to name", () => {
    expect(xpRowHref(by(all, "yoga"))).toBe("/experiences/yoga/2026-12-06/book");
    expect(xpRowHref(by(all, "swim"))).toBe("/experiences/pool/2026-12-05/book");
    expect(xpRowHref(by(all, "jcc"))).toBe("/experiences/open-sports-day/2026-12-04");
    expect(xpRowHref(by(all, "sat"))).toBe("/experiences/saturday-ride/2026-12-03");
    expect(xpRowHref(by(all, "ev2"))).toBe("/experiences/events/2026-12-10");
  });
  it("a row: its own page when it cannot be booked now, is already held, or is booked elsewhere", () => {
    const y = by(all, "yoga");
    expect(xpRowHref({ ...y, bookable: false })).toBe(y.href);
    expect(xpRowHref({ ...y, held: "booked" })).toBe(y.href);
    expect(xpRowHref({ ...y, out: "https://race.example" })).toBe(y.href);
    // a members' date: anyone but a member opens its page, which says Join the Community at once (XG19)
    expect(xpRowHref({ ...y, members: true }, { member: false, petromin: false })).toBe(y.href);
    expect(xpRowHref({ ...y, members: true })).toBe(y.href);
    expect(xpRowHref({ ...y, members: true }, { member: true, petromin: false })).toBe(y.bookHref);
    // the DEFE 5KM Run asks its runner's details on a step of its own, so its row opens its page
    const defe = build([sess({ id: "d", date: "2026-12-04", kind: "defe5k", time: "06:00" })])[0];
    expect(xpRowHref(defe)).toBe(defe.href);
  });
});

describe("Featured first, then the list by day (XL05-A, XL02-B)", () => {
  it("splits the featured dates from the rest, each soonest first and every date once", () => {
    const { featured, rest } = xpSplit(all);
    expect(ids(featured)).toEqual(["yoga"]);
    expect(ids(rest)).toEqual(["sat", "jcc", "swim", "ev1", "ev2", "jan"]);
    expect(xpSplit(build([WEEK[1]]))).toMatchObject({ featured: [] });
  });
  it("features a circuit night or a ticketed event once staff switch it on (XF12)", () => {
    const xs = build([sess({ id: "j", date: "2026-12-04", slots: { _feat: 1 } }), sess({ id: "e", date: "2026-12-05", kind: "event", slots: { _feat: 1 } }), WEEK[2]]);
    expect(ids(xpSplit(xs).featured)).toEqual(["j", "e"]);
  });
  it("draws Featured, then Upcoming, each under day headings without the year; a fully booked date stays listed", () => {
    const html = renderToStaticMarkup(createElement(XpList, rowsProps()));
    const t = text(html);
    expect(t).toMatch(/^Featured Sunday · 6 Dec name:yoga 5 PM – 6 PM Free Upcoming Thursday · 3 Dec name:saturday/);
    expect(t).toContain("Wednesday · 9 Dec name:event 7 PM – 9 PM Fully booked ⃁ SAR 130 per person");
    expect(t).toContain("Tuesday · 5 Jan 2027"); // the year only when it is not this one
    expect(t).not.toMatch(/Dec 2026/);
    expect(html.match(/class="xp-row"/g)?.length).toBe(7);
    expect(html.match(/<h2 /g)?.length).toBe(2);
    expect(html.match(/<h3 /g)?.length).toBe(7);
    // never a count of places or of people
    expect(t).not.toMatch(/\d+\s+(spots?|places?|seats?|left|going)\b/i);
  });
  it("draws one plain list when nothing is featured, and the page's own line when nothing is listed", () => {
    const html = renderToStaticMarkup(createElement(XpList, rowsProps({ sessions: xpOfChip(all, "open-sports-day") })));
    expect(html).not.toContain("xpl-featured");
    expect(html.match(/<h2 /g)?.length).toBe(2); // the two days
    expect(text(renderToStaticMarkup(createElement(XpList, rowsProps({ sessions: [] }))))).toBe("No dates.");
  });
  it("marks a members' date with a lock and Community members, and a session for one gender (XG19)", () => {
    const html = renderToStaticMarkup(createElement(XpList, rowsProps({ sessions: build([WEEK[0], sess({ id: "w", date: "2026-12-05", kind: "swim", gender_only: "female" })]) })));
    expect(text(html)).toBe("Thursday · 3 Dec name:saturday 6:30 AM Free Community members Saturday · 5 Dec name:swim 9 PM – 11 PM Free Women only");
    expect(html.match(/xpl-for/g)?.length).toBe(2);
  });
  it("gives each row its pane address, keeping the chip and the view, and outlines the one open beside the list", () => {
    const q: XpListQuery = { ...Q, kind: "events" };
    const html = renderToStaticMarkup(createElement(XpList, rowsProps({ sessions: xpOfChip(all, "events"), q, current: "ev2", picked: true })));
    expect(html).toContain('data-xpl-pane="/experiences?kind=events&amp;s=events/2026-12-10"');
    expect(html.match(/data-xpl-open=""/g)?.length).toBe(1);
    expect(html.match(/aria-current="true"/g)?.length).toBe(1);
    // the session the pane only starts on is outlined, never announced as chosen
    const start = renderToStaticMarkup(createElement(XpList, rowsProps({ current: "jcc", picked: false })));
    expect(start.match(/data-xpl-open=""/g)?.length).toBe(1);
    expect(start).not.toContain("aria-current");
  });
  it("reads in Arabic with Western digits", () => {
    const ar = build(WEEK).map((s) => s);
    const html = renderToStaticMarkup(createElement(XpList, rowsProps({ sessions: ar, locale: "ar", words: xpWords("ar"), own: xpListWords("ar"), titles: { featured: "مميّزة", upcoming: "المواعيد القادمة" } })));
    expect(html).toContain("أعضاء المجتمع");
    expect(html).toContain("الموعد التالي المتاح:");
    expect(html).not.toMatch(/[٠-٩]/);
    expect(html).not.toMatch(/Next with places|Community members|Fully booked/);
  });
});

describe("a full date points to the next one with places (XF05)", () => {
  it("names its kind's next date with places, as a link under its row", () => {
    expect(xpNextWith(all, by(all, "ev1"))?.id).toBe("ev2");
    const html = renderToStaticMarkup(createElement(XpList, rowsProps({ sessions: xpOfChip(all, "events") })));
    expect(html).toMatch(/<a class="xpl-under xpl-next" href="\/experiences\/events\/2026-12-10" data-xpl-pane="\/experiences\?s=events\/2026-12-10">/);
    expect(text(html)).toContain("Next with places: Thursday · 10 Dec");
    expect(html.match(/xpl-next/g)?.length).toBe(1);
  });
  it("says nothing when there is no later date with places, on a date that is not full, or one the visitor holds", () => {
    expect(xpNextWith(all, by(all, "ev2"))).toBeNull();
    expect(xpNextWith(all, by(all, "jcc"))).toBeNull();
    // (a full date of a kind inside the community card: a one-off kind is not listed at all while every date of it is full)
    const alone = build([sess({ id: "yf", date: "2026-12-06", kind: "yoga", status: "closed", slots: { _fbk: 1 } })]);
    expect(alone[0].status).toBe("full");
    expect(xpNextWith(alone, alone[0])).toBeNull();
    const before = build([WEEK[4], sess({ id: "early", date: "2026-12-08", kind: "event" })]);
    expect(xpNextWith(before, by(before, "ev1"))).toBeNull(); // never an earlier date
    const mine = build(WEEK, { held: new Map([held("ev1", "waiting")]) });
    expect(xpNextWith(mine, by(mine, "ev1"))).toBeNull();
  });
  it("looks among every date the visitor is listed, whatever chip narrows the list", () => {
    const html = renderToStaticMarkup(createElement(XpList, rowsProps({ sessions: [by(all, "ev1")] })));
    expect(text(html)).toContain("Next with places: Thursday · 10 Dec");
  });
});

describe("the visitor's next booking (XF06)", () => {
  it("is the soonest date they are booked or reserved on, never one they only wait for", () => {
    expect(xpNextBooking(all)).toBeNull();
    const mine = build(WEEK, { held: new Map([held("swim", "waitlist"), held("yoga", "waiting"), held("ev2", "waiting")]) });
    expect(by(mine, "swim").held).toBe("waitlist");
    expect(xpNextBooking(mine)?.id).toBe("yoga");
    const rsv = build(WEEK, { member: true, held: new Map([held("sat", "waiting")]) });
    expect(by(rsv, "sat").held).toBe("reserved");
    expect(xpNextBooking(rsv)?.id).toBe("sat");
  });
});

describe("the calendar view's month (XB05-B)", () => {
  it("is this month while it has sessions, weeks from Sunday, Friday and Saturday the weekend", () => {
    const m = xpMonth(all, TODAY);
    expect(m.month).toBe("2026-12");
    expect(m.lead).toBe(2); // 1 Dec 2026 is a Tuesday
    expect(m.days).toHaveLength(31);
    expect(m.days.filter((d) => d.weekend).map((d) => d.n)).toEqual([4, 5, 11, 12, 18, 19, 25, 26]);
    expect(m.days[0]).toMatchObject({ date: "2026-12-01", today: true, past: false });
    expect(xpMonth(all, "2026-12-03").days[0]).toMatchObject({ today: false, past: true });
  });
  it("puts a dot per kind on a day with sessions and ticks a day the visitor is booked on", () => {
    const two = build([...WEEK, sess({ id: "y2", date: "2026-12-04", kind: "yoga", time: "07:00 - 08:00" })], { held: new Map([held("swim", "waiting")]) });
    const m = xpMonth(two, TODAY);
    const day = (n: number) => m.days[n - 1];
    expect(day(4).kinds.sort()).toEqual(["jcc", "yoga"]);
    expect(ids(day(4).sessions)).toEqual(["y2", "jcc"]);
    expect(day(5)).toMatchObject({ kinds: ["swim"], booked: true });
    expect(day(4).booked).toBe(false);
    expect(day(7)).toMatchObject({ sessions: [], kinds: [], booked: false });
  });
  it("never picks a day for the visitor: the month's sessions are listed until they pick one", () => {
    const m = xpMonth(all, TODAY);
    expect(m.day).toBeNull();
    expect(ids(m.shown)).toEqual(["sat", "jcc", "swim", "yoga", "ev1", "ev2"]);
    const picked = xpMonth(all, TODAY, { day: "2026-12-05" });
    expect(picked.day).toBe("2026-12-05");
    expect(ids(picked.shown)).toEqual(["swim"]);
    // a day with nothing on it is no pick, but its month is shown
    expect(xpMonth(all, TODAY, { day: "2027-01-20" })).toMatchObject({ month: "2027-01", day: null });
  });
  it("moves to the month before or after that has sessions, and starts on the first with any", () => {
    expect(xpMonth(all, TODAY)).toMatchObject({ prev: null, next: "2027-01" });
    expect(xpMonth(all, TODAY, { month: "2027-01" })).toMatchObject({ month: "2027-01", prev: "2026-12", next: null });
    expect(ids(xpMonth(all, TODAY, { month: "2027-01" }).shown)).toEqual(["jan"]);
    expect(xpMonth(build([WEEK[6]]), TODAY).month).toBe("2027-01");
    expect(xpMonth([], TODAY)).toMatchObject({ month: "2026-12", prev: null, next: null, shown: [] });
  });
  it("draws every day with sessions as a link that works without a script, and no other", () => {
    const q: XpListQuery = { ...Q, view: "calendar" };
    const html = renderToStaticMarkup(createElement(XpCalendar, { ...rowsProps({ q }), labels: { prev: "Previous month", next: "Next month", booked: "Booked", today: "Today" } }));
    expect(html).toContain("December 2026");
    expect(html.match(/class="xpl-cal-day[^"]* has/g)?.length).toBe(6);
    expect(html).toContain('href="/experiences?view=calendar&amp;day=2026-12-05"');
    expect(html).toContain('href="/experiences?view=calendar&amp;month=2027-01"');
    expect(html).toMatch(/aria-label="Saturday 5 December · name:swim"/);
    expect(html).not.toMatch(/aria-current="date"/); // nothing picked for the visitor
    expect(html).not.toMatch(/<button|onclick/i);
    // the month's rows under it
    expect(html.match(/class="xp-row"/g)?.length).toBe(6);
  });
  it("lists the picked day alone under the month, at /events too, and says Booked on a day the visitor holds", () => {
    const mine = build(WEEK, { held: new Map([held("swim", "waiting")]) });
    const q: XpListQuery = { ...Q, home: "/events", view: "calendar", day: "2026-12-05" };
    const html = renderToStaticMarkup(createElement(XpCalendar, { ...rowsProps({ sessions: mine, all: mine, q }), labels: { prev: "Previous month", next: "Next month", booked: "Booked", today: "Today" } }));
    expect(html.match(/class="xp-row"/g)?.length).toBe(1);
    expect(html).toMatch(/aria-label="Saturday 5 December · name:swim · Booked" aria-current="date"/);
    expect(html).toContain("xpl-cal-tick");
    expect(html).toContain('href="/events?day=2026-12-04"');
    expect(html).toContain('href="/events?month=2026-12"'); // the picked day again: back to the whole month
  });
});

describe("the private group row's WhatsApp link (XF13)", () => {
  it("is the site's own WhatsApp address with the message written in, the chosen kind named", () => {
    const link = xpWhatsApp("https://wa.me/966500000000", xpPrivateMessage("en", "Hatha Yoga for Cyclists"));
    expect(link.startsWith("https://wa.me/966500000000?text=")).toBe(true);
    expect(new URL(link).searchParams.get("text")).toBe("Hello, I would like to ask about a private group session: Hatha Yoga for Cyclists.");
    expect(new URL(xpWhatsApp("https://wa.me/966500000000", xpPrivateMessage("en", null))).searchParams.get("text")).toBe("Hello, I would like to ask about a private group session.");
    expect(xpPrivateMessage("ar", "يوغا")).toContain("يوغا");
    expect(xpPrivateMessage("fr", null)).toBe(xpPrivateMessage("en", null)); // the team answers in English and Arabic
    expect(xpWhatsApp("", "x")).toBe("");
    expect(xpWhatsApp("not a link", "x")).toBe("");
  });
});

describe("a link staff pointed at the booking app, kept on this site (XG03)", () => {
  const apps = ["https://experiences.micromobility.sa/", "https://book.example/"];
  it("goes to the list, or to the old address of a card and a date, which the list sends on", () => {
    expect(xpHere("https://experiences.micromobility.sa/", apps)).toBe("/experiences");
    expect(xpHere("https://experiences.micromobility.sa/?lang=ar", apps)).toBe("/experiences");
    expect(xpHere("https://book.example", apps)).toBe("/experiences");
    expect(xpHere("https://experiences.micromobility.sa/?ev=jcc&session=2026-12-04", apps)).toBe("/experiences?ev=jcc&session=2026-12-04");
    expect(xpHere("https://experiences.micromobility.sa/?ev=community", apps)).toBe("/experiences?ev=community");
  });
  it("leaves every other link as it is: this site's pages, another site, a page of the app's own", () => {
    for (const href of ["/experiences", "/events", "", "https://stepdragon.com.sa/", "https://experiences.micromobility.sa/members", "https://experiences.micromobility.sa/?tab=bookings", "mailto:x@example.com"]) {
      expect(xpHere(href, apps), href).toBe(href);
    }
  });
});

describe("the list's own words (XpList.words.ts)", () => {
  it("are written in every language the site speaks, each text with its values in place", () => {
    expect(Object.keys(XP_LIST_WORDS).sort()).toEqual([...LOCALE_CODES].sort());
    const keys = Object.keys(XP_LIST_WORDS.en).sort();
    const slots = (v: string) => (v.match(/\{\d\}/g) ?? []).sort().join();
    for (const locale of LOCALE_CODES) {
      const w = XP_LIST_WORDS[locale] as Record<string, string>;
      expect(Object.keys(w).sort(), locale).toEqual(keys);
      for (const k of keys) {
        expect(w[k].trim(), `${locale}.${k}`).not.toBe("");
        expect(slots(w[k]), `${locale}.${k}`).toBe(slots((XP_LIST_WORDS.en as Record<string, string>)[k]));
      }
    }
    expect(xpListWords("xx")).toEqual(xpListWords("en"));
  });
  it("hold no word of the Farm House Night or the Blood Donation event, no number, and no word for a day or a time filter", () => {
    const allWords = JSON.stringify(XP_LIST_WORDS);
    expect(allWords).not.toMatch(/farm|blood|مزرعة|التبرع/i);
    expect(JSON.stringify(XP_LIST_WORDS.en)).not.toMatch(/tomorrow|this week|weekend|tonight/i);
    for (const locale of LOCALE_CODES) for (const k of ["nextWith", "yourNext"] as const) expect(XP_LIST_WORDS[locale][k], `${locale}.${k}`).not.toMatch(/\d(?!\})/);
  });
});
