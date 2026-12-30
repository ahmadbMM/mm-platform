import { describe, expect, it } from "vitest";
import { ticketPlusWords } from "@/components/booking/TicketPlus.words";
import { LOCALES } from "@/i18n/locales";
import { newsRows, newsSaid, placeNews } from "../booking-news";
import { publicSeason } from "../season";
import { askMinutes, comeTimes, stillComing } from "../still-coming";
import { alsoTypes, atVenue, bringList, freeN, gatherAt, groupFacts, hereView, mayReturn, newSeats, placesOf, rideSaid, richPlace, sendRows, setAside, splitable, ticketAnswer, ticketAsk, typeOpen, typesOut, wlNone } from "../ticket-plus";
import { cancelledGroups, icsAlarms, icsFor, icsPin, ticketRow, ticketSession, type TicketRow, type TicketSession } from "../tickets";
import { xpNextAfter, xpOnAgain } from "../xp/home";
import type { XpSession } from "../xp/session";

// The ticket and My Bookings since the enhancements of 2026-12-25 (lib/ticket-plus.ts, lib/booking-news.ts, lib/still-coming.ts):
// each rule, and that a booking read from a database without the new columns stands as it did.
const DAY = "2027-01-06", at = (t: string, d = DAY) => Date.parse(`${d}T${t}:00+03:00`);
const S = (o: object = {}, slots: object = {}) => ticketSession({ id: "s1", session_date: DAY, day: "Wednesday", status: "open", ride_kind: null, event_kind: "regular", needs_approval: false, open_to_all: true, paid_ride: true, hide_queue: false, required_tag_id: null, cancelled_at: null, ride_status: null, gender_only: null, bike_slots: { _time: "20:00-22:00", ...slots }, ...o }) as TicketSession;
const B = (o: object = {}) => ticketRow({ id: "b-1", session_id: "s1", session_date: DAY, name: "Sara Khalid", status: "waiting", queue_num: 12, type_preference: "Hybrid", price: 57.5, paid: false, height: 168,
  promoted_at: null, wl_told_at: null, wl_also: null, here_at: null, come_time: null, bike_problem: null, coming_at: null, ...o }) as TicketRow;
const OLD = (o: object = {}) => ticketRow({ id: "b-1", session_id: "s1", session_date: DAY, name: "Sara Khalid", status: "waitlist", type_preference: "Hybrid", price: 57.5, ...o }) as TicketRow;
const w = ticketPlusWords("en");

describe("the waitlist", () => {
  it("says no place opened once staff close it or the night is over, never while a place is on offer or on a ride called off", () => {
    const wl = [B({ status: "waitlist" })];
    expect(wlNone(wl, S(), at("19:00"))).toBe(false);
    expect(wlNone(wl, S({ wl_closed_at: "2027-01-06T10:00:00Z" }), at("19:00"))).toBe(true);
    expect(wlNone(wl, S({ wl_closed_at: "2027-01-06T10:00:00Z" }), at("19:00"), true)).toBe(false);
    expect(wlNone(wl, S(), at("23:59", "2027-01-07"))).toBe(true);
    expect(wlNone([...wl, B()], S(), at("23:59", "2027-01-07"))).toBe(false);
    expect(wlNone(wl, S({ ride_status: "cancelled" }), at("23:59", "2027-01-07"))).toBe(false);
  });
  it("offers I'm here on the night alone, and only where the database keeps it", () => {
    const r = [B({ status: "waitlist" })];
    expect(hereView(r, S(), at("12:00"))).toBeNull();
    expect(hereView(r, S(), at("20:10"))).toEqual({ state: "ask", id: "b-1" });
    expect(hereView([B({ status: "waitlist", here_at: "2027-01-06T17:00:00Z" })], S(), at("20:10"))?.state).toBe("here");
    expect(hereView([B({ promoted_at: "2027-01-06T17:05:00Z", here_at: "2027-01-06T17:00:00Z" })], S(), at("20:10"))?.state).toBe("go");
    expect(hereView([OLD()], S(), at("20:10"))).toBeNull();
    expect(hereView(r, S(), at("21:30"))).toBeNull();
  });
  it("offers another type never the rider's own, never one not counted, and to a paid booking none that costs more", () => {
    const T = [{ type: "Hybrid", left: 0, price: 57.5 }, { type: "Road", left: 2, price: 75 }, { type: "Mountain", left: 0, price: 57.5 }, { type: "Gravel", price: 60 }];
    expect(alsoTypes("Hybrid", T, null)).toEqual([{ type: "Road", free: true, price: 75 }, { type: "Mountain", free: false, price: 57.5 }]);
    expect(alsoTypes("Hybrid", T, { price: 57.5 }).map((x) => x.type)).toEqual(["Mountain"]);
    expect(alsoTypes("Any", T, null)).toEqual([]);
  });
  it("knows near from far, allowing for what the phone is unsure of", () => {
    expect(atVenue({ lat: 21.6, lng: 39.1, accuracy: 10 }, "21.6,39.1")).toBe(true);
    expect(atVenue({ lat: 21.65, lng: 39.1, accuracy: 10 }, "21.6,39.1")).toBe(false);
  });
});

