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
import { XP_LIST_WORDS, xpListWords } from "@/components/xp/XpList.words";
import { alulaBadge, stayWords, villaWords } from "@/content/alula-words";
import { experiencesSchema } from "@/content/pages/experiences";
import { XP_FACT_KINDS } from "@/content/pages/xp";
import { serverL } from "@/i18n/dicts";
import { LOCALE_CODES } from "@/i18n/locales";
import { AL_NIGHTS, AL_VENUE, alHold, alStay, isAl, stayAhead, stayText } from "../alula";
import { CHEER_ORDER, cheersOf, eventDays } from "../badge-cheer";
import { isNonBike } from "../bike-kinds";
import { needsBike } from "../booking";
import { kindStep } from "../booking-kinds";
import { resolvePage } from "../content";
import { EVENT_OF, dateText, eventCards, featuredDates, infoPrice, infoTimes, infoWho, membersOnlyDate, rentsBikes } from "../event-info";
import { farmForMembers, MEMBERS_EYES } from "../farm";
import { hasKindArt, KIND_ORDER } from "../kind-theme";
import { LM_KINDS } from "../landmarks";
import { isRun, rideWord } from "../rating";
import { BADGE_SYS, HELD_ONLY, badgeList, recordRows, type BadgeData, type RecordSession } from "../ride-record";
import { FEATURE_OK, FEATURED_KINDS, featuredOf, kindNames, rideKind, sessionName, toSession, upcoming } from "../rides";
import { SG_KINDS, genderChip, genderText } from "../session-gender";
import { codeReady, hasBreakfast, icsFor, icsPlace, isRaceRegKind, kindById, placeLink, rideEndsAt, rowTime, ticketCue, ticketGroups, ticketRow, ticketSession, venueOf, venueText, type TicketRow } from "../tickets";
import { xpKindFor, xpKindOf, xpSeenBy } from "../xp/kinds";
import { xpDateAct } from "../xp/kind-view";
import { buildXpSessions, xpKindShown, resolveXp, xpPublic, xpTime } from "../xp/session";
import { xpWhen } from "../xp/when";

// The AlUla Trail Race Trip (the booking app, 2026-12-28; lib/alula.ts): ride_kind 'alula'. Two nights in villas at AlUla
// for the AlUla Trail Race, for community members' eyes alone, featured as made, each booking approved by staff and then
// paid by bank transfer, the men's villas and the women's villas two sessions, booked in the booking app. A stay, not a
// time of day: its check-in and its check-out wherever a time would be said. Its badge is alula_trip.

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;
/** The two dates as supabase/checks/alula-trip-sessions-2027-01-21.sql makes them, opened by staff with a price. */
const MEN = {
  id: "2027-01-21-al", session_date: "2027-01-21", day: "Thursday", status: "open", event_kind: "community", ride_kind: "alula", title: null, title_ar: null,
  open_to_all: false, paid_ride: true, needs_approval: true, hide_queue: true, price: 1200, capacity: 20, spots: 20, bike_slots: '{"_time":"15:00 - 15:00","_out":"2027-01-23"}',
  location: "AlUla", meet_url: null, gender_only: "male", description: null, route_slug: null,
};
const WOMEN = { ...MEN, id: "2027-01-21-al-2", gender_only: "female" };
const NOW = Date.parse("2027-01-10T18:00:00Z");
const VENUE = { meetingPoint: "Meeting point", venueCircuit: "Jeddah Corniche Circuit", venueJyc: "Jeddah Yacht Club" };
const NAMES = kindNames(resolvePage(experiencesSchema, null, "en").dates);

