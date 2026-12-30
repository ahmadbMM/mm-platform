import { xpOwnNext } from "@/lib/xp/home";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import TicketCard from "@/components/booking/TicketCard";
import Medal from "@/components/account/Medal";
import { T as TICKET } from "@/components/booking/tickets.text";
import { T as RECORD } from "@/components/account/RideRecord.text";
import BuildUpHome from "@/components/rm10k/BuildUpHome";
import XpAppHome from "@/components/xp/XpAppHome";
import { XP_LIST_WORDS, xpListWords } from "@/components/xp/XpList.words";
import { xpWords } from "@/components/xp/xp.words";
import { buBadge } from "@/content/rm10k-words";
import { experiencesSchema } from "@/content/pages/experiences";
import { XP_FACT_KINDS } from "@/content/pages/xp";
import { serverL, serverLocalize } from "@/i18n/dicts";
import { LOCALE_CODES } from "@/i18n/locales";
import { BDG_FRESH_MS, CHEER_ORDER, cheersOf, eventDays, pickCheer } from "../badge-cheer";
import { isNonBike } from "../bike-kinds";
import { needsBike, isRun as bookRun } from "../booking";
import { kindStep } from "../booking-kinds";
import { resolvePage } from "../content";
import { EVENT_OF, dateText, eventCards, featuredDates, infoBreakfast, infoDistance, infoPlace, infoTimes, infoWho, membersOnlyDate, rentsBikes } from "../event-info";
import { farmForMembers, MEMBERS_EYES } from "../farm";
import { hasKindArt, KIND_ORDER } from "../kind-theme";
import { LM_KINDS } from "../landmarks";
import { pendingRaceRegs } from "../race-reg";
import { isRun, ratingNoBike, rideWord, formOf } from "../rating";
import { BADGE_SYS, HELD_ONLY, badgeList, recordRows, type BadgeData, type RecordSession } from "../ride-record";
import { FEATURE_OK, FEATURED_KINDS, featuredOf, kindNames, rideKind, toSession } from "../rides";
import { BU_KM, BU_MAP_URL, BU_RACE_URL, BU_VENUE, buHomeDate, buKitParts, buRegText, isBu } from "../rm10k";
import { comingMoments, lateFrom } from "../still-coming";
import { homeData, readMine, readPublic } from "../survey";
import { DEFE_RACE_CODE, DEFE_RACE_URL, breakfastFor, hasBreakfast, icsFor, icsPlace, isRaceRegKind, kindById, meetHeld, meetsAt, placeLink, raceRegAsked, raceRegLink, raceRegUrl, revealWhen, spotHeld, ticketCue, ticketRow, ticketSession, venueOf, venueText, type TicketRow } from "../tickets";
import { KTRI_REG_URL } from "../ktri";
import { T100_REG_URL } from "../t100";
import { xpKindFor, xpKindOf, xpSeenBy } from "../xp/kinds";
import { xpDateAct } from "../xp/kind-view";
import type { XpPage } from "../xp/load";
import { buildXpSessions, xpKindShown, resolveXp, xpPublic, type XpBuildInput } from "../xp/session";

// The Riyadh Marathon Build Up Race - Jeddah (the booking app, 2026-12-24; lib/rm10k.ts): ride_kind 'rm10k', the DEFE
// 5KM Run's sibling. A 10 km run for community members' eyes alone, featured as made, booked in the booking app; it
// gathers, has a breakfast stop held until staff show it (reveal_at 'infinity'), asks whether the race itself was entered
// on its official page, earns the Build Up 10K medal, and has no wallet pass.

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;
const MAP = "https://maps.app.goo.gl/csxRZ45CaBJQ7X1a9";
/** The first date as list_sessions gives it to a rider while its breakfast stop is held: the stop and the place blank,
 *  reveal_at "infinity" (timestamptz 'infinity' as JSON), the meeting point as it is. */
const HELD = {
  id: "2026-12-26-rm", session_date: "2026-12-26", day: "Saturday", status: "open", event_kind: "community", ride_kind: "rm10k", title: null, title_ar: null,
  open_to_all: false, paid_ride: false, needs_approval: false, hide_queue: true, price: null, capacity: 200, spots: 200, bike_slots: '{"_time":"05:30 - 06:00"}',
  location: null, meet_url: MAP, breakfast_name: null, breakfast_name_ar: null, breakfast_url: null, reveal_at: "infinity", description: null, route_slug: null,
};
/** The same date once staff tap Show now: reveal_at null, the row whole. */
const SHOWN = { ...HELD, location: "Jeddah Promenade", breakfast_name: "Eataly - Jeddah Vibes", breakfast_url: "https://www.google.com/maps/place/Eataly", reveal_at: null };
const NOW = Date.parse("2026-12-24T18:00:00Z");
const VENUE = { meetingPoint: "Meeting point", venueCircuit: "Jeddah Corniche Circuit", venueJyc: "Jeddah Yacht Club", venueProm: "Jeddah Promenade" };