describe("Still coming?", () => {
  it("is asked three hours before, or the evening before a ride at dawn, or as staff set the kind", () => {
    expect(askMinutes("jcc", at("19:45"))).toBe(180);
    expect(askMinutes("saturday", at("06:00"))).toBe(1080);
    expect(askMinutes("jcc", at("19:45"), { jcc: 60 })).toBe(60);
    const s = S(), go = [B()];
    expect(stillComing(go, s, at("15:00"))).toBeNull();
    expect(stillComing(go, s, at("18:30"))).toMatchObject({ ask: true, ok: false });
  });
  it("gives a circuit night's times until the last staff take, none gone by, and none on another kind", () => {
    const t = comeTimes(S(), at("18:00"));
    expect(t.length).toBeGreaterThan(1);
    expect(t.length).toBeLessThanOrEqual(5);
    expect(t.at(-1)! <= "21:45").toBe(true);
    expect(comeTimes(S(), at("20:20")).every((x) => at(x) >= at("20:20"))).toBe(true);
    expect(comeTimes(S({ ride_kind: "yoga", event_kind: "community" }), at("18:00"))).toEqual([]);
  });
});

describe("the ride and its place", () => {
  it("says what staff said of the day, and a group's distance, pace and gathering", () => {
    expect(rideSaid(S({ ride_status: "on" }), DAY, at("12:00"), w)).toBe("On tonight");
    expect(rideSaid(S({ ride_status: "on" }), "2027-01-04", at("12:00", "2027-01-04"), w)).toBe("On as planned");
    expect(rideSaid(S({ ride_status: "moved" }), DAY, at("12:00"), w)).toBe("Start moved");
    expect(rideSaid(S(), DAY, at("12:00"), w)).toBe("");
    const sat = S({ ride_kind: "saturday", event_kind: "community", needs_approval: true }, { _time: "06:00-06:30", _lvl: { beg: { p: 20, gather: "Gate 3" } } });
    const facts = groupFacts(sat, "beg", { names: { beg: "Beginners" }, pace: "About {0} km/h", km: (n) => `${n} km` }, { beg: 20 }).join(" · ");
    expect(facts).toContain("20 km");
    expect(facts).toContain("About 20 km/h");
    const r = B({ approval: "approved", ride_group: "beg" });
    expect(gatherAt([r], sat, at("20:00", "2027-01-05"), false, "waiting")).toEqual([{ group: "beg", text: "Gate 3" }]);
    expect(gatherAt([r], sat, at("10:00", "2027-01-04"), false, "waiting")).toEqual([]);
  });
  it("reads the places staff wrote up, https links alone", () => {
    const p = placesOf({ ok: true, rows: [{ id: "p1", name: "Lawn", lat: 21.6, lng: 39.1, url: "http://x", photo: "javascript:1", ticks: ["toilets", "bar"] }, { id: "p2" }] });
    expect([...p.keys()]).toEqual(["p1"]);
    expect(p.get("p1")).toMatchObject({ pin: "21.6,39.1", photo: "", ticks: ["toilets"] });
    expect(richPlace(p.get("p1"))).toBe(true);
    expect(richPlace(placesOf({ ok: true, rows: [{ id: "p3", name: "Gate", lat: 1, lng: 1 }] }).get("p3"))).toBe(false);
    expect(placesOf({ ok: false }).size).toBe(0);
  });
  it("lists what to bring: the date's own ticks first, a rider's own bike's apart, and paying only where there is something to pay", () => {
    const s = { kind: "jcc", bikes: true, free: false, approval: false };
    expect(bringList(s, { jcc: ["water", "lights", "pay"] }, null, true)).toEqual({ all: ["water", "pay"], own: ["lights"] });
    expect(bringList({ ...s, bring: ["snack"] }, { jcc: ["water"] }, null).all).toEqual(["snack"]);
    expect(bringList({ ...s, bring: [] }, { jcc: ["water"] }, null).all).toEqual([]);
    expect(bringList(s, { jcc: ["pay"] }, [B({ paid: true })]).all).toEqual([]);
    expect(bringList(s, {}, null)).toEqual({ all: [], own: [] });
  });
  it("names a bike set aside", () => {
    expect(setAside(B({ reserved: true, assigned_bike_id: "k1" }), S(), "Bike 42", w)).toBe("Set aside for you: bike 42");
    expect(setAside(B({ reserved: true }), S(), null, w)).toBe("A bike is set aside for you");
    expect(setAside(B(), S(), null, w)).toBe("");
  });
});

