import { describe, expect, it } from "vitest";
import { createElement, isValidElement, Suspense, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import XpDates from "@/components/xp/XpDates";
import XpKindView, { type XpKindExtra } from "@/components/xp/XpKindView";
import { XP_KIND_WORDS, xpKindWords } from "@/components/xp/XpKind.words";
import { xpWords } from "@/components/xp/xp.words";
import { LOCALE_CODES } from "@/i18n/locales";
import { xpKindFor } from "../xp/kinds";
import { XP_DATES_CAP, XP_JOIN_HREF, xpDateAct, xpDatesOrder, xpDayHead, xpDayTile, xpDuration, xpMonthYear, xpPriceText, xpShortDay, xpUsual, xpWhen, xpWho } from "../xp/kind-view";
import type { XpSession } from "../xp/session";
import { at, FACTS, free, GENERAL, xs } from "./xp-kind-fixtures";

const render = renderUntyped as (el: ReactElement) => string;

// A kind's page of the rebuilt Experiences (components/xp/XpKind*.tsx, XpDates.tsx; lib/xp/kind-view.ts): what its
// facts say, what each date's row offers, and what never appears (a number of places, a date picked for the visitor).

const EN = xpWords("en"), KW = xpKindWords("en");
const NOBODY = { member: false, petromin: false }, MEMBER = { member: true, petromin: false };
const HERE = xpKindFor("jcc");
const app = (s: XpSession) => `https://app.example/?ev=x&session=${s.id}`;
const TODAY = "2026-12-01";
/** No digit beside a word for places, people or seats, in any language's own word here (English and Arabic). */
const COUNT = /\d+\s*(?:spots?|places?|seats?|riders?|people|going|left|booked|مقاعد|مقعد|أماكن|مكان|راكب)/i;

const extra = (o: Partial<XpKindExtra> = {}): XpKindExtra => ({
  general: GENERAL, today: TODAY, viewer: { member: false, petromin: false, signedIn: false }, handoff: app, rating: null, quotes: [], weather: null, satRoute: null, calHref: null, ...o,
});

describe("the page's own words (XpKind.words.ts)", () => {
  it("are written in every language the site speaks, each with its values in place", () => {
    expect(Object.keys(XP_KIND_WORDS).sort()).toEqual([...LOCALE_CODES].sort());
    const keys = Object.keys(XP_KIND_WORDS.en).sort();
    for (const locale of LOCALE_CODES) {
      const w = XP_KIND_WORDS[locale] as Record<string, string>;
      expect(Object.keys(w).sort(), locale).toEqual(keys);
      for (const k of keys) {
        expect(w[k].trim(), `${locale}.${k}`).not.toBe("");
        // a length in Arabic carries its four forms (lib/span-text.ts): the last, for any other number, holds the value
        const said = w[k].split("|").at(-1)!;
        for (const ph of ["{0}", "{1}"]) expect(said.split(ph).length, `${locale}.${k} ${ph}`).toBe((XP_KIND_WORDS.en as Record<string, string>)[k].split(ph).length);
      }
    }
    expect(xpKindWords("xx")).toEqual(xpKindWords("en"));
  });
  it("say Community and never the Club, hold no digit, and name neither of the two server-only events", () => {
    const all = JSON.stringify(Object.values(XP_KIND_WORDS));
    expect(all).not.toMatch(/\bClub\b|\bdesk\b|Farm House|Blood Donation|المزرعة|التبرع بالدم/);
    expect(KW.join).toBe("Join the Community");
    for (const locale of LOCALE_CODES) for (const v of Object.values(XP_KIND_WORDS[locale])) expect(v.replace(/\{\d\}/g, ""), locale).not.toMatch(/\d/);
  });
});

describe("a day, a length, a price as the page says them", () => {
  it("a day in short, with its year only when it is not this one; Arabic in Western digits and Gregorian months", () => {
    expect(xpShortDay("2026-12-05", "en", TODAY)).toBe("Sat 5 Dec");
    expect(xpShortDay("2027-01-02", "en", TODAY)).toBe("Sat 2 Jan 2027");
    const ar = xpShortDay("2026-12-05", "ar", TODAY);
    expect(ar).toContain("ديسمبر");
    expect(ar).toContain("5");
    expect(ar).not.toMatch(/[٠-٩]/);
    expect(xpMonthYear("2026-11-03T10:00:00Z", "en")).toBe("November 2026");
    expect(xpMonthYear("2026-11-03T10:00:00Z", "ar")).not.toMatch(/[٠-٩]|144\d/);
    expect(xpMonthYear("soon", "en")).toBe("");
  });
  it("a length in minutes up to an hour and a half, then hours", () => {
    expect(xpDuration(45, KW)).toBe("45 min");
    expect(xpDuration(60, KW)).toBe("1 h");
    expect(xpDuration(90, KW)).toBe("90 min");
    expect(xpDuration(120, KW)).toBe("2 h");
    expect(xpDuration(135, KW)).toBe("2 h 15 min");
    expect(xpDuration(0, KW)).toBe("");
    expect(xpDuration(null, KW)).toBe("");
    expect([45, 60, 90, 120, 135, 180].map((m) => xpDuration(m, xpKindWords("ar")))).toEqual(["45 دقيقة", "ساعة واحدة", "90 دقيقة", "ساعتان", "ساعتان و15 دقيقة", "3 ساعات"]);
  });
  it("a price as plain text: from, per bike, per person, Free, or nothing", () => {
    expect(xpPriceText(xs({ id: "a", date: "2026-12-05" }), EN, "en")).toBe("from SAR 57.50 per bike");
    expect(xpPriceText(xs({ id: "a", date: "2026-12-05", kind: "paint", priceFrom: 130, from: false, unit: "person" }), EN, "en")).toBe("SAR 130 per person");
    expect(xpPriceText(free({ id: "a", date: "2026-12-05", kind: "yoga" }), EN, "en")).toBe("Free");
    const untold = xs({ id: "a", date: "2026-12-05", kind: "vlap", unit: null, from: false });
    delete untold.priceFrom;
    expect(xpPriceText(untold, EN, "en")).toBe("");
    expect(xpPriceText(xs({ id: "a", date: "2026-12-05" }), xpWords("ar"), "ar")).toBe("يبدأ من 57.50 ر.س للدراجة");
  });
});

describe("the When fact", () => {
  const sat = (date: string, o: Partial<XpSession> = {}) => free({ id: date, date, kind: "saturday", start: "06:30", end: "08:30", gather: "06:00", ...o });
  it("is the picked date's day and its time from start to end", () => {
    const d = sat("2026-12-05");
    expect(xpWhen({ picked: d, dates: [d], next: null, locale: "en", today: TODAY, every: KW.every })).toBe("Saturday · 5 Dec · 6:30 AM – 8:30 AM");
  });
  it("on the kind's own address says the usual pattern only when the dates show one", () => {
    const weekly = [sat("2026-12-05"), sat("2026-12-12"), sat("2026-12-19")];
    expect(xpUsual(weekly, "en")?.weekday).toBe("Saturday");
    expect(xpWhen({ picked: null, dates: weekly, next: weekly[0], locale: "en", today: TODAY, every: KW.every })).toBe("Every Saturday · 6:30 AM – 8:30 AM");
    expect(xpWhen({ picked: null, dates: weekly, next: weekly[0], locale: "ar", today: TODAY, every: xpKindWords("ar").every })).toMatch(/^كل يوم السبت · /);
  });
  it("else the next date: one date alone, a week skipped, two days a week or a changed time are no pattern", () => {
    expect(xpUsual([sat("2026-12-05")], "en")).toBeNull();
    expect(xpUsual([sat("2026-12-05"), sat("2026-12-19")], "en")).toBeNull();
    expect(xpUsual([sat("2026-12-06"), sat("2026-12-08")], "en")).toBeNull();
    expect(xpUsual([sat("2026-12-05"), sat("2026-12-12", { start: "07:00" })], "en")).toBeNull();
    const two = [sat("2026-12-06"), sat("2026-12-08")];
    expect(xpWhen({ picked: null, dates: two, next: two[1], locale: "en", today: TODAY, every: KW.every })).toBe("Tuesday · 8 Dec · 6:30 AM – 8:30 AM");
    expect(xpWhen({ picked: null, dates: [], next: null, locale: "en", today: TODAY, every: KW.every })).toBe("");
  });
});

describe("who a date is for", () => {
  const w = { everyone: KW.everyone, members: EN.members, gender: EN.gender };
  it("everyone, Community members, and the gender where one is said", () => {
    expect(xpWho(xs({ id: "a", date: "2026-12-05" }), w)).toBe("Everyone");
    expect(xpWho(xs({ id: "a", date: "2026-12-05", kind: "saturday", members: true }), w)).toBe("Community members");
    expect(xpWho(xs({ id: "a", date: "2026-12-05", kind: "swim", gender: "male" }), w)).toBe("Men only");
    expect(xpWho(xs({ id: "a", date: "2026-12-05", kind: "swim", gender: "mixed" }), w)).toBe("Everyone · Mixed");
    expect(xpWho(xs({ id: "a", date: "2026-12-05", kind: "swim", members: true, gender: "female" }), w)).toBe("Community members · Women only");
  });
});

describe("what a date's row offers (xpDateAct)", () => {
  const d = (o: Partial<XpSession> = {}) => xs({ id: "d1", date: "2026-12-05", ...o });
  it("Book on a date with places, to its own booking address", () => {
    expect(xpDateAct(d(), HERE, NOBODY, app)).toEqual({ k: "book", href: "/experiences/open-sports-day/2026-12-05/book", out: false });
    expect(xpDateAct(d({ status: "few" }), HERE, NOBODY, app).k).toBe("book");
  });
  it("Join waitlist on a full date with its waitlist open", () => {
    expect(xpDateAct(d({ status: "waitlist" }), HERE, NOBODY, app)).toEqual({ k: "waitlist", href: "/experiences/open-sports-day/2026-12-05/book" });
  });
  it("nothing more on a date the visitor holds a place on: no second Book, no Join waitlist again", () => {
    expect(xpDateAct(d({ held: "booked" }), HERE, NOBODY, app)).toEqual({ k: "none" });
    expect(xpDateAct(d({ status: "waitlist", held: "waitlist" }), HERE, NOBODY, app)).toEqual({ k: "none" });
  });
  it("nothing on a date closed as fully booked", () => {
    expect(xpDateAct(d({ status: "full", bookable: false }), HERE, NOBODY, app)).toEqual({ k: "none" });
  });
  it("a reminder, and no Book, on a date not open yet or held for members first; nothing where there is no opening to wait for", () => {
    expect(xpDateAct(d({ status: "notOpen", bookable: false, opensAt: 1_800_000_000_000 }), HERE, NOBODY, app)).toEqual({ k: "remind", at: 1_800_000_000_000 });
    expect(xpDateAct(d({ status: "membersFirst", bookable: false, everyoneAt: 1_800_000_000_001 }), HERE, NOBODY, app)).toEqual({ k: "remind", at: 1_800_000_000_001 });
    expect(xpDateAct(d({ status: "notOpen", bookable: false }), HERE, NOBODY, app)).toEqual({ k: "none" });
    expect(xpDateAct(d({ status: "notOpen", bookable: false, opensAt: 1_800_000_000_000, held: "booked" }), HERE, NOBODY, app)).toEqual({ k: "none" });
  });
  it("a members' date answers anyone else with Join the Community, whatever its places; a member books it (XG19)", () => {
    const m = d({ kind: "saturday", members: true });
    expect(xpDateAct(m, xpKindFor("saturday"), NOBODY, app)).toEqual({ k: "join", href: XP_JOIN_HREF });
    expect(xpDateAct({ ...m, status: "waitlist" }, xpKindFor("saturday"), NOBODY, app).k).toBe("join");
    expect(xpDateAct(m, xpKindFor("saturday"), MEMBER, app).k).toBe("book");
    expect(XP_JOIN_HREF).toBe("/community/registration");
  });
  it("a kind the booking app still books hands over to that date there; a Petromin night to its tag holder", () => {
    // XB02-A brings the kinds here one by one: a kind not yet brought is any entry with `here` false
    const run = d({ kind: "arena" });
    expect(xpDateAct(run, { ...xpKindFor("arena"), here: false }, NOBODY, app)).toEqual({ k: "book", href: "https://app.example/?ev=x&session=d1", out: false });
    const pm = d({ kind: "petromin", members: true });
    expect(xpDateAct(pm, xpKindFor("petromin"), { member: false, petromin: true }, app).k).toBe("book");
  });
  it("the race a visitor enters on its own website goes there, in a new tab", () => {
    const kt = d({ kind: "ktri", members: true, out: "https://race.example/register" });
    expect(xpDateAct(kt, xpKindFor("ktri"), NOBODY, app)).toEqual({ k: "book", href: "https://race.example/register", out: true });
  });
  it("a Saturday ride taken by code goes to the code's page", () => {
    const s = d({ kind: "saturday", byCode: true, bookHref: "/saturday?lang=en" });
    expect(xpDateAct(s, xpKindFor("saturday"), NOBODY, app)).toEqual({ k: "book", href: "/saturday?lang=en", out: false });
  });
});

describe("the dates card (XpDates)", () => {
  const seven = Array.from({ length: 7 }, (_, i) => xs({ id: `d${i + 1}`, date: `2026-12-${String(5 + i).padStart(2, "0")}` }));
  const card = (p: Partial<Parameters<typeof XpDates>[0]>) => render(createElement(XpDates, { dates: seven, locale: "en", words: EN, today: TODAY, ...p }));
  const ids = (html: string) => [...html.matchAll(/data-session="([^"]+)"/g)].map((m) => m[1]);

  it("lists five dates, then unfolds the rest in place under Show all dates", () => {
    const html = card({});
    expect(XP_DATES_CAP).toBe(5);
    expect(ids(html)).toEqual(["d1", "d2", "d3", "d4", "d5", "d6", "d7"]);
    const [shown, folded] = html.split("<details");
    expect(ids(shown)).toEqual(["d1", "d2", "d3", "d4", "d5"]);
    expect(folded).toContain("<summary");
    expect(folded).toContain("Show all dates");
    expect(ids(folded)).toEqual(["d6", "d7"]);
    expect(card({ dates: seven.slice(0, 5) })).not.toContain("<details");
  });
  it("gives each date its own Book, its day, its time and its price", () => {
    const html = card({ dates: seven.slice(0, 2) });
    expect(html.match(/class="xp-go xpk-book"/g)).toHaveLength(2);
    expect(html).toContain('href="/experiences/open-sports-day/2026-12-05/book"');
    expect(html).toContain("Sat 5 Dec");
    expect(html).toContain("8 PM – 10 PM");
    expect(html).toContain("per bike");
  });
  it("never picks a date for the visitor on the kind's own address", () => {
    const html = card({});
    expect(html).not.toContain("is-picked");
    expect(html).not.toContain("aria-current");
    expect(html).not.toContain(KW.picked);
  });
  it("lists the picked date first and marks it in words, not by colour alone", () => {
    const html = card({ picked: seven[5] });
    expect(ids(html).slice(0, 3)).toEqual(["d6", "d1", "d2"]);
    expect(xpDatesOrder(seven, seven[5]).map((s) => s.id)).toEqual(["d6", "d1", "d2", "d3", "d4", "d5", "d7"]);
    expect(html).toMatch(/class="xpk-date is-picked xp-picked" data-session="d6" data-act="book" aria-current="true"/);
    expect(html).toContain("This date");
    // the card's second showing keeps the mark but not the page's one hook
    expect(card({ picked: seven[5], again: true })).not.toContain("xp-picked");
  });
  it("says a status as a word and never a number of places", () => {
    const dates = [xs({ id: "few", date: "2026-12-05", status: "few" }), xs({ id: "wl", date: "2026-12-06", status: "waitlist" }), xs({ id: "full", date: "2026-12-07", status: "full", bookable: false })];
    const html = card({ dates });
    expect(html).toContain("Few spots left");
    expect(html).toContain("Join waitlist");
    expect(html).toContain("Fully booked");
    expect(html.replace(/<[^>]+>/g, " ")).not.toMatch(COUNT);
    // the fully booked date has no action at all
    const full = html.slice(html.indexOf('data-session="full"'));
    expect(full).toContain('data-act="none"');
    expect(full).not.toContain("xpk-date-act");
  });
  it("keeps the Remind bell on a date not open yet, with no Book", () => {
    const html = card({ dates: [xs({ id: "soon", date: "2026-12-20", status: "notOpen", bookable: false, opensAt: Date.parse("2099-12-10T06:00:00Z") })] });
    expect(html).toContain("Not open yet");
    expect(html).toContain("Remind me");
    expect(html).not.toContain("xpk-book");
  });
  it("shows a members' date to anyone else with the Members mark and Join the Community, and no Book", () => {
    const sat = [free({ id: "s1", date: "2026-12-05", kind: "saturday", members: true, start: "06:30", end: null, minutes: null })];
    const out = card({ dates: sat });
    expect(out).toContain("Community members");
    expect(out).toContain("Join the Community");
    expect(out).toContain('href="/community/registration"');
    expect(out).not.toContain("xpk-book");
    const member = card({ dates: sat, viewer: { member: true, petromin: false, signedIn: true } });
    expect(member).toContain("xpk-book");
    expect(member).not.toContain("Join the Community");
  });
  it("points to the kind's next date with places when the picked one has none (XF05)", () => {
    const dates = [xs({ id: "full", date: "2026-12-05", status: "full", bookable: false }), xs({ id: "open", date: "2026-12-12" })];
    const html = card({ dates, picked: dates[0], next: dates[1] });
    expect(html.slice(html.indexOf('data-session="open"'))).toContain("Next with places");
    expect(card({ dates, picked: dates[1], next: null })).not.toContain("Next with places");
  });
  it("hands a kind the booking app still books over to that date there", () => {
    const html = card({ dates: [xs({ id: "r1", date: "2026-12-05", kind: "arena" })], kind: { ...xpKindFor("arena"), here: false }, handoff: app });
    expect(html).toContain('href="https://app.example/?ev=x&amp;session=r1"');
  });
  it("says so when the kind has no date, with no row", () => {
    const html = card({ dates: [] });
    expect(html).toContain("No dates scheduled");
    expect(html).not.toContain("xpk-date ");
  });
  it("in Arabic says its words in Arabic with Western digits", () => {
    const html = render(createElement(XpDates, { dates: seven.slice(0, 1), locale: "ar", words: xpWords("ar"), today: TODAY }));
    expect(html).toContain("المواعيد القادمة");
    expect(html).toContain("حجز");
    expect(html).not.toMatch(/[٠-٩]/);
  });
});

describe("the page (XpKindView)", () => {
  const jcc = [xs({ id: "j1", date: "2026-12-06", collect: "19:15" }), xs({ id: "j2", date: "2026-12-08" })];
  const propsOf = (p: Partial<Parameters<typeof XpKindView>[0]> = {}): Parameters<typeof XpKindView>[0] => ({
    at: at("jcc", jcc, "j1"), name: "Open Sports Day", facts: { ...FACTS, placeName: "Jeddah Corniche Circuit", pin: "21.624565,39.106812", route: "6.17 km a lap", included: ["Helmet"], about: "Collect from {collect}; runs {start} to {end}." },
    locale: "en", words: EN, kw: KW, x: extra(), ...p,
  });
  const page = (p: Partial<Parameters<typeof XpKindView>[0]> = {}) => render(createElement(XpKindView, propsOf(p)));
  const order = (html: string, parts: string[]) => parts.map((p) => html.indexOf(p));

  it("draws the app's event page: the way back, the kind's card, the short facts, the rest folded, then step one with the dates as cards", () => {
    const html = page();
    const pos = order(html, ["xa-back", 'class="xa-hero', "<h1", 'data-fact="collect"', 'data-fact="howLong"', 'data-fact="price"', 'data-fact="who"', 'data-fact="pay"',
      '<details class="xa-more"', 'data-fact="included"', "xpk-meet", "xpk-route", 'data-fact="cancel"', "xpk-about", 'class="xa-step"', "Step 1 of 4", "Choose your ride", 'role="radiogroup"', 'data-bar="continue"']);
    expect(pos.map((p, i) => (p >= 0 ? '' : String(i))).join('')).toBe('');
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    // the fold is where the Experiences home's round "i" leads (XpFoldOpen.tsx opens it)
    expect(html).toContain('<details class="xa-more" id="about">');
    // one way to pick a date: the cards, never a Book button a row, and no second dates card
    expect(html).not.toContain("xpk-book");
    expect(html.match(/data-card=/g)).toHaveLength(1);
    expect(html.match(/role="radio"/g)).toHaveLength(2);
    expect(html).toMatch(/id="xa-c-j1"[^>]*aria-checked="true"|aria-checked="true"[^>]*id="xa-c-j1"/);
    expect(html).toContain("Sunday · 6 Dec");
    expect(html).toContain("Tuesday · 8 Dec");
    expect(html).toContain("2 h");
    expect(html).toContain("Collect from 7:15 PM; runs 8 PM to 10 PM.");
    expect(html).toContain("Free, any time before the start");
    expect(html).toContain("At the booth, on arrival");
    expect(html).toContain('href="/experiences/open-sports-day/2026-12-06/book"');
    // the count runs on into the booking's steps: Your details only for a visitor not signed in
    expect(html).toContain("Your details");
    const signed = page({ x: extra({ viewer: { member: false, petromin: false, signedIn: true } }) });
    expect(signed).toContain("Step 1 of 3");
    expect(signed).not.toContain("Your details");
  });
  it("opens with the dates its address names ticked (?pick=): every date that can be ticked is a box Tab reaches, any other has none", () => {
    const open = (html: string, id: string) => new RegExp(`<button[^>]*id="xa-c-${id}"[^>]*>`).exec(html)?.[0] ?? "";
    const four = [...jcc, xs({ id: "j3", date: "2026-12-10", status: "waitlist" }), xs({ id: "j4", date: "2026-12-12" })];
    const html = page({ at: at("jcc", four), pick: ["j2", "j1", "gone"] });
    expect(html).toMatch(/id="xa-mdt-sw"[^>]*aria-pressed="true"/);
    expect(html.match(/role="checkbox"/g)).toHaveLength(4);
    for (const [id, on] of [["j1", true], ["j2", true], ["j4", false]] as const) {
      expect(open(html, id), id).toContain(`aria-checked="${on}"`);
      expect(open(html, id), id).toContain('tabindex="0"');
    }
    expect(open(html, "j3")).toContain('aria-disabled="true"');
    expect(open(html, "j3")).toContain('tabindex="-1"');
    expect(html.match(/class="xa-tick"/g)).toHaveLength(3); // no box on the waitlist date
    expect(html).toContain('href="/experiences/open-sports-day/2026-12-06/book?more=j2"'); // Continue, with both
    // eight at most: the ninth steps back until one is taken off
    const nine = Array.from({ length: 9 }, (_, i) => xs({ id: `n${i}`, date: `2026-12-${10 + i}` }));
    const full = page({ at: at("jcc", nine), pick: nine.slice(0, 8).map((x) => x.id) });
    expect(open(full, "n7")).toContain('aria-checked="true"');
    expect(open(full, "n8")).toContain('aria-disabled="true"');
    expect(full.match(/class="xa-tick"/g)).toHaveLength(8);
    // no date named: the cards are radios and the switch is off, as the page always opened
    const plain = page({ at: at("jcc", four) });
    expect(plain).toMatch(/id="xa-mdt-sw"[^>]*aria-pressed="false"/);
    expect(plain.match(/role="radio"/g)).toHaveLength(4);
    expect(plain.match(/class="xa-tick"/g)).toHaveLength(4);
  });
  it("leaves out every empty fact and section, and never fixes anything to the screen", () => {
    const html = page({ facts: FACTS, at: at("yoga", [free({ id: "y1", date: "2026-12-06", kind: "yoga", start: "17:00", end: "18:00", minutes: 60, place: undefined })], "y1") });
    for (const none of ['data-fact="bring"', 'data-fact="included"', 'data-fact="host"', 'data-fact="where"', 'data-fact="pay"', 'data-fact="gathering"', "xpk-meet", "xpk-route", "xpk-about", "xpk-steps", "xpk-faq", "xpk-quotes", "xpk-chips", "xpk-proof", "xpk-cal"]) {
      expect(html, none).not.toContain(none);
    }
    expect(html).toContain('data-fact="cancel"'); // a free session still says its cancel rule, and no pay row
    expect(html).not.toMatch(/position:\s*fixed/);
  });
  it("says no cycling word on a session without bikes: no since line, and its people are participants", () => {
    const yoga = at("yoga", [free({ id: "y1", date: "2026-12-06", kind: "yoga", start: "17:00", end: "18:30", minutes: 90, host: "Jassim Alsaady" })], "y1");
    const html = page({ at: yoga, name: "Yoga", facts: { ...FACTS, bring: ["Your yoga mat"] }, x: extra({ rating: 4.8, quotes: [{ text: "Calm and clear.", when: "November 2026" }] }) });
    const text = html.replace(/<[^>]+>/g, " ");
    expect(text).toContain("4.8 · rated by participants");
    expect(text).toContain("Participant · November 2026");
    expect(text).toContain("Jassim Alsaady");
    expect(text).toContain("90 min");
    expect(text).not.toMatch(/\b(?:rid(?:e|ers?|ing)|bikes?|cycl(?:e|ing))\b/i);
    // a ride says riders, and the since line
    const ride = page({ x: extra({ rating: 4.6, quotes: [{ text: "Best start to a Saturday.", when: "November 2026" }] }) }).replace(/<[^>]+>/g, " ");
    expect(ride).toContain("4.6 · rated by riders");
    expect(ride).toContain("Rider · November 2026");
    expect(ride).toContain("Riding in Jeddah since 2016");
  });
  it("says the Google rating only once staff filled it, with its link", () => {
    expect(page()).not.toContain("on Google");
    const html = page({ x: extra({ general: { ...GENERAL, googleRating: 4.8, googleCount: 312, googleUrl: "https://g.example/reviews" } }) });
    expect(html).toContain('href="https://g.example/reviews"');
    expect(html).toContain("4.8 on Google (312)");
  });
  it("takes in the card tapped on Experiences right after its own card, and only on its own page (lib/moves.ts)", () => {
    expect(page()).toMatch(/<\/header><style media="not all">@view-transition\{navigation:auto\}[^<]*<\/style><script>/);
    expect(page({ inPane: true })).not.toContain("view-transition");
  });
  it("says a dead address' line above the title, with no date picked and the kind's dates listed", () => {
    const html = page({ at: at("jcc", jcc, null, true) });
    expect(html.indexOf('data-gone="1"')).toBeGreaterThan(-1);
    expect(html.indexOf('data-gone="1"')).toBeLessThan(html.indexOf("<h1"));
    expect(html).toContain("This date is no longer open.");
    expect(html).not.toContain("is-picked");
    expect(html).toContain('data-session="j1"');
  });
  it("shows the weather chip on a date's own page alone, crediting the forecast", () => {
    const wx = { tempC: 27, symbol: "clearsky_night" };
    const html = page({ x: extra({ weather: wx }) });
    expect(html.replace(/<[^>]+>/g, "")).toContain("27°C at 8 PM");
    expect(html).toContain("MET Norway");
    expect(page({ at: at("jcc", jcc), x: extra({ weather: wx }) })).not.toContain("xpk-chip");
  });
  it("keeps the chip's room while the forecast is still being asked for, and shows nothing of it", () => {
    const html = page({ x: extra({ weatherLate: new Promise<null>(() => {}) }) });
    expect(html).toMatch(/<p class="xpk-chips" style="visibility:hidden">/);
    expect(html).not.toMatch(/data-weather/);
    expect(html).toMatch(/visibility:hidden">.*xpk-wx-credit.*MET Norway/); // the credit too: the room wraps as the chip will
    expect(page({ x: extra() })).not.toContain("xpk-chips"); // no forecast at all: no room
  });
  it("keeps that room when the late answer is that there is no forecast, so the facts below do not move", async () => {
    const waits = (n: unknown): ReactElement | null => {
      if (Array.isArray(n)) return n.map(waits).find(Boolean) ?? null;
      if (!isValidElement(n)) return null;
      return n.type === Suspense ? n : waits((n.props as { children?: unknown }).children);
    };
    const drawn = async (w: null | { tempC: number; symbol: string }) => {
      const el = waits(XpKindView(propsOf({ x: extra({ weatherLate: Promise.resolve(w) as never }) })));
      return render((await (el?.props as { children: Promise<ReactElement> }).children));
    };
    expect(await drawn(null)).toBe(""); // nothing over the room, which stays
    expect(await drawn({ tempC: 27, symbol: "clearsky_day" })).toMatch(/^<p class="xpk-chips"><span class="xpk-chip" data-weather="clearsky_day"/);
  });
  it("says what it feels like in the chip's own words when the forecast's reader gives it, and keeps the longer room in the humid months", () => {
    const text = (html: string) => html.replace(/<[^>]+>/g, "");
    const html = text(page({ x: extra({ weather: { tempC: 31, feelsC: 38, symbol: "fair_night" } }) }));
    expect(html).toContain("31°C, feels like 38°C");
    expect(html).not.toContain("31°C at");
    const late = (date: string) => text(page({ at: at("jcc", [xs({ id: "j", date })], "j"), x: extra({ weatherLate: new Promise<null>(() => {}) }) }));
    expect(late("2026-07-05")).toContain("30°C, feels like 38°C");
    expect(late("2026-12-08")).toContain("30°C at 8 PM");
  });
  it("draws a trip's plan as a row a day under its date, in place of the steps, and nothing while it is not written", () => {
    const trip = { ...free({ id: "a1", date: "2027-01-21", kind: "alula" }), start: null, end: null, minutes: null, stay: { in: "2027-01-21", out: "2027-01-23", text: "x" } };
    const html = page({ at: at("alula", [trip], "a1"), facts: { ...FACTS, steps: ["Not said"], days: [{ n: 1, text: "Check in" }, { n: 3, text: "Check out" }] } });
    expect(html).toMatch(/<h3>Day 1 · 21 Jan<\/h3><p>Check in<\/p>/);
    expect(html).toMatch(/<h3>Day 3 · 23 Jan<\/h3><p>Check out<\/p>/);
    expect(html).not.toContain("Not said");
    expect(html).not.toContain("Day 2");
    expect(page({ at: at("alula", [trip], "a1"), facts: FACTS })).not.toContain("xpk-steps");
  });
  it("puts the weather's questions after the kind's own, each asked once, and the way on under an answer that has one", () => {
    const wxFaq = [{ q: "What if the weather is bad?", a: "Ours." }];
    const said = { pitch: "", faq: [{ q: "Can my child learn to ride?", a: "Yes.", link: { href: "/experiences/learn", label: "Sign up for a lesson" } }] };
    const html = page({ facts: FACTS, x: extra({ said, wxFaq }) });
    expect(html.indexOf("Can my child")).toBeLessThan(html.indexOf("What if the weather"));
    expect(html).toContain('<a class="xpk-faq-go" href="/experiences/learn">Sign up for a lesson</a>');
    const own = page({ facts: { ...FACTS, faq: [{ q: "What if the weather is bad?", a: "Theirs." }] }, x: extra({ said, wxFaq }) });
    expect(own).toContain("Theirs."); expect(own).not.toContain("Ours."); expect(own).not.toContain("Can my child");
  });
  it("draws the questions as folded rows and the steps numbered, only when staff wrote some", () => {
    const html = page({ facts: { ...FACTS, steps: ["Collect your bike", "Ride the circuit"], faq: [{ q: "Do I need my own bike?", a: "No." }] } });
    expect(html).toMatch(/<details><summary><span dir="auto">Do I need my own bike\?<\/span>/);
    expect(html).toContain("What you’ll do");
    expect(html).toMatch(/<ol><li><span class="xpk-step-n" aria-hidden="true">1<\/span><span>Collect your bike<\/span><\/li>/);
  });
  it("keeps the cancel and pay rows to the kinds this site books", () => {
    // the Blood Donation event is still handed to the booking app (XB02-A has not brought it here)
    const run = page({ at: at("blood", [xs({ id: "r1", date: "2026-12-06", kind: "blood" })], "r1") });
    expect(run).not.toContain('data-fact="cancel"');
    expect(run).not.toContain('data-fact="pay"');
    // Run for Her is booked here now, so its page says how a booking is cancelled
    expect(page({ at: at("runher", [xs({ id: "r2", date: "2026-12-06", kind: "runher" })], "r2") })).toContain('data-fact="cancel"');
  });
  it("inside the list's pane is one column with a second-level title and no way back", () => {
    const html = page({ inPane: true });
    expect(html).toContain('class="xpk xa xa-k ev-jcc xp-kind-page pane"');
    expect(html).toContain("<h2 class=\"xpk-title xa-hero-t\"");
    expect(html).not.toContain("<h1");
    expect(html).not.toContain("xpk-back");
  });
  it("offers the kind's calendar where it has one, and the staff photos in place of the drawn cover", () => {
    const html = page({ x: extra({ calHref: "/api/xp/cal/open-sports-day" }), facts: { ...FACTS, photos: [{ src: "/media/a.jpg", alt: "The circuit at night" }, { src: "/media/b.jpg", alt: "" }] } });
    expect(html).toContain('href="/api/xp/cal/open-sports-day"');
    expect(html).toContain("Follow in my calendar");
    expect(html).toContain('alt="The circuit at night"');
    expect(html).toContain("1 / 2");
    expect(html).not.toContain("xpk-cover");
  });
  it("never says a number of places or people anywhere on the page", () => {
    const html = page({ at: at("jcc", [xs({ id: "a", date: "2026-12-06", status: "few" }), xs({ id: "b", date: "2026-12-08", status: "waitlist" })], "a") });
    expect(html.replace(/<[^>]+>/g, " ")).not.toMatch(COUNT);
  });
});

describe("the date's tile (xpDayTile)", () => {
  it("is the weekday, the number and the month, in the page's language", () => {
    expect(xpDayTile("2026-12-07", "en")).toEqual({ dow: "Mon", n: "7", month: "Dec" });
    expect(xpDayTile("2026-12-07", "ar").n).toBe("7");
    expect(xpDayTile("2026-12-07", "ar").month).not.toBe("Dec");
  });
});
describe("the day over the cards (xpDayHead)", () => {
  const w = { today: "Today", tomorrow: "Tomorrow" };
  it("says Today or Tomorrow apart, then the weekday in full and the day, as the booking app heads its dates", () => {
    expect(xpDayHead("2026-12-20", "en", "2026-12-20", w)).toEqual({ near: "Today", rest: "Sunday · 20 Dec" });
    expect(xpDayHead("2026-12-21", "en", "2026-12-20", w)).toEqual({ near: "Tomorrow", rest: "Monday · 21 Dec" });
    expect(xpDayHead("2026-12-22", "en", "2026-12-20", w)).toEqual({ near: null, rest: "Tuesday · 22 Dec" });
    expect(xpDayHead("2027-01-05", "en", "2026-12-20", w).rest).toBe("Tuesday · 5 Jan 2027");
  });
  it("in Arabic, with Western digits", () => {
    const d = xpDayHead("2026-12-22", "ar", "2026-12-20", { today: "اليوم", tomorrow: "غدًا" });
    expect(d.rest).toContain("الثلاثاء");
    expect(d.rest).not.toMatch(/[٠-٩]/);
  });
});