describe("the kind", () => {
  it("is a community date of its own: members only, free, nobody approves it, no bike, 10 km", () => {
    expect(rideKind({ ride_kind: "rm10k", event_kind: "community" })).toBe("rm10k");
    const s = toSession(HELD)!;
    expect(s).toMatchObject({ kind: "rm10k", members: true, free: true, approval: false, collect: null, price: null, noCarbon: true });
    expect(isBu(s)).toBe(true);
    expect(isBu({ kind: "defe5k" })).toBe(false);
    expect(BU_KM).toBe(10);
    expect(rentsBikes("rm10k")).toBe(false);
    expect(isNonBike("rm10k")).toBe(true);
    expect(isNonBike(null, "2026-12-26-rm")).toBe(true);
    expect(needsBike({ kind: "rm10k" })).toBe(false);
    expect(kindById("2026-12-26-rm")).toBe("rm10k");
    expect(kindById("2026-12-26-rm-2")).toBe("rm10k");
    expect(ticketSession(HELD)).toMatchObject({ kind: "rm10k", bikes: false, free: true, approval: false });
    expect(infoDistance("rm10k", "{0} km")).toBe("10 km");
    expect(membersOnlyDate(s)).toBe(true);
    expect(infoWho(s, { all: "Everyone", members: "Community members", members18: "18", petromin: "", vlap: "", members17: "Community members, 17 and over" })).toBe("Community members, 17 and over");
    expect(infoWho(s, { all: "Everyone", members: "Community members", members18: "18", petromin: "", vlap: "" })).toBe("Community members");
  });
  it("is a date inside MicroMobility Experiences, after the DEFE run, with a drawing and the runner's mark", () => {
    expect(EVENT_OF.rm10k).toBe("community");
    expect(KIND_ORDER.indexOf("rm10k")).toBe(KIND_ORDER.indexOf("defe5k") + 1);
    expect(hasKindArt("rm10k")).toBe(true);
    expect(LM_KINDS).toContain("rm10k");
    expect(xpKindFor("rm10k")).toMatchObject({ slug: "build-up-race", card: "community", unit: null, nameKey: "buName", color: "#c54800" });
    expect(xpKindOf("build-up-race")?.kind).toBe("rm10k");
  });
  it("is named by Experiences' own field, in Arabic by its Arabic name", () => {
    const names = (l: "en" | "ar" | "fr" | "de") => kindNames(resolvePage(experiencesSchema, null, l).dates);
    expect(names("en").rm10k).toBe("Riyadh Marathon Build Up Race");
    expect(names("ar").rm10k).toBe("السباق التحضيري لماراثون الرياض");
    expect(names("fr").rm10k).toBe("Riyadh Marathon Build Up Race");
    expect(names("de").rm10k).toBe("Riyadh Marathon Build Up Race");
    expect(XP_FACT_KINDS.map((k) => k[0])).toContain("rm10k");
    for (const l of LOCALE_CODES) expect(XP_LIST_WORDS[l].rm10k, l).toBe(l === "ar" ? "التحضيري 10 كم" : "Build Up 10K");
    expect(xpListWords("en").short.rm10k).toBe("Build Up 10K");
  });
  it("says its Details in the booking app's words, with its meeting and first wave filled in", () => {
    const s = toSession(HELD)!;
    const d = resolvePage(experiencesSchema, null, "en").dates;
    const text = dateText(s, { aboutBu: d.aboutBu } as never, infoTimes(s, (x) => x));
    expect(text).toBe("A 10 km build-up race ahead of the Riyadh Marathon 2027, run together with the MicroMobility community. Meet at 05:30; the first wave starts at 06:00 and the last at 6:40 AM. The cut-off is 2 hours after the last wave. Register on the race’s official page too.");
    expect(serverL("fr")(d.aboutBu, "")).toContain("{gather}");
  });
});

describe("for community members' eyes alone", () => {
  it("is one of the members' kinds: nobody else is listed it anywhere", () => {
    expect(MEMBERS_EYES.has("rm10k")).toBe(true);
    const list = [{ kind: "saturday" }, { kind: "rm10k" }];
    expect(farmForMembers(list, false)).toEqual([{ kind: "saturday" }]); // Experiences, Events, the Club's rides, the reminders
    expect(farmForMembers(list, true)).toEqual(list);
    const k = xpKindFor("rm10k");
    expect(k).toMatchObject({ seen: "members", public: false });
    expect(xpSeenBy(k, { member: false, petromin: false })).toBe(false);
    expect(xpSeenBy(k, { member: false, petromin: true })).toBe(false);
    expect(xpSeenBy(k, { member: true, petromin: false })).toBe(true);
  });
  const build = (member: boolean) => buildXpSessions({
    sessions: [toSession(HELD)!], prices: [], facts: {}, locale: "en", now: "2026-12-24T21:00", nowMs: NOW, viewer: { member, petromin: false, vlap: false, held: new Map() },
    window: null, satLink: false, names: kindNames(resolvePage(experiencesSchema, null, "en").dates), enNames: kindNames(resolvePage(experiencesSchema, null, "en").dates), venue: VENUE, circuitMap: "https://dir.example.test/jcc",
  });
  it("the rebuilt Experiences list it, and its page, to a member alone; never a share preview", () => {
    expect(build(false)).toEqual([]);
    const [s] = build(true);
    expect(s).toMatchObject({ id: "2026-12-26-rm", kind: "rm10k", slug: "build-up-race", name: "Riyadh Marathon Build Up Race", gather: "05:30", start: "06:00", free: true, members: true, featured: true });
    expect(s.place).toMatchObject({ name: "Jeddah Promenade", map: MAP });
    expect(xpPublic(s)).toBe(false);
    expect(xpKindShown(resolveXp(build(false), "build-up-race")!, { member: false, petromin: false })).toBe(false);
    expect(xpKindShown(resolveXp(build(true), "build-up-race")!, { member: true, petromin: false })).toBe(true);
  });
  it("is featured as made, and staff can switch it off", () => {
    expect(FEATURE_OK).toContain("rm10k");
    expect(FEATURED_KINDS).toContain("rm10k");
    expect(toSession(HELD)!.featured).toBe(true);
    expect(featuredOf("rm10k", '{"_feat":0}')).toBe(false);
    const cards = (member: boolean) => eventCards(farmForMembers([toSession(HELD)!], member), { member, petromin: false });
    expect(featuredDates(cards(true))).toEqual([{ ev: "community", id: "2026-12-26-rm" }]);
    expect(featuredDates(cards(false))).toEqual([]);
  });
  it("is booked in the booking app: no steps here, its date handed over on the community card", () => {
    expect(xpKindFor("rm10k").here).toBe(false);
    expect(bookRun({ kind: "rm10k" })).toBe(false); // never this site's runner step
    expect(kindStep({ kind: "rm10k" })).toBeNull();
    const [s] = build(true);
    const act = xpDateAct(s, xpKindFor("rm10k"), { member: true, petromin: false }, (x) => `https://experiences.micromobility.sa/?ev=community&session=${x.id}`);
    expect(act).toEqual({ k: "book", href: "https://experiences.micromobility.sa/?ev=community&session=2026-12-26-rm", out: false });
  });
});