describe("a bike type that ran out tonight (2026-12-30)", () => {
  const s = S({ closed_types: ["Hybrid"] });
  it("is said on the night to a rider still to come on a type staff closed, once for each type", () => {
    expect(typesOut([B()], s, DAY, at("18:00"))).toEqual(["Hybrid"]);
    expect(typesOut([B(), B({ id: "b-2" }), B({ id: "b-3", type_preference: "Road" })], s, DAY, at("18:00"))).toEqual(["Hybrid"]);
    expect(typesOut([B()], S(), DAY, at("18:00"))).toEqual([]);
    expect(typesOut([B()], S({ closed_types: [] }), DAY, at("18:00"))).toEqual([]);
  });
  it("is never said before the day, once it is over or called off, on another kind, nor to a rider waiting, checked in or with a bike set aside", () => {
    expect(typesOut([B()], s, "2027-01-05", at("18:00", "2027-01-05"))).toEqual([]);
    expect(typesOut([B()], s, DAY, at("23:59", "2027-01-07"))).toEqual([]);
    expect(typesOut([B()], S({ closed_types: ["Hybrid"], ride_status: "cancelled" }), DAY, at("18:00"))).toEqual([]);
    expect(typesOut([B()], S({ closed_types: ["Hybrid"], ride_kind: "saturday", event_kind: "community" }), DAY, at("05:00"))).toEqual([]);
    for (const o of [{ status: "waitlist" }, { status: "active" }, { status: "done" }, { reserved: true }, { assigned_bike_id: "k1" }]) expect(typesOut([B(o)], s, DAY, at("18:00")), JSON.stringify(o)).toEqual([]);
  });
  it("offers another type only while one of ours is open with a place", () => {
    const all = ["Road", "Hybrid", "Mountain", "Kids", "Own"];
    expect(typeOpen(all, ["Hybrid"], [])).toBe(true);
    expect(typeOpen(all, ["Hybrid"], [{ type: "Road", left: 0 }, { type: "Mountain", left: 1 }])).toBe(true);
    expect(typeOpen(all, ["Hybrid"], [{ type: "Road", left: 0 }, { type: "Mountain", left: 0 }])).toBe(false);
    expect(typeOpen(all, ["Hybrid", "Road", "Mountain"], [])).toBe(false);
  });
});