describe("the kind", () => {
  it("is a community date of its own: members only, staff approve it, paid at its own price, no bike", () => {
    expect(rideKind(MEN)).toBe("alula");
    expect(isAl({ kind: "alula" })).toBe(true);
    expect(isAl({ kind: "paint" })).toBe(false);
    const s = toSession(MEN)!;
    expect(s).toMatchObject({ kind: "alula", members: true, free: false, approval: true, price: 1200, collect: null, gather: false, gender: "male", location: "AlUla" });
    expect(toSession(WOMEN)!.gender).toBe("female");
    expect(rentsBikes("alula")).toBe(false);
    expect(needsBike({ kind: "alula" })).toBe(false);
    expect(isNonBike("alula")).toBe(true);
    expect(isNonBike(null, "2027-01-21-al")).toBe(true); // by its id, when the session did not load
    expect(isNonBike(null, "2027-01-21-al-2")).toBe(true);
    expect(kindById("2027-01-21-al")).toBe("alula");
    expect(kindById("2027-01-21-al-2")).toBe("alula");
    expect(isRun("alula", "2027-01-21-al")).toBe(false); // a trip, not a run
    expect(rideWord("alula", "2027-01-21-al")).toBe("session");
    expect(hasBreakfast("alula")).toBe(false);
    expect(membersOnlyDate(s)).toBe(true);
    expect(infoWho(s, { all: "Everyone", members: "Community members only", members18: "", petromin: "", vlap: "" })).toBe("Community members only");
  });
  it("a row that is no alula row still reads as it did: a kind the list does not know is the Saturday ride", () => {
    expect(rideKind({ ...MEN, ride_kind: "alula2" })).toBe("saturday");
    expect(rideKind({ ...MEN, event_kind: "regular" })).toBe("jcc");
  });
  it("is a date inside MicroMobility Experiences, with a drawing, its place in the lists, and a flag for its mark", () => {
    expect(EVENT_OF.alula).toBe("community");
    expect(KIND_ORDER).toContain("alula");
    expect(KIND_ORDER.indexOf("alula")).toBe(KIND_ORDER.indexOf("paint") + 1);
    expect(hasKindArt("alula")).toBe(true);
    expect(LM_KINDS).toContain("alula");
    expect(XP_FACT_KINDS.map((k) => k[0])).toContain("alula");
    const css = (f: string) => readFileSync(fileURLToPath(new URL(`../../components/${f}`, import.meta.url)), "utf8");
    // the look "Sandstone": the drawing and the motif, and the kind's colours wherever a kind is drawn
    expect(css("experiences/kind-art.css")).toMatch(/--art2-alu:url\("data:image\/svg\+xml,[^"]*%238A4A22[^"]*"\)/);
    expect(css("experiences/kind-art.css")).toContain("--motif2-alu:linear-gradient(to right,#E9C79C,#B9713F 60%,#8A4A22)");
    expect(css("experiences/experiences.css")).toMatch(/\.ev-alula \{ --k-tint:var\(--k-alu-tint\); --k-ink:var\(--k-alu-ink\); --k-art:var\(--art2-alu\)/);
    expect(css("xp/xp-app.css")).toMatch(/\.xa-k\.ev-alula \{[^}]*--k-art: var\(--art2-alu\)/);
    expect(css("xp/xp-home.css")).toMatch(/\.xh \.ev-alula \{[^}]*--k-art: var\(--art2-alu\)/);
    expect(css("booking/booking.css")).toContain("--k-alu: #8A4A22; --k-alu-tint: #F7E9D8; --k-alu-ink: #8A4A22;");
    expect(css("booking/booking.css")).toMatch(/\.tk-card\.tk-card\.tk-card\.ev-alula \{/);
    for (const f of ["experiences/KindArt.tsx", "experiences/BookIcons.tsx"]) expect(css(f), f).toMatch(/alula: "flag"/);
  });
  it("is named by Experiences' own field, in Arabic by its Arabic name, and shortly on its chip", () => {
    expect(NAMES.alula).toBe("AlUla Trail Race Trip");
    expect(kindNames(resolvePage(experiencesSchema, null, "ar").dates).alula).toBe("رحلة سباق درب العلا");
    expect(kindNames(resolvePage(experiencesSchema, null, "fr").dates).alula).toBe("Voyage AlUla Trail Race"); // the booking app's own French
    for (const l of LOCALE_CODES) expect(kindNames(resolvePage(experiencesSchema, null, l).dates).alula.trim().length, l).toBeGreaterThan(0);
    expect(sessionName(toSession(MEN)!, NAMES, NAMES, false, false)).toBe("AlUla Trail Race Trip");
    expect(xpListWords("en").short.alula).toBe("AlUla");
    expect(xpListWords("ar").short.alula).toBe("العلا");
    for (const l of LOCALE_CODES) expect(XP_LIST_WORDS[l].alula.trim().length, l).toBeGreaterThan(0);
    // no emoji and no dash in its English or Arabic name
    for (const n of [NAMES.alula, kindNames(resolvePage(experiencesSchema, null, "ar").dates).alula]) expect(n).not.toMatch(/[-\u2010-\u2015]|\p{Extended_Pictographic}/u);
  });
  it("says its Details in the booking app's words", () => {
    const d = resolvePage(experiencesSchema, null, "en").dates as unknown as Record<string, string>;
    const s = toSession(MEN)!;
    const text = dateText(s, { aboutAl: d.aboutAl } as never, infoTimes(s, (x) => x));
    expect(text).toBe("Two nights in AlUla with the MicroMobility community for the AlUla Trail Race. Men and women stay in separate villas, and our team assigns yours. Your place is confirmed once our team approves it and receives your bank transfer. You register for the race itself on its official page, as the last step.");
    expect(xpKindFor("alula").aboutKey).toBe("dates.aboutAl");
    for (const l of LOCALE_CODES) expect((resolvePage(experiencesSchema, null, l).dates as unknown as Record<string, string>).aboutAl.trim().length, l).toBeGreaterThan(40);
  });
  it("says its price per person, and Free only on a date staff left unpaid", () => {
    const t = { free: "Free", seat: null, from: "from SAR 57.5", athlete: "SAR 1,200 · per person" };
    expect(infoPrice(toSession(MEN)!, t)).toBe("SAR 1,200 · per person");
    expect(xpKindFor("alula").unit).toBe("person");
    // as the two dates are first made: no price and not a paid ride (the booking app's _isFreeRide)
    const unset = toSession({ ...MEN, paid_ride: false, price: 0 })!;
    expect(unset).toMatchObject({ free: true, price: null });
  });
});

describe("a stay, not a time of day", () => {
  it("checks in on the session's date and out on the row's own day, else two nights later", () => {
    expect(AL_NIGHTS).toBe(2);
    expect(alStay("2027-01-21", '{"_time":"15:00 - 15:00","_out":"2027-01-23"}')).toEqual({ in: "2027-01-21", out: "2027-01-23" });
    expect(alStay("2027-01-21", { _out: "2027-01-25" })).toEqual({ in: "2027-01-21", out: "2027-01-25" });
    // none, one that is no day, and one not after the check-in: two nights
    for (const v of [null, undefined, "", "not json", "{}", '{"_out":"soon"}', '{"_out":"2027-01-21"}', '{"_out":"2027-01-20"}', { _out: 20270123 }]) expect(alStay("2027-01-21", v), String(v)).toEqual({ in: "2027-01-21", out: "2027-01-23" });
    expect(alStay("2027-01-30", null).out).toBe("2027-02-01"); // over a month's end
    expect(alStay("2027-12-31", null).out).toBe("2028-01-02");
  });
  it("the session has no times, whatever its row's _time: its stay instead", () => {
    const s = toSession(MEN)!;
    expect(s.times).toBeNull();
    expect(s.stay).toEqual({ in: "2027-01-21", out: "2027-01-23" });
    const t = ticketSession(MEN)!;
    expect(t.times).toBeNull();
    expect(t.stay).toEqual({ in: "2027-01-21", out: "2027-01-23" });
    expect(t).toMatchObject({ kind: "alula", approval: true, published: false, bikes: false, gathers: false, gender: "male", location: "AlUla" });
    // no other kind has one
    expect(toSession({ ...MEN, ride_kind: "paint" })!.stay).toBeUndefined();
    expect(toSession({ ...MEN, ride_kind: "paint" })!.times).toEqual(["15:00", "15:00"]);
    expect(ticketSession({ ...MEN, ride_kind: "paint" })!.stay).toBeUndefined();
  });
  it("is said as the booking app says it: Check-in 21 Jan · Check-out 23 Jan", () => {
    const day = (l: string) => (iso: string) => new Intl.DateTimeFormat(l === "en" ? "en-GB" : l, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
    expect(stayText({ in: "2027-01-21", out: "2027-01-23" }, stayWords(serverL("en")), day("en"))).toBe("Check-in 21 Jan · Check-out 23 Jan");
    expect(stayWords(serverL("ar"))).toEqual({ checkIn: "تسجيل الوصول", checkOut: "تسجيل المغادرة" });
    expect(stayWords(serverL("fr"))).toEqual({ checkIn: "Arrivée", checkOut: "Départ" }); // the booking app's own French
    for (const l of LOCALE_CODES) { const w = stayWords(serverL(l)); expect(w.checkIn.trim() && w.checkOut.trim(), l).toBeTruthy(); expect(w.checkIn, l).not.toBe(w.checkOut); }
  });
  it("stays on the lists through its check-in day, and its booking ahead until its check-out", () => {
    const s = toSession(MEN)!;
    expect(upcoming([s], "2027-01-21T23:30").map((x) => x.id)).toEqual(["2027-01-21-al"]);
    expect(upcoming([s], "2027-01-22T00:10")).toEqual([]); // no booking once the stay has begun
    expect(stayAhead(s.stay!, "2027-01-23")).toBe(true);
    expect(stayAhead(s.stay!, "2027-01-24")).toBe(false);
    // its ticket is over at the end of the check-out day, in Riyadh
    expect(rideEndsAt(ticketSession(MEN)!)).toBe(Date.parse("2027-01-24T00:00:00+03:00"));
    const row = (o: Record<string, unknown> = {}) => ({ id: "q1", session_id: "2027-01-21-al", session_date: "2027-01-21", status: "waiting", approval: "approved", price: 1200, paid: true, ...o });
    for (const today of ["2027-01-10", "2027-01-21", "2027-01-22", "2027-01-23"]) expect(ticketGroups([row()], today).map((g) => g.sessionId), today).toEqual(["2027-01-21-al"]);
    expect(ticketGroups([row()], "2027-01-24")).toEqual([]);
    expect(ticketGroups([row({ status: "done" })], "2027-01-22")).toEqual([]); // closed out: no longer ahead
    // any other kind's booking leaves the tickets when its day has gone, as before
    expect(ticketGroups([row({ session_id: "2027-01-21-tp" })], "2027-01-22")).toEqual([]);
    expect(ticketGroups([row({ session_id: "2027-01-21-tp", status: "active" })], "2027-01-22").length).toBe(1);
    expect(ticketGroups([row({ session_id: "2027-01-21-tp", status: "active" })], "2027-01-23")).toEqual([]);
  });
});

describe("for community members' eyes alone", () => {
  it("is one of the members' kinds: nobody else is listed it anywhere", () => {
    expect(MEMBERS_EYES.has("alula")).toBe(true);
    const list = [{ kind: "saturday" }, { kind: "alula" }];
    expect(farmForMembers(list, false)).toEqual([{ kind: "saturday" }]);
    expect(farmForMembers(list, true)).toEqual(list);
    const k = xpKindFor("alula");
    expect(k).toMatchObject({ slug: "alula-trip", seen: "members", public: false, card: "community", nameKey: "alName" });
    expect(xpKindOf("alula-trip")?.kind).toBe("alula");
    expect(xpSeenBy(k, { member: false, petromin: false })).toBe(false);
    expect(xpSeenBy(k, { member: false, petromin: true })).toBe(false);
    expect(xpSeenBy(k, { member: true, petromin: false })).toBe(true);
  });
  const build = (member: boolean, locale = "en") => buildXpSessions({
    sessions: [toSession(MEN)!, toSession(WOMEN)!], prices: [], facts: {}, locale, now: "2027-01-10T21:00", nowMs: NOW, viewer: { member, petromin: false, vlap: false, held: new Map() },
    window: null, satLink: false, names: NAMES, enNames: NAMES, venue: VENUE, circuitMap: "https://dir.example.test/jcc", stay: stayWords(serverL(locale)),
  });
  it("the rebuilt Experiences list its two dates, and its page, to a member alone; never a share preview", () => {
    expect(build(false)).toEqual([]);
    const [m, w] = build(true);
    expect(m).toMatchObject({ id: "2027-01-21-al", kind: "alula", slug: "alula-trip", name: "AlUla Trail Race Trip", dateSlug: "2027-01-21", start: null, end: null, minutes: null, free: false, priceFrom: 1200, unit: "person", from: false, members: true, approval: true, featured: true, gender: "male" });
    expect(w).toMatchObject({ id: "2027-01-21-al-2", dateSlug: "2027-01-21-2", href: "/experiences/alula-trip/2027-01-21-2", gender: "female" });
    expect(m.place).toMatchObject({ name: "AlUla" });
    expect(xpPublic(m)).toBe(false);
    expect(xpKindShown(resolveXp(build(false), "alula-trip")!, { member: false, petromin: false })).toBe(false);
    expect(xpKindShown(resolveXp(build(true), "alula-trip")!, { member: true, petromin: false })).toBe(true);
  });
  it("its card says the stay in place of a time of day, in the page's language", () => {
    const [m] = build(true);
    expect(m.stay).toEqual({ in: "2027-01-21", out: "2027-01-23", text: "Check-in 21 Jan · Check-out 23 Jan" });
    expect(xpTime(m, "en")).toBe("Check-in 21 Jan · Check-out 23 Jan");
    expect(xpWhen(m, "en", "2027-01-10", { today: "Today", tomorrow: "Tomorrow" })).toBe("Thu 21 Jan - Sat 23 Jan"); // the booking app's _hxWhen
    const [ar] = build(true, "ar");
    expect(ar.stay!.text).toMatch(/^تسجيل الوصول .+ · تسجيل المغادرة .+$/);
    expect(xpTime(ar, "ar")).toBe(ar.stay!.text);
    // English words when a caller hands none in
    const bare = buildXpSessions({ sessions: [toSession(MEN)!], prices: [], facts: {}, locale: "en", now: "2027-01-10T21:00", nowMs: NOW, viewer: { member: true, petromin: false, vlap: false, held: new Map() }, window: null, satLink: false, names: NAMES, enNames: NAMES, venue: VENUE, circuitMap: "" });
    expect(bare[0].stay!.text).toBe("Check-in 21 Jan · Check-out 23 Jan");
  });
  it("is featured as made, and staff can switch it off", () => {
    expect(FEATURE_OK).toContain("alula");
    expect(FEATURED_KINDS).toContain("alula");
    expect(toSession(MEN)!.featured).toBe(true);
    expect(featuredOf("alula", '{"_feat":0}')).toBe(false);
    const cards = (member: boolean) => eventCards(farmForMembers([toSession(MEN)!], member), { member, petromin: false });
    expect(featuredDates(cards(true))).toEqual([{ ev: "community", id: "2027-01-21-al" }]);
    expect(featuredDates(cards(false))).toEqual([]);
  });
  it("is booked in the booking app: no steps here, its date handed over on the community card", () => {
    expect(xpKindFor("alula").here).toBe(false);
    expect(kindStep({ kind: "alula" })).toBeNull();
    expect(isRaceRegKind({ kind: "alula" })).toBe(false); // the race question is the booking app's, which knows who is not racing
    const [m] = build(true);
    const act = xpDateAct(m, xpKindFor("alula"), { member: true, petromin: false }, (x) => `https://experiences.micromobility.sa/?ev=community&session=${x.id}`);
    expect(act).toEqual({ k: "book", href: "https://experiences.micromobility.sa/?ev=community&session=2027-01-21-al", out: false });
  });
});

describe("the men's villas and the women's villas", () => {
  it("are two dates, each with its chip, as the pool's", () => {
    expect(SG_KINDS.has("alula")).toBe(true);
    const w = genderText(serverL("en"));
    expect(genderChip(toSession(MEN)!, w)).toEqual({ cls: "male", label: "Men only" });
    expect(genderChip(toSession(WOMEN)!, w)).toEqual({ cls: "female", label: "Women only" });
    expect(genderChip(ticketSession(WOMEN)!, w)).toEqual({ cls: "female", label: "Women only" });
  });
  it("are named in the booking app's words", () => {
    expect(villaWords(serverL("en"))).toEqual({ k: "Villa", male: "Men’s villas", female: "Women’s villas" });
    expect(villaWords(serverL("ar"))).toEqual({ k: "الفيلا", male: "فلل الرجال", female: "فلل النساء" });
    for (const l of LOCALE_CODES) for (const v of Object.values(villaWords(serverL(l)))) expect(v.trim().length, l).toBeGreaterThan(0);
  });
});

describe("where", () => {
  it("is at AlUla, named or not, never the circuit and never a meeting point", () => {
    const t = ticketSession(MEN)!;
    expect(venueText(venueOf(t), VENUE)).toBe("AlUla");
    const bare = ticketSession({ ...MEN, location: null })!;
    expect(AL_VENUE).toBe("AlUla");
    expect(venueText(venueOf(bare), VENUE)).toBe("AlUla");
    expect(icsPlace(bare)).toBe("AlUla");
    expect(placeLink(bare, "https://dir.example.test/jcc")).toBe("https://www.google.com/maps/search/?api=1&query=AlUla");
    // with a map on its row it is still named by its place; the button opens that map
    const mapped = ticketSession({ ...MEN, meet_url: "https://maps.app.goo.gl/example" })!;
    expect(venueText(venueOf(mapped), VENUE)).toBe("AlUla");
    expect(placeLink(mapped, "https://dir.example.test/jcc")).toBe("https://maps.app.goo.gl/example");
  });
  it("is said in the page's language, as Jeddah and KAUST Urban Beach are, a map search still as staff wrote it", () => {
    const t = ticketSession(MEN)!;
    expect(venueText(venueOf(t), TICKET.ar)).toBe("العلا");
    expect(venueText(venueOf(t), TICKET.en)).toBe("AlUla");
    const at = (kind: string) => venueText(venueOf({ kind, approval: false, meetUrl: null, location: null }), TICKET.ar);
    expect([at("t100r"), at("ktri")]).toEqual(["جدة", "الشاطئ الحضري في كاوست"]);
    for (const other of ["constructor", "Red Mug Caffe"]) expect(venueText({ kind: "text", text: other }, TICKET.ar)).toBe(other);
  });
  it("is whole days in the calendar, the last one the day of check-out, told the morning before", () => {
    const ics = icsFor(ticketSession({ ...MEN, hide_queue: false })!, "AlUla Trail Race Trip", "AlUla");
    expect(ics).toContain("DTSTART;VALUE=DATE:20270121");
    expect(ics).toContain("DTEND;VALUE=DATE:20270124"); // the day after the last one, as the format asks
    expect(ics).toContain("TRIGGER:-PT4H");
  });
});

describe("its ticket (My Account)", () => {
  const closed = ticketSession(MEN)!; // the list not out yet
  const out = ticketSession({ ...MEN, hide_queue: false })!; // staff published the list
  const base = { id: "q1abcdef", session_id: closed.id, session_date: closed.date, session_day: "Thursday", status: "waiting", queue_num: 4, price: 1200, paid: false, type_preference: "None", name: "Sara Haddad", approval: "pending" as string | null };
  const rowsOf = (o: Record<string, unknown> = {}): TicketRow[] => [ticketRow({ ...base, ...o })!];
  const card = (o: Record<string, unknown> = {}, sess = closed, ar = false, more: { past?: boolean; today?: string; stay?: string | null } = {}) => {
    const rows = rowsOf(o);
    return renderToStaticMarkup(createElement(TicketCard, {
      locale: ar ? "ar" : "en", today: "2027-01-10", rows, session: sess, name: ar ? "رحلة سباق درب العلا" : "AlUla Trail Race Trip", cue: ticketCue(rows, sess, null), t: ar ? TICKET.ar : TICKET.en,
      gather: "Gathering", start: "Start", typeName: (x: string) => x, stay: ar ? "تسجيل الوصول 21 يناير · تسجيل المغادرة 23 يناير" : "Check-in 21 Jan · Check-out 23 Jan",
      links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: placeLink(sess, "https://dir.example.test/jcc") },
      now: NOW, balance: 500, wallet: { bookingId: "q1abcdef", groupIds: ["q1abcdef"] }, ...more,
    })).replace(/^(<link [^>]*>)+/, "");
  };
  /** The Total row's words. */
  const total = (html: string) => /<div class="tk-total">[\s\S]*?<\/div>/.exec(html)?.[0].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() ?? "";
  it("wears the trip's look and says the stay, the place and whose villas, never a time of day or a bike", () => {
    const html = card();
    expect(html).toMatch(/^<article class="tk-card ev-alula/);
    expect(html).toContain('<bdi class="tk-seg">Check-in 21 Jan · Check-out 23 Jan</bdi>');
    expect(html).toContain('<span class="tk-venue">AlUla</span>');
    expect(html).toContain('<span class="sg-chip sg-male">Men only</span>');
    expect(html).not.toMatch(/3 PM|15:00/);
    expect(html).not.toMatch(/bike|helmet|ride\b/i);
    expect(html).not.toMatch(/Queue number|#4/); // a ride staff approve shows no order
    expect(card({}, ticketSession(WOMEN)!)).toContain('<span class="sg-chip sg-female">Women only</span>');
    expect(rowTime(closed, (x) => x)).toBe(""); // its row's time is the stay, which the page hands in
  });
  it("waits on staff's approval first, as every ride they approve", () => {
    expect(ticketCue(rowsOf(), closed, null)).toBe("underReview");
    expect(ticketCue(rowsOf(), out, null)).toBe("pending");
    expect(codeReady(rowsOf(), out)).toBe(false);
    expect(alHold(rowsOf(), out)).toBe(false);
    const html = card({}, out);
    expect(html).toContain("Awaiting approval");
    expect(html).not.toMatch(/Payment needed|tk-al-pay/);
  });
  it("approved is not yet confirmed: no code until staff confirm the transfer, which is made in the booking app", () => {
    const rows = rowsOf({ approval: "approved" });
    expect(alHold(rows, out)).toBe(true);
    expect(alHold(rows, closed)).toBe(false); // before the list is out nobody is told a verdict
    expect(codeReady(rows, out)).toBe(false);
    expect(ticketCue(rows, out, null)).toBeNull(); // never "Your place is confirmed"
    const html = card({ approval: "approved" }, out);
    expect(html).toContain('<p class="tk-label">Payment needed</p>');
    expect(html).toContain("Your code appears here once your place is confirmed.");
    expect(html).toContain('<a class="tk-al-pay" href="https://book.example.test/?tab=bookings">Pay by bank transfer</a>');
    expect(html).not.toMatch(/Awaiting approval|tk-ok\b|<svg[^>]*class="qr/);
    expect(total(html)).toMatch(/^Total .*SAR 1200 Pending$/); // its price, and that the money is still to come
    expect(html).not.toMatch(/tk-wal\b|Wallet/);
    // a waitlisted place owes nothing
    expect(alHold(rowsOf({ approval: "approved", status: "waitlist" }), out)).toBe(false);
    // the hold is the trip's alone
    expect(alHold(rows, { ...out, kind: "farm" })).toBe(false);
  });
  it("paid: confirmed, with its code, and still no wallet pass", () => {
    const rows = rowsOf({ approval: "approved", paid: true });
    expect(alHold(rows, out)).toBe(false);
    expect(codeReady(rows, out)).toBe(true);
    expect(ticketCue(rows, out, null)).toBe("confirmed");
    const html = card({ approval: "approved", paid: true }, out);
    expect(html).toMatch(/^<article class="tk-card ev-alula tk-live/);
    expect(html).toContain("tk-ok");
    expect(html).not.toMatch(/Payment needed|tk-al-pay|Awaiting approval/);
    expect(total(html)).toMatch(/^Total .*SAR 1200 Paid$/);
    expect(html).toMatch(/>Get directions<|>Directions</); // AlUla is a place, not a meeting point
    expect(html).not.toContain("Meeting point");
    expect(html).not.toMatch(/tk-wal\b|Wallet/);
  });
  it("says the stay in Arabic, in its own direction", () => {
    const html = card({}, closed, true);
    expect(html).toContain('<bdi class="tk-seg">تسجيل الوصول 21 يناير · تسجيل المغادرة 23 يناير</bdi>');
    expect(html).toContain("للرجال فقط");
  });
  it("without the stay handed in, says its day alone", () => {
    const html = card({}, closed, false, { stay: null });
    expect(html).not.toMatch(/Check-in|3 PM/);
    expect(html).toContain("21 Jan 2027");
  });
});

describe("the AlUla Trail Race Trip badge (alula_trip)", () => {
  const empty: BadgeData = { catalog: [], weeks: null, seasons: [], mine: [] };
  const rows = (status: string, id = "2027-01-21-al") => recordRows([{ id: "q1", session_id: id, session_date: "2027-01-21", status, paid: true, queue_num: 1, type_preference: "None" }]);
  const ses = new Map<string, RecordSession>([["2027-01-21-al", { kind: "alula", freeRide: false, approval: true }]]);
  const today = "2027-01-24";
  it("is earned by a place checked in or finished on the trip, by the session's kind, and by its id when the session did not load", () => {
    for (const status of ["active", "done"]) {
      expect(badgeList(rows(status), ses, empty, today, null).find((x) => x.slug === "alula_trip"), status).toMatchObject({ on: true, icon: "alula", color: "alula" });
      expect(badgeList(rows(status), new Map(), empty, today, null).find((x) => x.slug === "alula_trip"), status).toMatchObject({ on: true });
      expect(badgeList(rows(status, "2027-01-21-al-2"), new Map(), empty, today, null).find((x) => x.slug === "alula_trip"), status).toMatchObject({ on: true }); // the women's villas
    }
    const odd = new Map<string, RecordSession>([["2027-01-21-x", { kind: "alula", freeRide: false, approval: true }]]);
    expect(badgeList(rows("done", "2027-01-21-x"), odd, empty, today, null).find((x) => x.slug === "alula_trip")?.on).toBe(true);
  });
  it("stays hidden until then, and is never earned on another session", () => {
    expect(HELD_ONLY.has("alula_trip")).toBe(true);
    for (const status of ["waiting", "waitlist", "noshow"]) expect(badgeList(rows(status), ses, empty, today, null).map((x) => x.slug), status).not.toContain("alula_trip");
    const tp = new Map<string, RecordSession>([["2027-01-21-tp", { kind: "paint", freeRide: false, approval: false }]]);
    const got = badgeList(rows("done", "2027-01-21-tp"), tp, empty, today, null).map((x) => x.slug);
    expect(got).toContain("tee_painting");
    expect(got).not.toContain("alula_trip");
    expect(badgeList(rows("done"), ses, empty, today, null).map((x) => x.slug)).not.toContain("tee_painting");
  });
  it("is drawn as Elephant Rock under the sun, on its own medal: sand into clay into rock", () => {
    expect(BADGE_SYS.alula_trip).toEqual(["alula", "alula"]);
    const html = renderToStaticMarkup(createElement(Medal, { icon: "alula", color: "alula" }));
    for (const c of ["bdg-sp", "#f3ddbc", "#b9713f", "#6e3a1a", "M3 20.5V11c0-3.6 2.7-6 6.3-6h6.2", '<circle cx="19" cy="4" r="1.7"']) expect(html, c).toContain(c);
    const css = readFileSync(fileURLToPath(new URL("../../components/account/account.css", import.meta.url)), "utf8");
    expect(css).toContain(".mr-badge.sp-alula { --sp1: #f3ddbc; --sp2: #b9713f; --sp3: #6e3a1a; }");
  });
  it("is celebrated once, on the day of the check-in", () => {
    expect(CHEER_ORDER).toContain("alula_trip");
    const days = eventDays(rows("active"), ses, new Map());
    expect(days.alula_trip).toBe("2027-01-21");
    expect(eventDays(rows("done"), new Map(), new Map()).alula_trip).toBe("2027-01-21"); // by its id
    expect(eventDays(rows("waiting"), ses, new Map()).alula_trip).toBeUndefined();
    const list = cheersOf(badgeList(rows("done"), ses, empty, today, null), days, () => alulaBadge(serverL("en")), () => "");
    expect(list.find((x) => x.slug === "alula_trip")).toMatchObject({ kind: "event", at: "2027-01-21", icon: "alula", color: "alula", name: "AlUla Trail Race Trip" });
  });
  it("is worded by the server alone, in the booking app's words, to one who holds it", () => {
    expect(alulaBadge(serverL("en"))).toEqual(["AlUla Trail Race Trip", "Go on the AlUla Trail Race Trip.", "For joining the MicroMobility trip to the AlUla Trail Race. Given once our team checks you in."]);
    expect(alulaBadge(serverL("ar"))).toEqual(["رحلة سباق درب العلا", "المشاركة في رحلة سباق درب العلا.", "لمشاركتك في رحلة مايكروموبيليتي إلى سباق درب العلا. تُمنح بعد أن يسجّل فريقنا حضورك."]);
    expect(alulaBadge(serverL("fr"))[1]).toBe("Participez au voyage AlUla Trail Race."); // the booking app's own French
    for (const l of LOCALE_CODES) for (const v of alulaBadge(serverL(l))) expect(v.trim().length, l).toBeGreaterThan(0);
    expect((RECORD.en.names as Record<string, unknown>).alula_trip).toBeUndefined();
    expect((RECORD.ar.names as Record<string, unknown>).alula_trip).toBeUndefined();
  });
});