// The race's own large card, on Home and on Experiences alike: under the survey, above the T100 countdown (the user,
// 2026-12-24: "feature the build up race under the survey"; the booking app's _buLandHtml).
describe("its own large card on Home and on Experiences", () => {
  const names = (l: "en" | "ar") => kindNames(resolvePage(experiencesSchema, null, l).dates);
  const list = (rows: Record<string, unknown>[], o: Partial<XpBuildInput> = {}, member = true) => buildXpSessions({
    sessions: rows.map((r) => toSession(r)!), prices: [], facts: {}, locale: "en", now: "2026-12-24T21:00", nowMs: NOW, viewer: { member, petromin: false, vlap: false, held: new Map() },
    window: null, satLink: false, names: names("en"), enNames: names("en"), venue: VENUE, circuitMap: "https://dir.example.test/jcc", ...o,
  });
  const MINE = { member: true, petromin: false, vlap: false };
  const mine = (status: TicketRow["status"]) => ({ viewer: { ...MINE, held: new Map([[HELD.id, [{ status, approval: null, partner: null, sessionId: HELD.id } as TicketRow]]]) } });
  const card = (row: Record<string, unknown>, o: Partial<XpBuildInput> = {}, locale = "en") =>
    renderToStaticMarkup(createElement(BuildUpHome, { locale, s: buHomeDate(list([row], o), true)!, today: "2026-12-24" }));
  const words = (html: string) => html.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const cta = (html: string) => /class="buh-cta">([^<]*)</.exec(html)?.[1] ?? null;
  const said = (html: string) => { const m = /class="buh-st">([\s\S]*?)<\/span>/.exec(html); return m ? words(m[1]) : null; };

  it("says the soonest date featured, to a member alone; none once staff switch Featured off", () => {
    const two = [{ ...HELD, id: "2027-01-09-rm", session_date: "2027-01-09" }, HELD];
    expect(buHomeDate(list(two), true)?.id).toBe("2026-12-26-rm");
    expect(buHomeDate(list(two), false)).toBeNull();
    expect(buHomeDate(list([{ ...HELD, bike_slots: '{"_time":"05:30 - 06:00","_feat":0}' }, two[0]]), true)?.id).toBe("2027-01-09-rm");
    expect(buHomeDate(list([{ ...HELD, ride_kind: "defe5k", id: "2026-12-26-df" }]), true)).toBeNull();
    expect(buHomeDate([], true)).toBeNull();
  });
  it("is one link to the date's page, with who it is for, the day, the meeting time, the place and 10 km", () => {
    const html = card(HELD);
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain('href="/experiences/build-up-race/2026-12-26"');
    expect(words(html)).toBe("Community members, 17 and over Riyadh Marathon Build Up Race Sat 26 Dec · 5:30 AM Jeddah Promenade 10 km Book");
    // and in Arabic, its own name and words
    const ar = card(HELD, { locale: "ar", names: names("ar"), venue: { ...VENUE, venueProm: "بروميناد جدة" } }, "ar");
    expect(words(ar)).toContain("السباق التحضيري لماراثون الرياض");
    expect(words(ar)).toContain("أعضاء المجتمع ممن أتموا 17 عامًا");
    expect(words(ar)).toContain("10 كم");
  });
  it("has a button only while the date can be booked: Book, or Join waitlist; its state in a word otherwise", () => {
    const w = xpWords("en");
    expect([cta(card(HELD)), said(card(HELD))]).toEqual([w.book, null]);
    const few = card({ ...HELD, bike_slots: '{"_time":"05:30 - 06:00","_few":1}' });
    expect([cta(few), said(few)]).toEqual([w.book, w.status.few]);
    const wl = card({ ...HELD, status: "full" });
    expect([cta(wl), said(wl)]).toEqual(["Join waitlist", null]);
    const full = card({ ...HELD, status: "closed", cancelled_at: null, draft: false, opens_at: null, bike_slots: '{"_time":"05:30 - 06:00","_fbk":1}' });
    expect([cta(full), said(full)]).toEqual([null, w.status.full]);
    const soon = card(HELD, { window: { days: 1, at: "18:00" } });
    expect([cta(soon), said(soon)]).toEqual([null, w.status.notOpen]);
    // what the member holds comes first, whatever the date's own state
    for (const row of [HELD, { ...HELD, status: "full" }]) {
      expect([cta(card(row, mine("waiting"))), said(card(row, mine("waiting")))]).toEqual([null, w.held.booked]);
      expect([cta(card(row, mine("waitlist"))), said(card(row, mine("waitlist")))]).toEqual([null, w.held.waitlist]);
    }
    for (const html of [card(HELD), few, wl, full, soon]) expect(words(html)).not.toMatch(/\d+\s+(spots?|places?|left|going)/i); // never a count
  });
  it("its waitlist button never reads as already waiting, in any language", () => {
    for (const l of LOCALE_CODES) {
      const b = cta(card({ ...HELD, status: "full" }, {}, l));
      expect(b, l).toBeTruthy();
      expect(b, l).not.toBe(xpWords(l).held.waitlist);
    }
  });
  // Experiences drawn whole, as a signed-in member (or not) opens it, with a survey to answer and the T100 countdown on
  const SURVEY = homeData(readPublic({ id: 7, title: { en: "Rider survey 2026", ar: "" }, est_min: 3, est_member: 3, est_other: 3, n_member: 9, n_other: 9, closes_at: null, audience: "all", signed_out: true, card_after: true }),
    readMine({ ok: true, id: 7, state: "new", eligible: true, version: "other" }), true, null);
  const home = (rows: Record<string, unknown>[], o: Partial<XpBuildInput> = {}, member = true, at: { today: string; nowMs: number } = { today: "2026-12-24", nowMs: NOW }) => {
    const sessions = list(rows, o, member), held = o.viewer?.held ?? new Map();
    const xp = { locale: "en", ...at, viewer: { ...MINE, member, held, signedIn: true }, names: names("en"), sessions, mine: null, own: xpOwnNext(sessions, [], held, names("en"), `${at.today}T09:00`), weekly: [], season: null };
    return renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "en", messages: {} } as never, createElement(XpAppHome, { xp: xp as unknown as XpPage, title: "Experiences",
      extras: { firstName: "Sara", t100: { at: Date.parse("2027-04-23T03:00:00Z"), now: NOW, open: false }, t100Href: null, merch: null, survey: SURVEY } })));
  };
  const comingUp = (html: string) => [...html.matchAll(/<a class="xh-d [^>]*data-session="([^"]*)"/g)].map((m) => m[1]);
  const rowsOf = (html: string) => [...html.matchAll(/<a class="xh-x [^>]*data-kind="([^"]*)"[\s\S]*?<\/a>/g)].map((m) => `${m[1]}: ${words(m[0])}`);
  const second = { ...HELD, id: "2027-01-09-rm", session_date: "2027-01-09" };
  const yoga = { ...HELD, id: "2026-12-27-yg", session_date: "2026-12-27", ride_kind: "yoga", open_to_all: true, reveal_at: null };

  it("on Experiences: under the survey and above the T100 countdown, its date in no list", () => {
    const html = home([HELD, yoga]);
    const at = ["svh-card", 'class="buh"', 'class="t1h"', 'class="xh-cols'].map((c) => html.indexOf(c));
    expect(at.every((x) => x > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(html.match(/data-buildup-card/g)).toHaveLength(1);
    expect(comingUp(html)).toEqual(["2026-12-27-yg"]);
    expect(rowsOf(html).map((r) => r.split(":")[0])).toEqual(["yoga"]);
    // its "i" opens the race page's Details (XpFoldOpen.tsx)
    expect(html).toContain('href="/experiences/build-up-race#about" aria-label="Details · Riyadh Marathon Build Up Race"');
  });
  it("a second date of it stays in Coming up and the rows", () => {
    const html = home([HELD, yoga, second]);
    expect(html).toContain('data-session="2026-12-26-rm" data-buildup-card="open"');
    expect(comingUp(html)).toEqual(["2026-12-27-yg", "2027-01-09-rm"]);
    expect(rowsOf(html).find((r) => r.startsWith("rm10k:"))).toContain("Sat 9 Jan");
  });
  it("Featured off: no card, its date back in Coming up and the rows", () => {
    const html = home([{ ...HELD, bike_slots: '{"_time":"05:30 - 06:00","_feat":0}' }, yoga]);
    expect(html).not.toContain("data-buildup-card");
    expect(comingUp(html)).toEqual(["2026-12-26-rm", "2026-12-27-yg"]);
    expect(rowsOf(html).map((r) => r.split(":")[0])).toEqual(["rm10k", "yoga"]);
  });
  it("booked: Your next booking says the meeting time, as the card does", () => {
    const html = home([HELD, yoga], mine("waiting"));
    expect(words(/<a class="xh-next"[\s\S]*?<\/a>/.exec(html)![0])).toMatch(/^Your next booking Riyadh Marathon Build Up Race Sat 26 Dec · 5:30 AM /);
    expect([cta(html), said(html)]).toEqual([null, "Booked"]);
    expect(comingUp(html)).toEqual(["2026-12-27-yg"]);
  });
  it("booked: Your next booking says where and when the bib is collected, until that closes", () => {
    const next = (html: string) => words(/<a class="xh-next"[\s\S]*?<\/a>/.exec(html)![0]);
    expect(next(home([HELD, yoga], mine("waiting")))).toMatch(/ Bib and kit collection Tomorrow · Fri 25 Dec · 2–10 PM Race Village, Jeddah Promenade$/);
    const at = (iso: string) => next(home([HELD, yoga], mine("waiting"), true, { today: iso.slice(0, 10), nowMs: Date.parse(iso) }));
    expect(at("2026-12-25T21:59:00+03:00")).toContain("Bib and kit collection Today · Fri 25 Dec · 2–10 PM");
    expect(at("2026-12-25T22:00:00+03:00")).not.toContain("Bib and kit");
    // another ride booked says nothing of it
    const other = { viewer: { ...MINE, held: new Map([[yoga.id, [{ status: "waiting", approval: null, partner: null, sessionId: yoga.id } as TicketRow]]]) } };
    expect(next(home([HELD, yoga], other))).not.toContain("Bib and kit");
  });
  it("nothing of it on Experiences for anyone else", () => {
    const html = home([HELD, yoga], {}, false);
    expect(html).not.toContain("data-buildup-card");
    expect(html).not.toContain("Build Up Race");
  });
  it("draws the race's own course, the one its page wears, never turned round for Arabic", () => {
    const css = (p: string) => readFileSync(fileURLToPath(new URL(`../../components/${p}`, import.meta.url)), "utf8");
    const kind = css("experiences/kind-art.css"), own = css("rm10k/buildup-home.css");
    // its large card is the course over the heat; its rows wear the countdown posts, as every kind's drawing (2026-12-30)
    expect(kind).toMatch(/--art2-rmb:url\("[^"]*"\) right bottom\/auto 100% no-repeat,linear-gradient\(to bottom,#B3200F,#C43A08\);/);
    expect(own).toContain("background: var(--buh-heat);");
    for (const v of ["--rt-rmb", "--rt-rmb-n"]) {
      const line = new RegExp(`${v}:url\\("[^"]*"\\);`).exec(kind)?.[0];
      expect(line, v).toContain("M76 138l-2 54"); // the organiser's course, from its start
      expect(own, v).toContain(line);
    }
    expect(css("xp/xp-app.css")).toContain('html[dir="rtl"] .xa-k.ev-rm10k .xa-hero-art { transform: none; }');
    expect(own).not.toMatch(/\.buh-art[^{]*\{[^}]*scaleX/);
  });
});

describe("when and where", () => {
  it("gathers, as Run for Her: the meeting, then the first wave; late is counted from the meeting", () => {
    expect(toSession(HELD)).toMatchObject({ gather: true, times: ["05:30", "06:00"] });
    const t = ticketSession(HELD)!;
    expect(t).toMatchObject({ gathers: true, times: ["05:30", "06:00"] });
    expect(infoTimes(toSession(HELD)!, (x) => x)).toEqual({ gather: "05:30", start: "06:00", end: "", collect: "" });
    expect(lateFrom(t)).toBe(Date.parse("2026-12-26T02:30:00Z"));
    expect(comingMoments(t)).toEqual({ go: Date.parse("2026-12-26T02:30:00Z"), st: Date.parse("2026-12-26T03:00:00Z") });
  });
  it("is at Jeddah Promenade, named or not, never the circuit; its map is its meeting point's", () => {
    for (const row of [HELD, SHOWN]) {
      const t = ticketSession(row)!;
      expect(venueOf(t)).toEqual({ kind: "prom" });
      expect(venueText(venueOf(t), TICKET.en)).toBe("Jeddah Promenade");
      expect(venueText(venueOf(t), TICKET.ar)).toBe("بروميناد جدة");
      expect(venueText(venueOf(t), { meetingPoint: "", venueCircuit: "", venueJyc: "" })).toBe(BU_VENUE);
      expect(meetsAt(t)).toBe(true);
      expect(placeLink(t, "https://dir.example.test/jcc")).toBe(MAP);
      expect(icsPlace(t)).toBe(MAP);
      expect(infoPlace(toSession(row)!, VENUE, "https://dir.example.test/jcc")).toEqual({ name: "Jeddah Promenade", map: MAP });
    }
    // without its map: searched by name, and no circuit's directions in its Details
    const bare = { ...HELD, meet_url: null };
    expect(placeLink(ticketSession(bare)!, "https://dir.example.test/jcc")).toBe("https://www.google.com/maps/search/?api=1&query=Jeddah%20Promenade");
    expect(icsPlace(ticketSession(bare)!)).toBe("Jeddah Promenade");
    expect(infoPlace(toSession(bare)!, VENUE, "https://dir.example.test/jcc")).toEqual({ name: "Jeddah Promenade", map: null });
    expect(BU_MAP_URL).toBe(MAP);
  });
});

describe("the breakfast stop, held until staff show it (reveal_at 'infinity')", () => {
  it("a time that is no time reads as none", () => {
    expect(toSession(HELD)!.revealAt).toBeNull();
    expect(ticketSession(HELD)!.revealAt).toBeNull();
    for (const v of ["infinity", "-infinity", "soon", "", 0]) {
      expect(toSession({ ...HELD, reveal_at: v })!.revealAt, String(v)).toBeNull();
      expect(ticketSession({ ...HELD, reveal_at: v })!.revealAt, String(v)).toBeNull();
    }
    // and one that reached a page unparsed is not held, and says no time
    expect(spotHeld({ revealAt: "infinity", location: null, breakfast: null }, NOW)).toBe(false);
    expect(meetHeld({ kind: "rm10k", revealAt: "infinity", meetUrl: null, location: null, breakfast: null }, NOW)).toBe(false);
    expect(revealWhen("infinity", "en", "2026-12-24", { today: "Today", tomorrow: "Tomorrow" })).toBe("");
    expect(revealWhen("infinity", "ar", "2026-12-24", { today: "اليوم", tomorrow: "غدًا" })).toBe("");
  });
  it("held: nothing about breakfast, and no announced-at line, on Experiences, the ticket, its calendar file", () => {
    const s = toSession(HELD)!, t = ticketSession(HELD)!;
    expect(hasBreakfast("rm10k")).toBe(true);
    expect(spotHeld(s, NOW)).toBe(false);
    expect(spotHeld(t, NOW)).toBe(false);
    expect(infoBreakfast(s, "en")).toBeNull();
    expect(breakfastFor(t, "en")).toBeNull();
    const ics = icsFor(t, "Riyadh Marathon Build Up Race - Saturday", icsPlace(t), new Date(NOW), { id: "q1" });
    expect(ics).not.toMatch(/Breakfast|announced|Invalid/i);
    expect(ics).toContain(`LOCATION:${MAP}`);
    expect(ics).toContain("DTSTART:20261226T023000Z"); // the meeting, 5:30 AM in Jeddah
  });
  it("shown by staff (reveal_at null): Breakfast at its name, as Run for Her's", () => {
    const s = toSession(SHOWN)!, t = ticketSession(SHOWN)!;
    expect(s.revealAt).toBeNull();
    expect(infoBreakfast(s, "en")).toBe("Eataly - Jeddah Vibes");
    expect(breakfastFor(t, "en")).toEqual({ name: "Eataly - Jeddah Vibes", url: "https://www.google.com/maps/place/Eataly", offer: null });
    expect(breakfastFor({ ...t, bfOff: true }, "en")).toBeNull(); // for members only, to someone who is not one
    // a real time ahead still says when, as on the Saturday ride
    const timed = ticketSession({ ...HELD, reveal_at: "2026-12-26T04:00:00Z" })!;
    expect(spotHeld(timed, NOW)).toBe(true);
    expect(revealWhen(timed.revealAt, "en", "2026-12-24", { today: "Today", tomorrow: "Tomorrow" })).toBe("Saturday · 26 Dec 2026 · 7 AM");
  });
});

describe("the race registration question", () => {
  const row = (o: Record<string, unknown> = {}) => ({ id: "q1", session_id: "2026-12-26-rm", session_date: "2026-12-26", status: "waiting", customer_id: "c1", race_reg: null, ...o });
  const sessions = new Map([["2026-12-26-rm", { kind: "rm10k" as const }]]);
  it("is asked of a place on the race until Yes, as the DEFE run's", () => {
    expect(isRaceRegKind({ kind: "rm10k" })).toBe(true);
    expect(pendingRaceRegs([row()], sessions, "2026-12-24", "c1")).toEqual([{ entryId: "q1", sessionId: "2026-12-26-rm", date: "2026-12-26", answer: null }]);
    expect(pendingRaceRegs([row({ race_reg: "no" })], sessions, "2026-12-24", "c1")[0].answer).toBe("no");
    expect(pendingRaceRegs([row({ race_reg: "yes" })], sessions, "2026-12-24", "c1")).toEqual([]);
    expect(pendingRaceRegs([row()], sessions, "2026-12-27", "c1")).toEqual([]);
    expect(raceRegAsked({ status: "waiting", date: "2026-12-26" }, { kind: "rm10k" }, "2026-12-24")).toBe(true);
    expect(raceRegAsked({ status: "done", date: "2026-12-26" }, { kind: "rm10k" }, "2026-12-26")).toBe(false);
  });
  it("says it in the race's words, with no discount code", () => {
    const en = buRegText(TICKET.en);
    expect(en).toEqual({
      q: "Have you registered for the race on its official page?",
      sub: "The race itself is entered on its official registration page. Your booking here is your place with the MicroMobility group.",
      noNote: "Register on the official page to take part in the race. It is free.",
      code: "",
      link: "Register for the race",
      yesNote: "You told us you registered for the race on its official page.",
    });
    expect(buRegText(TICKET.ar)).toMatchObject({ q: "هل سجّلت في السباق عبر صفحته الرسمية؟", code: "", link: "التسجيل في السباق" });
    for (const l of LOCALE_CODES) {
      const t = buRegText(serverLocalize(TICKET, l));
      expect(t.code, l).toBe("");
      for (const v of [t.q, t.sub, t.noNote, t.link, t.yesNote]) {
        expect(v.trim().length, l).toBeGreaterThan(0);
        expect(v, l).not.toContain(DEFE_RACE_CODE);
      }
      if (l !== "en") expect(t.q, l).not.toBe(en.q);
    }
  });
  it("links the race's official page, and only pages the site knows", () => {
    expect(BU_RACE_URL).toBe("https://in.njuko.com/riyadh-marathon-build-up-race---jeddah1796654514941?currentPage=select-competition");
    expect(BU_RACE_URL).not.toMatch(/fbclid|utm_/);
    expect(raceRegUrl("rm10k")).toBe(BU_RACE_URL);
    expect(raceRegUrl("defe5k")).toBe(DEFE_RACE_URL);
    expect(raceRegUrl("ktri")).toBe(KTRI_REG_URL);
    expect(raceRegUrl("t100r")).toBe(T100_REG_URL);
    expect(raceRegLink(BU_RACE_URL)).toBe(BU_RACE_URL);
    expect(raceRegLink(KTRI_REG_URL)).toBe(KTRI_REG_URL);
    expect(raceRegLink(T100_REG_URL)).toBe(T100_REG_URL);
    for (const u of [undefined, null, "", "https://evil.example.test/", `${BU_RACE_URL}&x=1`]) expect(raceRegLink(u), String(u)).toBe(DEFE_RACE_URL);
  });
});

describe("its ticket (My Account)", () => {
  const s = ticketSession(HELD)!;
  const base = { id: "q1abcdef", session_id: s.id, session_date: s.date, session_day: "Saturday", status: "waiting", queue_num: 4, price: 0, paid: false, type_preference: "None", name: "Sara Haddad", run_km: 10, race_reg: null as string | null };
  const card = (o: Record<string, unknown> = {}, sess = s, ar = false, more: { past?: boolean; today?: string } = {}) => {
    const rows: TicketRow[] = [ticketRow({ ...base, ...o })!];
    return renderToStaticMarkup(createElement(TicketCard, {
      locale: ar ? "ar" : "en", today: "2026-12-24", rows, session: sess, name: ar ? "السباق التحضيري لماراثون الرياض" : "Riyadh Marathon Build Up Race", cue: ticketCue(rows, sess, null), t: ar ? TICKET.ar : TICKET.en,
      gather: "Gathering", start: "Start", typeName: (x: string) => x,
      links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: placeLink(sess, "https://dir.example.test/jcc") },
      now: NOW, balance: 500, wallet: { bookingId: "q1abcdef", groupIds: ["q1abcdef"] }, ...more,
    })).replace(/^(<link [^>]*>)+/, "");
  };
  it("keeps the runner's 10 km", () => {
    expect(ticketRow(base)!.runKm).toBe(10);
    expect(ticketRow({ ...base, run_km: 7 })!.runKm).toBeNull();
    expect(ticketRow({ ...base, run_km: 5 })!.runKm).toBe(5);
  });
  it("is a run's ticket in the race's look: runner number, 10 km, Jeddah Promenade, the bib and the kit, and the race", () => {
    const html = card();
    expect(html).toMatch(/^<article class="tk-card ev-rm10k/);
    expect(html).toContain("Runner number");
    expect(html).toContain('<span class="tk-type tk-km">10 km</span>');
    expect(html).toContain('<span class="tk-venue">Jeddah Promenade</span>');
    // where and when the bib is collected (the user, 2026-12-25), its map beside it
    const bib = /<div class="bu-bib">([\s\S]*?)<\/div>/.exec(html)![1];
    expect(bib.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<a [\s\S]*/, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()).toMatch(/^Bib and kit collection Tomorrow · Fri 25 Dec · 2–10 PM Race Village, Jeddah Promenade$/);
    expect(bib).toContain(`<a class="bu-bib-map" href="${MAP}" target="_blank" rel="noopener">Map</a>`);
    expect(html).toContain('<span class="tk-defe-k">Race</span><span class="tk-defe-v">Jeddah Promenade · Sat 26 Dec · waves from 6:00 to 6:40 AM</span>');
    expect(html).toContain("Gathering 5:30 AM · Start 6 AM");
    expect(html).not.toMatch(/>Edit<|>Move to another date</);
    expect(html).not.toMatch(/bike|ride\b/i);
  });
  it("has no wallet pass, and says nothing of the held breakfast stop", () => {
    const html = card();
    expect(html).not.toMatch(/tk-wal\b|Wallet/);
    expect(html).not.toMatch(/Breakfast|announced|Invalid Date|Eataly/i);
    // the same ticket of a circuit night does offer the pass: the check above is the kind's
    const jcc = ticketSession({ id: "2026-12-26", session_date: "2026-12-26", status: "open", event_kind: "regular", ride_kind: null, bike_slots: '{"_time":"21:00 - 23:00"}' })!;
    expect(card({ session_id: jcc.id, type_preference: "Road", price: 75, run_km: null }, jcc)).toMatch(/tk-wal\b/);
  });
  it("shows the breakfast stop once staff show it", () => {
    const html = card({}, ticketSession(SHOWN)!);
    expect(html).toContain("Eataly - Jeddah Vibes");
    expect(html).not.toMatch(/announced|Invalid Date/);
    // checked in, so done: still on the race day's card, no longer on a later day's, and never while it is held
    const done = { status: "done", checked_in_at: "2026-12-26T02:40:00Z" };
    expect(card(done, ticketSession(SHOWN)!, false, { past: true, today: s.date })).toContain("Eataly - Jeddah Vibes");
    expect(card(done, ticketSession(SHOWN)!, false, { past: true, today: "2026-12-27" })).not.toContain("Eataly");
    expect(card(done, s, false, { past: true, today: s.date })).not.toMatch(/Eataly|Breakfast/);
  });
  it("keeps a line of the answer: Yes with Change, No with the way to the official page and no code; unanswered, the pop-up asks", () => {
    const yes = card({ race_reg: "yes" });
    expect(yes).toContain("You told us you registered for the race on its official page.");
    expect(yes).toContain(">Change<");
    const no = card({ race_reg: "no" });
    expect(no).toContain("Have you registered for the race on its official page?");
    expect(no).toContain("Register on the official page to take part in the race. It is free.");
    expect(no).toContain(`<a class="tk-rr-link" href="${BU_RACE_URL.replace(/&/g, "&amp;")}" target="_blank" rel="noopener">Register for the race</a>`);
    expect(no).not.toContain(DEFE_RACE_CODE);
    expect(no).not.toMatch(/discount/i);
    expect(card()).not.toContain("tk-rr");
  });
  it("says it in Arabic", () => {
    const html = card({ race_reg: "yes" }, s, true);
    expect(html).toContain("بروميناد جدة");
    expect(html).toContain('<span class="bu-bib-k">استلام رقم السباق والعُدّة</span>');
    expect(html).toContain("<b>غدًا</b> · <bdi>الجمعة 25 ديسمبر</bdi> · <bdi>2\u00a0م - 10\u00a0م</bdi>");
    expect(html).toContain("<span>قرية السباق، بروميناد جدة</span>");
    expect(html).toContain("سبق أن أكّدت تسجيلك في السباق عبر صفحته الرسمية.");
  });
});

describe("where and when its bib is collected", () => {
  it("is a place, a date and hours, with a label, in every language", () => {
    for (const l of LOCALE_CODES) {
      const t = serverLocalize(TICKET, l), parts = buKitParts(t.buKitTxt);
      expect(t.buKitLabel.trim(), l).toBeTruthy();
      expect(parts.length, `${l}: ${t.buKitTxt}`).toBe(3);
      expect(parts[1], l).toContain("25");
      expect(parts[2], l).toMatch(/\d/);
      if (l !== "en") expect(t.buKitLabel, l).not.toBe("Bib and kit collection");
    }
  });
});

describe("its rating", () => {
  it("is a run's: by its kind, and by its id when the session did not load; never the bike question", () => {
    expect(isRun("rm10k")).toBe(true);
    expect(isRun(null, "2026-12-26-rm")).toBe(true);
    expect(isRun(undefined, "2026-12-26-rm-2")).toBe(true);
    expect(isRun(null, "2026-12-26-rmx")).toBe(false);
    expect(isRun(null, "2026-12-26")).toBe(false);
    expect(rideWord("rm10k", "2026-12-26-rm")).toBe("run");
    expect(rideWord(null, "2026-12-26-rm")).toBe("run");
    expect(formOf("rm10k")).toBe("rental");
    expect(ratingNoBike(false, ticketSession(HELD), "2026-12-26-rm")).toBe(true);
    expect(ratingNoBike(false, null, "2026-12-26-rm")).toBe(true);
  });
});

describe("the Build Up 10K badge (rm_buildup)", () => {
  const empty: BadgeData = { catalog: [], weeks: null, seasons: [], mine: [] };
  const rows = (status: string, id = "2026-12-26-rm") => recordRows([{ id: "q1", session_id: id, session_date: "2026-12-26", status, paid: false, queue_num: 1, type_preference: "None", run_km: 10 }]);
  const ses = new Map<string, RecordSession>([["2026-12-26-rm", { kind: "rm10k", freeRide: true, approval: false }]]);
  const today = "2026-12-27";
  it("is earned by finishing the race (done), by the session's kind, and by its id when the session did not load", () => {
    expect(badgeList(rows("done"), ses, empty, today, null).find((x) => x.slug === "rm_buildup")).toMatchObject({ on: true, icon: "rm10k", color: "orange" });
    expect(badgeList(rows("done"), new Map(), empty, today, null).find((x) => x.slug === "rm_buildup")).toMatchObject({ on: true });
    // a session of the kind whose id carries no mark
    const odd = new Map<string, RecordSession>([["2026-12-26-x", { kind: "rm10k", freeRide: true, approval: false }]]);
    expect(badgeList(rows("done", "2026-12-26-x"), odd, empty, today, null).find((x) => x.slug === "rm_buildup")?.on).toBe(true);
  });
  it("stays hidden until then, and is never earned on another run", () => {
    expect(HELD_ONLY.has("rm_buildup")).toBe(true);
    for (const status of ["waiting", "waitlist", "active", "noshow"]) expect(badgeList(rows(status), ses, empty, today, null).map((x) => x.slug), status).not.toContain("rm_buildup");
    const df = new Map<string, RecordSession>([["2026-12-26-df", { kind: "defe5k", freeRide: true, approval: false }]]);
    const got = badgeList(rows("done", "2026-12-26-df"), df, empty, today, null).map((x) => x.slug);
    expect(got).toContain("defe_5k");
    expect(got).not.toContain("rm_buildup");
    expect(badgeList(rows("done"), ses, empty, today, null).map((x) => x.slug)).not.toContain("defe_5k");
    // the catalogue's row (orange, held only) changes nothing
    const catalog = [{ slug: "rm_buildup", icon: "rm10k", color: "orange", system: true, auto: true, held_only: true }];
    expect(badgeList(rows("waiting"), ses, { ...empty, catalog }, today, null).map((x) => x.slug)).not.toContain("rm_buildup");
    expect(badgeList(rows("done"), ses, { ...empty, catalog }, today, null).find((x) => x.slug === "rm_buildup")).toMatchObject({ on: true, icon: "rm10k" });
  });
  it("is drawn as the finisher stamp: the race's name round an orange ring, 10K over FINISHER", () => {
    expect(BADGE_SYS.rm_buildup).toEqual(["rm10k", "orange"]);
    const html = renderToStaticMarkup(createElement(Medal, { icon: "rm10k", color: "orange" }));
    for (const c of ["bdg-race", "bdg-stamp", ">10K</text>", "RIYADH MARATHON BUILD UP RACE", ">FINISHER</text>", "#ff5e00", "#33312f"]) expect(html, c).toContain(c);
    expect(html).not.toContain("linearGradient");
  });
  it("is celebrated once, within three days of the race", () => {
    expect(CHEER_ORDER).toContain("rm_buildup");
    const days = eventDays(rows("done"), ses, new Map());
    expect(days.rm_buildup).toBe("2026-12-26");
    expect(eventDays(rows("done"), new Map(), new Map()).rm_buildup).toBe("2026-12-26"); // by its id
    expect(eventDays(rows("active"), ses, new Map()).rm_buildup).toBeUndefined();
    const items = badgeList(rows("done"), ses, empty, today, null);
    const list = cheersOf(items, days, () => buBadge(serverL("en")), () => "");
    expect(list.find((x) => x.slug === "rm_buildup")).toMatchObject({ kind: "event", at: "2026-12-26", icon: "rm10k", name: "Build Up 10K" });
    const mem = new Map<string, string>();
    const store = { get: (k: string) => mem.get(k) ?? null, set: (k: string, v: string) => { mem.set(k, v); return true; } };
    const at = Date.parse("2026-12-26T09:00:00Z");
    expect(pickCheer(list, { who: "a", store, rode: null, filled: false, pulse: false, now: at })?.slug).toBe("rm_buildup");
    expect(pickCheer(list, { who: "a", store, rode: null, filled: false, pulse: false, now: at })).toBeNull(); // once on a device
    expect(pickCheer(list, { who: "b", store, rode: null, filled: false, pulse: false, now: at + BDG_FRESH_MS + 864e5 })).toBeNull(); // no longer new
  });
  it("is worded by the server alone, in the booking app's words, to one who holds it", () => {
    expect(buBadge(serverL("en"))).toEqual(["Build Up 10K", "Finish the Riyadh Marathon Build Up Race.", "For everyone who ran the 10 km Riyadh Marathon build-up race in Jeddah with the MicroMobility community."]);
    expect(buBadge(serverL("ar"))).toEqual(["التحضيري 10 كم", "إكمال السباق التحضيري لماراثون الرياض.", "لكل من ركض السباق التحضيري لماراثون الرياض (10 كم) في جدة مع مجتمع مايكروموبيليتي."]);
    expect(buBadge(serverL("fr"))[1]).toBe("Terminer la Riyadh Marathon Build Up Race."); // the booking app's own French
    for (const l of LOCALE_CODES) for (const v of buBadge(serverL(l))) expect(v.trim().length, l).toBeGreaterThan(0);
    expect((RECORD.en.names as Record<string, unknown>).rm_buildup).toBeUndefined();
    expect((RECORD.ar.names as Record<string, unknown>).rm_buildup).toBeUndefined();
  });
});