describe("a party", () => {
  const two = [B(), B({ id: "b-2", name: "Omar Khalid", queue_num: 13 })];
  it("splits on a night alone, and sends every ticket but the account's own", () => {
    expect(splitable(two, S())).toBe(true);
    expect(splitable([two[0]], S())).toBe(false);
    expect(splitable(two, S({ ride_kind: "saturday", event_kind: "community" }))).toBe(false);
    expect(sendRows(two, S(), "Sara Khalid")).toEqual(["b-2"]);
    expect(sendRows(two, S({ required_tag_id: "t" }), "Sara Khalid")).toEqual([]);
    expect(sendRows([two[0]], S(), "Sara Khalid")).toEqual([]);
  });
  it("brings back the rider's own last cancel, never staff's, one with money on it, or a race", () => {
    const c = (o: object) => ({ id: "b-1", session_id: "s1", session_date: DAY, status: "cancelled", cancelled_by: "customer", cancelled_at: "2027-01-05T10:00:00Z", name: "x", ...o });
    expect(cancelledGroups([c({}), c({ id: "b-2", cancelled_at: "2027-01-05T08:00:00Z" })], "2027-01-05")[0].back).toEqual(["b-1"]);
    expect(cancelledGroups([c({ cancelled_by: "staff" })], "2027-01-05")[0].back).toBeUndefined();
    expect(cancelledGroups([c({ paid: true, price: 57.5 })], "2027-01-05")[0].back).toBeUndefined();
    // staff calling the whole ride off is told from staff cancelling this booking alone (2026-12-30)
    expect(cancelledGroups([c({ cancelled_by: "staff", cancel_reason: "session_cancelled" })], "2027-01-05")[0]).toMatchObject({ by: "staff", off: true });
    expect(cancelledGroups([c({ cancelled_by: "staff", cancel_reason: "no_show_twice" })], "2027-01-05")[0].off).toBeUndefined();
    expect(S({ cancelled_at: "2027-01-05T10:00:00Z", off_reason: "wind" })).toMatchObject({ calledOff: true, offReason: "wind" });
    expect(S({ off_reason: "other" })?.offReason).toBeUndefined();
    expect(mayReturn(S(), at("12:00"), true)).toBe(true);
    expect(mayReturn(S(), at("12:00"), false)).toBe(false);
    expect(mayReturn(S({ ride_kind: "vlap", event_kind: "community" }), at("12:00"), true)).toBe(false);
  });
});

describe("the news", () => {
  const o = { locale: "en", ar: false, day: (d: string) => d, venue: (x: string) => x || "The circuit", now: at("12:00") };
  const n = (x: object) => newsRows({ ok: true, rows: [{ session_id: "s1", was: {}, now: {}, off: false, again: false, reason: null, at: "2027-01-05T10:00:00Z", ...x }] })[0];
  it("tells a new time with the old one, and leads to the ticket", () => {
    const a = newsSaid(n({ was: { time: "20:00-22:00" }, now: { time: "20:30-22:30" } }), S(), [B()], w, o)!;
    expect(a.title).toBe("Your ride has changed");
    expect(a.rows).toHaveLength(1);
    expect(a.rows[0].label).toBe("Time");
    expect(a.rows[0].was).toMatch(/^was /);
    expect(a.ticket).toBe("Show my ticket");
    expect(newsSaid(n({ now: { time: "20:30-22:30" } }), S(), [B({ status: "waitlist" })], w, o)!.ticket).toBe("Show my booking");
  });
  it("tells a ride off with its reason, a booking cancelled again without one, and one back on", () => {
    expect(newsSaid(n({ off: true, reason: "dust" }), S(), [], w, o)).toMatchObject({ title: "Called off", why: "Dust", off: true, ticket: "" });
    expect(newsSaid(n({ off: true, again: true, reason: "dust" }), S(), [], w, o)).toMatchObject({ title: "Your booking was cancelled", why: "" });
    expect(newsSaid(n({ now: { status: "on" } }), S(), [B()], w, o)?.title).toBe("On as planned");
    expect(newsSaid(n({}), S(), [B()], w, o)).toBeNull();
    expect(newsRows({ ok: false })).toEqual([]);
  });
  it("tells a place from the waitlist once, until it is answered", () => {
    const got = B({ promoted_at: "2027-01-05T10:00:00Z" });
    expect(newSeats([got], S(), at("12:00"))).toHaveLength(1);
    expect(newSeats([B({ promoted_at: "2027-01-05T10:00:00Z", wl_told_at: "2027-01-05T11:00:00Z" })], S(), at("12:00"))).toHaveLength(0);
    const m = new Map([["s1", S()]]);
    expect(placeNews([got], m, at("12:00"))[0]).toMatchObject({ whole: true, here: false });
    expect(placeNews([got, B({ id: "b-2", status: "waitlist" })], m, at("12:00"))[0].whole).toBe(false);
  });
  it("offers the next date of the kind with places, never a members' one or another gender's", () => {
    const x = (id: string, o: object = {}) => ({ id, kind: "jcc", date: "2027-01-08", start: "20:00", bookable: true, status: "open", members: false, ...o }) as XpSession;
    const s = { id: "s1", kind: "jcc", date: DAY, start: "20:00" };
    expect(xpNextAfter([x("a", { status: "full" }), x("b", { members: true }), x("c", { gender: "male" }), x("d", { held: "booked" }), x("e")], s, "2027-01-05")?.id).toBe("e");
    expect(xpNextAfter([x("a", { date: "2027-01-02" })], s, "2027-01-01")).toBeNull();
  });
  it("a night called off and opened again is offered itself, while it has places the rider does not hold", () => {
    const x = (id: string, o: object = {}) => ({ id, kind: "jcc", date: DAY, start: "20:00", bookable: true, status: "open", members: false, ...o }) as XpSession;
    const later = x("s2", { date: "2027-01-08" });
    expect(xpOnAgain([x("s1"), later], "s1")?.id).toBe("s1");
    for (const o of [{ held: "booked" }, { status: "full" }, { out: true }, { bookable: false }]) expect(xpOnAgain([x("s1", o), later], "s1")).toBeNull();
    expect(xpOnAgain([later], "s1")).toBeNull(); // still called off: not listed
  });
});

describe("the calendar", () => {
  it("reminds two hours before, or the evening and an hour before a ride at dawn", () => {
    expect(icsAlarms(DAY, 20 * 60, at("12:00", "2027-01-04"))).toEqual(["-PT2H"]);
    expect(icsAlarms(DAY, 6 * 60, at("12:00", "2027-01-04"))).toHaveLength(2);
    expect(icsAlarms(DAY, 6 * 60, at("23:00", "2027-01-05"))).toEqual(["-PT1H"]);
  });
  it("carries the pin, no line over 75 bytes, in Arabic too", () => {
    const s = S(), f = icsFor(s, "جولة الحلبة المفتوحة - الأربعاء", "حلبة كورنيش جدة", new Date(at("12:00", "2027-01-04")), { id: "b-1", pin: icsPin(s, at("12:00"), "21.6,39.1"), alarm: "تذكير: جولة الحلبة المفتوحة · الأربعاء 6 يناير · 8 م · حلبة كورنيش جدة" });
    expect(f).toContain("GEO:21.6;39.1");
    expect(f.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(f).toContain("BEGIN:VALARM");
  });
});

it("the route takes only what a ticket asks, and says the database's answer", () => {
  expect(ticketAsk({ do: "told", ids: ["b-1"], coming: true })).toEqual({ do: "told", ids: ["b-1"], coming: true });
  expect(ticketAsk({ do: "told", ids: [] })).toBeNull();
  expect(ticketAsk({ do: "time", id: "b-1", time: "25:00" })).toBeNull();
  expect(ticketAsk({ do: "drop", id: "b-1" })).toBeNull();
  expect(ticketAnswer("link", { ok: true, code: "a".repeat(48) })).toMatchObject({ ok: true, code: "a".repeat(48) });
  expect(ticketAnswer("link", { ok: true, code: "nope" })).toEqual({ ok: false, error: "generic" });
  expect(ticketAnswer("told", { ok: false, error: "gone" })).toEqual({ ok: false, error: "gone" });
});

it("Ramadan is public only once staff write both days", () => {
  expect(publicSeason({ starts_on: "2027-02-08", ends_on: "2027-03-08" })).toEqual({ from: "2027-02-08", to: "2027-03-08" });
  expect(publicSeason({ starts_on: "2027-02-08" })).toBeNull();
  expect(publicSeason(undefined)).toBeNull();
});

it("every language says every word, with the English one's places to fill", () => {
  const keys = Object.keys(w) as (keyof typeof w)[], holes = (x: string) => (x.match(/\{\d\}/g) ?? []).sort().join();
  for (const l of LOCALES.map((x) => (typeof x === "string" ? x : (x as { code: string }).code))) for (const k of keys) {
    const v = ticketPlusWords(l)[k];
    expect(v, `${l} ${k}`).toBeTruthy();
    if (!k.startsWith("crFree")) expect(holes(v), `${l} ${k}`).toBe(holes(w[k]));
  }
  expect(freeN(w, 1, "en")).toBe("Free 1 place");
  expect(freeN(w, 3, "en")).toBe("Free 3 places");
});
