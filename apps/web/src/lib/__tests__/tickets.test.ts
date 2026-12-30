import { describe, expect, it, vi } from "vitest";
import { routeItems } from "../route-names";
import { addonLines, addonsCost, bookingRef, breakfastFor, cdLine, codeReady, countdownAt, countdownMoments, dayHeads, dayWord, doneToday, entryAddons, meetsAt, ticketRoute, ticketRow, ticketStages, fmtClock, fmtDayDate, icsFor as icsFile, icsPlace, meetHeld, queueNumbers, revealWhen, rideCompleted, rideEndsAt, spotHeld, ticketCue, ticketGroups, ticketLook, ticketSession, venueOf, venueText, codeKindOf, codeTagsOf, DEFE_RACE_CODE, DEFE_RACE_URL, isDefe, raceRegAsked, type TicketRow } from "../tickets";
import { T as TICKET } from "@/components/booking/tickets.text";
import TicketCard from "@/components/booking/TicketCard";
import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import { loadAddonItems } from "../ticket-addons";
import { timesText } from "../rides";
import { vlKaminCase } from "../vl-ticket";
import { serverLocalize } from "@/i18n/dicts";
import { LOCALE_CODES } from "@/i18n/locales";
import { VL_ED2_IDS, vlConfig, vlDivKm, vlDivName, vlDivNames, vlEdOf } from "../vlap";
import { bfFor, bfForRows, bfIn, moreLikely, placeLink, qrTone, satNumOk, wlCollectTime, type TicketSession } from "../tickets";
import { QR_INK, QR_TICKET_DARK } from "../qr-paint";

/** The calendar file with its folded lines whole again (RFC 5545 3.1; folded since 2026-12-25). */
const icsFor = (...a: Parameters<typeof icsFile>) => icsFile(...a).replace(/\r\n /g, "");

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;

// My Account's tickets follow the booking app's own rules (renderBookingTicket, bookingRef,
// downloadBookingICS): what the code says, when it is shown, and what the line under it says.
const jccRow = { id: "j1", session_date: "2099-03-01", event_kind: null, ride_kind: null, needs_approval: null, hide_queue: null, bike_slots: '{"_time":"21:00 - 23:00","_collect":"20:15"}', meet_url: null, paid_ride: null };
const satRow = { id: "2099-03-04", session_date: "2099-03-04", event_kind: "community", ride_kind: "saturday", needs_approval: true, hide_queue: true, bike_slots: '{"_time":"05:45 - 06:15"}', meet_url: "https://maps.app.goo.gl/x", paid_ride: false, title: "Saturday Social Ride" };
const jcc = ticketSession(jccRow)!;
const sat = ticketSession(satRow)!;
const row = (o: Partial<TicketRow>): TicketRow => ({ id: "q1abcdef", sessionId: "j1", date: "2099-03-01", day: "Sunday", queueNum: 4, status: "waiting", waitlistNum: null, approval: null, price: 75, paid: false, name: "Ann", type: "Road", checkedInAt: null, checkedOutAt: null, rideDuration: null, bikeId: null, addonLines: [], runKm: null, ...o });

describe("a session as the ticket reads it", () => {
  it("knows the circuit's window and collect time, and a ride staff approve", () => {
    expect(jcc).toMatchObject({ approval: false, published: false, times: ["21:00", "23:00"], collect: "20:15", gathers: false, bikes: true, free: false });
    expect(sat).toMatchObject({ approval: true, published: false, gathers: true, meetUrl: "https://maps.app.goo.gl/x", free: true });
    expect(ticketSession({ ...satRow, hide_queue: false })!.published).toBe(true);
    expect(ticketSession({ ...satRow, meet_url: "javascript:alert(1)" })!.meetUrl).toBeNull();
    expect(ticketSession({ ...satRow, ride_kind: "swim" })).toMatchObject({ bikes: false, gathers: false }); // the pool is a start - end window
    // a ticketed event: seats, no bikes, nobody approves, and the route a ride follows when one is set
    expect(ticketSession({ ...satRow, ride_kind: "event", needs_approval: false, route_slug: "al-balad-heritage-ride" })).toMatchObject({ kind: "event", bikes: false, approval: false, gathers: false, routeSlug: "al-balad-heritage-ride" });
    expect(jcc.routeSlug).toBeNull();
  });
});

describe("the breakfast stop (the booking app's _commInfoHtml)", () => {
  const bfRow = { ...satRow, breakfast_name: "Bean Box", breakfast_url: "https://maps.example.test/bean", breakfast_name_ar: "بين بوكس", breakfast_offer_en: "15% off breakfast", breakfast_offer_ar: "خصم ١٥٪" };
  it("shows the Arabic name on the Arabic page and the offer in the rider's language", () => {
    const s = ticketSession(bfRow)!;
    expect(breakfastFor(s, "en")).toEqual({ name: "Bean Box", url: "https://maps.example.test/bean", offer: "15% off breakfast" });
    expect(breakfastFor(s, "ar")).toEqual({ name: "بين بوكس", url: "https://maps.example.test/bean", offer: "خصم ١٥٪" });
    expect(breakfastFor(s, "fr")).toEqual({ name: "Bean Box", url: "https://maps.example.test/bean", offer: "15% off breakfast" });
  });
  it("falls back to what there is, refuses a bad link, and is the Saturday ride's only", () => {
    expect(breakfastFor(ticketSession({ ...bfRow, breakfast_name_ar: null, breakfast_offer_ar: null })!, "ar")).toEqual({ name: "Bean Box", url: "https://maps.example.test/bean", offer: "15% off breakfast" });
    expect(breakfastFor(ticketSession({ ...bfRow, breakfast_url: "javascript:alert(1)", breakfast_offer_en: null, breakfast_offer_ar: null })!, "en")).toEqual({ name: "Bean Box", url: null, offer: null });
    expect(breakfastFor(ticketSession({ ...bfRow, ride_kind: "event" })!, "en")).toBeNull();
    expect(breakfastFor(sat, "en")).toBeNull();
    expect(breakfastFor(undefined, "en")).toBeNull();
  });
  it("is Run for Her's too (the owner, 2026-10-14)", () => {
    const run = ticketSession({ ...bfRow, ride_kind: "runher", needs_approval: false, location: "JYC" })!;
    expect(breakfastFor(run, "en")).toEqual({ name: "Bean Box", url: "https://maps.example.test/bean", offer: "15% off breakfast" });
    expect(breakfastFor(run, "ar")).toEqual({ name: "بين بوكس", url: "https://maps.example.test/bean", offer: "خصم ١٥٪" });
  });
});

describe("the tickets", () => {
  it("are the live bookings still ahead, one per night, soonest first, in queue order", () => {
    const g = ticketGroups([
      { id: "a", session_id: "j2", session_date: "2099-03-08", status: "waiting", queue_num: 2 },
      { id: "b", session_id: "j1", session_date: "2099-03-01", status: "waiting", queue_num: 7 },
      { id: "c", session_id: "j1", session_date: "2099-03-01", status: "waiting", queue_num: 5 },
      { id: "d", session_id: "old", session_date: "2099-02-01", status: "waiting", queue_num: 1 },
      { id: "e", session_id: "j3", session_date: "2099-03-09", status: "cancelled", queue_num: 1 },
    ], "2099-03-01");
    expect(g.map((x) => x.sessionId)).toEqual(["j1", "j2"]);
    expect(g[0].rows.map((r) => r.queueNum)).toEqual([5, 7]);
    // still on the bike from last night (past midnight): the ticket stays, as _bookingAhead keeps it; a waiting row does not
    const late = ticketGroups([
      { id: "y1", session_id: "y", session_date: "2099-02-28", status: "active", queue_num: 1 },
      { id: "y2", session_id: "y", session_date: "2099-02-28", status: "waiting", queue_num: 2 },
      { id: "z", session_id: "z", session_date: "2099-02-27", status: "active", queue_num: 1 },
    ], "2099-03-01");
    expect(late.map((x) => [x.sessionId, x.rows.map((r) => r.id)])).toEqual([["y", ["y1"]]]);
  });
  it("carry the code the staff scanner reads, without a number on a ride staff approve", () => {
    expect(bookingRef(row({}), jcc)).toBe("MMC-4-q1abcd");
    expect(bookingRef(row({}), sat)).toBe("MMC-q1abcd");
    expect(bookingRef(row({}), undefined)).toBe("MMC-q1abcd");
  });
  it("show the code at once, except on a ride staff approve before its list is out", () => {
    expect(codeReady([row({})], jcc)).toBe(true);
    expect(codeReady([row({ approval: "approved" })], sat)).toBe(false);
    const pub = { ...sat, published: true };
    expect(codeReady([row({ approval: "approved" })], pub)).toBe(true);
    expect(codeReady([row({ approval: "approved" }), row({ approval: "pending" })], pub)).toBe(false);
  });
  it("show a partner's place (Defe) as confirmed, its code out, before the Saturday list is published", () => {
    const defe = row({ approval: "approved", partner: "defe" });
    expect(ticketRow({ id: "q", session_id: "s", session_date: "2026-10-24", status: "waiting", partner: "defe" })?.partner).toBe("defe");
    expect(ticketRow({ id: "q", session_id: "s", session_date: "2026-10-24", status: "waiting", partner: "Not ok!" })?.partner).toBeNull();
    expect(codeReady([defe], sat)).toBe(true);
    expect(ticketCue([defe], sat, null)).toBe("confirmed");
    expect(ticketLook([defe], sat)).toBe("live");
    expect(bookingRef(defe, sat)).toBe("MMC-q1abcd");
    // a member's row on the same ride still waits for the list
    expect(ticketCue([row({ approval: "approved" })], sat, null)).toBe("underReview");
  });
  it("say where the rider stands, as the booking app does", () => {
    expect(ticketCue([row({})], jcc, false)).toBe("next");
    expect(ticketCue([row({})], jcc, true)).toBe("inQueue");
    expect(ticketCue([row({})], jcc, null)).toBeNull();
    expect(ticketCue([row({ status: "active" })], jcc, null)).toBe("onBike");
    // checked in at the pool, the workshop or Run for Her: never "On the bike now"
    expect(ticketCue([row({ status: "active", type: "None" })], { ...jcc, kind: "swim", bikes: false }, null)).toBeNull();
    expect(ticketCue([row({ approval: "approved" })], sat, null)).toBe("underReview");
    const pub = { ...sat, published: true };
    expect(ticketCue([row({ approval: "approved" })], pub, null)).toBe("confirmed");
    expect(ticketCue([row({ approval: "pending" })], pub, null)).toBe("pending");
    expect(ticketCue([row({ status: "waitlist" })], pub, null)).toBe("waitlist");
  });
  it("count a ride ridden as the booking app's _rideCompleted: done, and paid, free, or on the rider's own bike", () => {
    expect(rideCompleted(row({ status: "done", paid: true }), false)).toBe(true);
    expect(rideCompleted(row({ status: "done" }), true)).toBe(true);
    expect(rideCompleted(row({ status: "done", type: "Own" }), false)).toBe(true);
    expect(rideCompleted(row({ status: "done" }), false)).toBe(false);
    expect(rideCompleted(row({ status: "active", type: "Own" }), false)).toBe(false);
  });
  it("are dark only while a place is held, as the booking app's night ticket (tk-live)", () => {
    expect(ticketLook([row({})], jcc)).toBe("live");
    expect(ticketLook([row({ status: "active" })], jcc)).toBe("live");
    expect(ticketLook([row({ status: "waitlist" })], jcc)).toBe("wl");
    expect(ticketLook([row({ status: "waitlist" }), row({ status: "waitlist" })], jcc)).toBe("wl");
    // a reservation staff have not confirmed stays paper until its code is out
    expect(ticketLook([row({ approval: "approved" })], sat)).toBe("");
    expect(ticketLook([row({ approval: "approved" })], { ...sat, published: true })).toBe("live");
    expect(ticketLook([row({ approval: "pending" })], { ...sat, published: true })).toBe("");
    // the National Day card keeps its own skin
    expect(ticketLook([row({})], { ...jcc, kind: "snd96" })).toBe("");
  });
  it("say Today and Tomorrow, on the Riyadh calendar, across a month's end", () => {
    expect(dayWord("2099-03-01", "2099-03-01")).toBe("today");
    expect(dayWord("2099-03-02", "2099-03-01")).toBe("tomorrow");
    expect(dayWord("2099-03-01", "2099-02-28")).toBe("tomorrow");
    expect(dayWord("2099-03-03", "2099-03-01")).toBeNull();
    expect(dayWord("2099-02-28", "2099-03-01")).toBeNull();
  });
  it("name the venue: the circuit, a place staff wrote, or the meeting point", () => {
    expect(venueOf(jcc)).toEqual({ kind: "circuit" });
    expect(venueOf(ticketSession({ ...jccRow, location: "JCC" })!)).toEqual({ kind: "circuit" });
    expect(venueOf(ticketSession({ ...jccRow, location: " Obhur " })!)).toEqual({ kind: "text", text: "Obhur" });
    expect(venueOf(sat)).toEqual({ kind: "meet" });
    expect(venueOf(undefined)).toEqual({ kind: "circuit" });
  });
  it("number a party as the booking app does", () => {
    expect(queueNumbers([row({ queueNum: 4 })])).toBe("#4");
    expect(queueNumbers([row({ queueNum: 4 }), row({ queueNum: 5 })])).toBe("#4–5");
    expect(queueNumbers([row({ queueNum: 4 }), row({ queueNum: 7 })])).toBe("#4, #7");
  });
});

describe("times and dates", () => {
  it("read in English as the booking app writes them, and in every other language in its own clock", () => {
    expect(fmtClock("21:00", "en")).toBe("9 PM");
    expect(fmtClock("05:45", "en")).toBe("5:45 AM");
    expect(fmtClock("21:00", "de")).toBe("21:00");
    expect(fmtClock("21:00", "ar")).toMatch(/^9\s*م$/);
    expect(fmtClock("05:45", "ar")).toMatch(/^5:45\s*ص$/);
    expect(fmtDayDate("2099-03-01", "en")).toBe("Sunday · 1 Mar 2099");
    expect(fmtDayDate("2099-09-27", "en")).toMatch(/^[A-Z][a-z]+day · 27 Sept? 2099$/);
  });
});

describe("the calendar file", () => {
  it("runs the circuit's window, a gathering to two hours after the start, and past midnight into the next day", () => {
    // In UTC: Jeddah's hour less three, whatever zone the phone is in.
    expect(icsFor(jcc, "Ride", "")).toContain("DTSTART:20990301T180000Z\r\nDTEND:20990301T200000Z");
    expect(icsFor(sat, "Ride", "")).toContain("DTSTART:20990304T024500Z\r\nDTEND:20990304T051500Z");
    const late = ticketSession({ ...jccRow, bike_slots: '{"_time":"22:00 - 01:00"}' })!;
    expect(icsFor(late, "Ride", "")).toContain("DTSTART:20990301T190000Z\r\nDTEND:20990301T220000Z"); // 01:00 the next morning in Jeddah
    expect(icsFor(sat, "Saturday; ride", "")).toContain("SUMMARY:Saturday\\; ride");
  });
  it("knows when the ride is over, for the live map: the calendar file's end, past midnight too, else the end of its day", () => {
    expect(new Date(rideEndsAt(jcc)).toISOString()).toBe("2099-03-01T20:00:00.000Z"); // 23:00 in Jeddah
    expect(new Date(rideEndsAt(sat)).toISOString()).toBe("2099-03-04T05:15:00.000Z"); // two hours after the 06:15 start
    expect(new Date(rideEndsAt(ticketSession({ ...jccRow, bike_slots: '{"_time":"22:00 - 01:00"}' })!)).toISOString()).toBe("2099-03-01T22:00:00.000Z");
    expect(new Date(rideEndsAt(ticketSession({ ...jccRow, bike_slots: null })!)).toISOString()).toBe("2099-03-01T21:00:00.000Z"); // midnight in Jeddah
  });
  it("says where the ride is as the booking app does: the meeting point's link, the place staff wrote, the circuit", () => {
    const at = (location: string | null) => icsPlace(ticketSession({ ...jccRow, location })!);
    expect(at(null)).toBe("");
    expect(at("JCC")).toBe("Jeddah Corniche Circuit");
    expect(at("Sharafeyah Branch")).toBe("Sharafeyah, Jeddah");
    expect(at("Obhur beach")).toBe("Obhur beach");
    expect(icsPlace(sat)).toBe("https://maps.app.goo.gl/x");
    expect(icsFor(ticketSession({ ...jccRow, location: "Sharafeyah Branch" })!, "Ride", at("Sharafeyah Branch"))).toContain("LOCATION:Sharafeyah\\, Jeddah");
    expect(icsFor(jcc, "Ride", icsPlace(jcc))).toContain("LOCATION:Jeddah Corniche Circuit");
  });
});

describe("the add-ons on a ticket (the booking app's entryAddons, addonLineItems, addonsCost)", () => {
  const items = new Map([["gel", { name: "Energy gel", price: 12 }], ["cap", { name: "Cycling cap", price: 45 }]]);
  it("reads the stored list, its text, and the old list of bare ids, joining lines sold at the same price", () => {
    expect(entryAddons('[{"id":"gel","qty":2},{"id":"cap","qty":1,"p":40}]')).toEqual([{ id: "gel", qty: 2, p: null }, { id: "cap", qty: 1, p: 40 }]);
    expect(entryAddons([{ id: "gel", qty: 1, p: 10 }, { id: "gel", qty: 2, p: 10 }, { id: "gel", qty: 1, p: 12 }])).toEqual([{ id: "gel", qty: 3, p: 10 }, { id: "gel", qty: 1, p: 12 }]);
    expect(entryAddons('["gel","gel"]')).toEqual([{ id: "gel", qty: 2, p: null }]);
    expect(entryAddons([{ id: "gel", qty: 0 }, { id: "", qty: 3 }, null, 7])).toEqual([{ id: "gel", qty: 1, p: null }]);
    for (const v of [null, undefined, "", "[]", "not json", "{}"]) expect(entryAddons(v)).toEqual([]);
    expect(ticketRow({ id: "q1", session_id: "j1", session_date: "2099-03-01", status: "waiting", addons: '[{"id":"gel","qty":2}]' })!.addonLines).toEqual([{ id: "gel", qty: 2, p: null }]);
  });
  it("prices a line at what it was sold for, else today's price, and adds them up", () => {
    const rows = [row({ id: "a", name: "Ann", addonLines: [{ id: "gel", qty: 2, p: null }, { id: "cap", qty: 1, p: 40 }] }), row({ id: "b", name: "Bea", addonLines: [] })];
    const lines = addonLines(rows, items);
    expect(lines).toEqual([
      { rowId: "a", rider: "Ann", name: "Energy gel", qty: 2, amount: 24, locker: false },
      { rowId: "a", rider: "Ann", name: "Cycling cap", qty: 1, amount: 40, locker: false },
    ]);
    expect(addonsCost(lines)).toBe(64);
    expect(addonsCost([])).toBe(0);
  });
  it("lists a line it cannot price without an amount, and then says no total rather than a wrong one", () => {
    const rows = [row({ addonLines: [{ id: "gel", qty: 1, p: null }, { id: "gone", qty: 1, p: null }, { id: "cap", qty: 1, p: 40 }] })];
    expect(addonLines(rows, items).map((l) => [l.name, l.amount])).toEqual([["Energy gel", 12], ["gone", null], ["Cycling cap", 40]]);
    expect(addonsCost(addonLines(rows, items))).toBeNull();
    // the inventory could not be read: a stamped price still counts, the rest are unknown
    expect(addonLines(rows, null).map((l) => l.amount)).toEqual([null, null, 40]);
    expect(addonsCost(addonLines([row({ addonLines: [{ id: "cap", qty: 2, p: 40 }] })], null))).toBe(80);
  });
  it("asks the inventory only for the items the tickets hold, and says when it could not", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    try {
      const urls: string[] = [];
      const ok = (async (u: string) => { urls.push(u); return new Response(JSON.stringify([{ id: "gel", name: " Energy gel ", price: "12.5" }])); }) as unknown as typeof fetch;
      expect(await loadAddonItems(["gel", "gel", "bad id;"], ok)).toEqual(new Map([["gel", { name: "Energy gel", price: 12.5 }]]));
      expect(urls).toEqual(["https://example.supabase.co/rest/v1/inventory?select=id,name,price&id=in.(gel)"]);
      expect(await loadAddonItems([], ok)).toEqual(new Map());
      const down = (async () => new Response("{}", { status: 503 })) as unknown as typeof fetch;
      expect(await loadAddonItems(["gel"], down)).toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("the ride night", () => {
  it("counts down to bike collection then the start, or the gathering then the start, in Riyadh time", () => {
    const m = countdownMoments(jcc, "2099-03-01");
    expect(m.map((x) => x[1])).toEqual(["collect", "start"]);
    expect(m[0][0]).toBe(Date.parse("2099-03-01T20:15:00+03:00"));
    expect(countdownAt(m, Date.parse("2099-03-01T19:00:00+03:00"))).toEqual({ key: "collect", min: 75 });
    expect(countdownAt(m, Date.parse("2099-03-01T20:59:30+03:00"))).toEqual({ key: "start", min: 1 });
    expect(countdownAt(m, Date.parse("2099-03-01T21:00:00+03:00"))).toBeNull();
    expect(countdownMoments(sat, "2099-03-04").map((x) => x[1])).toEqual(["gather", "start"]);
    expect(countdownMoments(ticketSession({ ...satRow, ride_kind: "swim", needs_approval: false })!, "2099-03-04").map((x) => x[1])).toEqual(["start"]);
  });
  it("writes the countdown's line outside the browser too (the ticket is drawn on the server)", () => {
    const m = countdownMoments(jcc, "2099-03-01");
    const t = { collect: "Bike collection in {0}", gather: "Gathering in {0}", start: "Starts in {0}", h: "{h} h", hm: "{h} h {m} min", m: "{m} min" };
    expect(cdLine(m, Date.parse("2099-03-01T19:00:00+03:00"), t)).toBe("Bike collection in 1 h 15 min");
    expect(cdLine(m, Date.parse("2099-03-01T20:30:00+03:00"), t)).toBe("Starts in 30 min");
    expect(cdLine(m, Date.parse("2099-03-01T21:00:00+03:00"), t)).toBe("");
  });
  it("shows where the rider is: booked, checked in, on the bike, done", () => {
    const at = (r: Partial<TicketRow>[], bikes = true, name: string | null = null) => ticketStages(r.map(row), bikes, name, "en");
    expect(at([{}]).cur).toBe(0);
    const inn = at([{ status: "active", checkedInAt: "2099-03-01T17:40:00Z" }]);
    expect(inn.cur).toBe(1);
    expect(inn.stages[1].sub).toBe("8:40 PM"); // as the booking app writes it, and as the ride's own hours read
    expect(at([{ status: "active", bikeId: "b1" }], true, "B-12").stages[2]).toEqual({ key: "bike", on: true, sub: "B-12" });
    expect(at([{ status: "active", bikeId: "b1" }]).stages[2].on).toBe(true); // a bike the site cannot name still counts
    const done = at([{ status: "done", bikeId: "b1", checkedOutAt: "2099-03-01T19:05:00Z" }], true, "B-12");
    expect(done.cur).toBe(3);
    expect(done.stages[2].sub).toBe("");
    expect(done.stages[3].sub).toBe("10:05 PM");
    expect(at([{}], false).stages.map((x) => x.key)).toEqual(["booked", "in", "done"]);
  });
  it("keeps tonight's finished ride, and nothing still ahead", () => {
    const rows = [
      { id: "a", session_id: "j1", session_date: "2099-03-01", status: "done" },
      { id: "b", session_id: "j2", session_date: "2099-03-01", status: "done" },
      { id: "c", session_id: "j2", session_date: "2099-03-01", status: "active" },
      { id: "d", session_id: "j0", session_date: "2099-02-28", status: "done" },
    ];
    expect(doneToday(rows, "2099-03-01").map((g) => g.sessionId)).toEqual(["j1"]);
  });
  it("names the route: a Routes page item, the circuit drawn, or nothing", () => {
    const routes = new Map([["obhur", { name: "Obhur coast", km: 32.5, level: "Easy", surface: "Road", href: "https://maps.app.goo.gl/o" }]]);
    expect(ticketRoute(jcc, routes)).toMatchObject({ km: 6.174, lap: true, track: true });
    expect(ticketRoute({ ...jcc, routeSlug: "obhur" }, routes)).toEqual({ name: "Obhur coast", km: 32.5, lap: false, note: "Easy · Road", href: "https://maps.app.goo.gl/o", track: false });
    expect(ticketRoute({ ...jcc, routeSlug: "gone" }, routes)).toBeNull();
    expect(ticketRoute({ ...jcc, location: "Obhur" }, routes)).toBeNull();
    expect(ticketRoute(sat, routes)).toBeNull(); // meets at a map link
    expect(ticketRoute({ ...jcc, bikes: false }, routes)).toBeNull();
  });
  it("keeps the map link of a route as the Routes page resolves it (routeItems)", () => {
    const content = { "routes.routes.items": [{ slug: { en: "obhur", ar: "obhur" }, name: { en: "Obhur coast", ar: "شاطئ أبحر" }, km: 32.5, href: { href: "https://maps.app.goo.gl/o" } }] };
    const routes = routeItems(content, "en");
    expect(routes.get("obhur")?.href).toBe("https://maps.app.goo.gl/o");
    expect(ticketRoute({ ...jcc, routeSlug: "obhur" }, routes)).toMatchObject({ name: "Obhur coast", href: "https://maps.app.goo.gl/o" });
  });
});


describe("a Run for Her ticket (ride_kind 'runher', 2026-10-05)", () => {
  // As the booking app makes a run: members only, free, nobody approves it, gather - start, at the
  // Jeddah Yacht Club with the meeting point's map link.
  const runRow = { id: "2099-10-17-rh", session_date: "2099-10-17", event_kind: "community", ride_kind: "runher", needs_approval: false, hide_queue: true, open_to_all: false, paid_ride: false, bike_slots: '{"_time":"06:00 - 06:30"}', meet_url: "https://maps.app.goo.gl/run", location: "JYC", title: "Run for Her", capacity: 80 };
  const run = ticketSession(runRow)!;
  const t = TICKET.en;

  it("has no bikes, gathers, is free, and shows its number (nobody approves it)", () => {
    expect(run).toMatchObject({ kind: "runher", bikes: false, gathers: true, approval: false, free: true, freeRide: true, times: ["06:00", "06:30"], meetUrl: "https://maps.app.goo.gl/run", location: "JYC" });
    expect(bookingRef(row({ sessionId: run.id, queueNum: 12 }), run)).toBe("MMC-12-q1abcd");
    expect(codeReady([row({})], run)).toBe(true);
  });
  it("is at the Jeddah Yacht Club, and its button opens the meeting point", () => {
    expect(venueOf(run)).toEqual({ kind: "jyc" });
    expect(venueText(venueOf(run), t)).toBe("Jeddah Yacht Club");
    expect(venueText(venueOf(run), TICKET.ar)).toBe("نادي جدة لليخوت");
    expect(meetsAt(run)).toBe(true);
    // the rides staff approve meet at their link too; a circuit night does not
    expect(meetsAt(sat)).toBe(true);
    expect(meetsAt(jcc)).toBe(false);
    expect(meetsAt(undefined)).toBe(false);
    // the other venues are as before
    expect(venueText(venueOf(jcc), t)).toBe("Jeddah Corniche Circuit");
    expect(venueText(venueOf(sat), t)).toBe("Meeting point");
    expect(venueText(venueOf(ticketSession({ ...jccRow, location: "Obhur" })!), t)).toBe("Obhur");
  });
  it("counts down to the gathering, then the start, and has no bike step and no route", () => {
    expect(countdownMoments(run, "2099-10-17").map((x) => x[1])).toEqual(["gather", "start"]);
    expect(ticketStages([row({ status: "active" })], run.bikes, null, "en").stages.map((x) => x.key)).toEqual(["booked", "in", "done"]);
    const routes = new Map([["obhur", { name: "Obhur coast", km: 32.5, level: "Easy", surface: "Road", href: "https://maps.app.goo.gl/o" }]]);
    expect(ticketRoute(run, routes)).toBeNull();
    expect(ticketRoute({ ...run, routeSlug: "obhur" }, routes)).toBeNull();
  });
  it("puts the meeting point, else the Jeddah Yacht Club, in the calendar, and never calls it a bike rental", () => {
    expect(icsPlace(run)).toBe("https://maps.app.goo.gl/run");
    const noLink = ticketSession({ ...runRow, meet_url: null })!;
    expect(icsPlace(noLink)).toBe("Jeddah Yacht Club");
    const ics = icsFor(noLink, "Run for Her - Saturday", icsPlace(noLink));
    expect(ics).toContain("LOCATION:Jeddah Yacht Club");
    // from the gathering (06:00 in Jeddah) to two hours after the 06:30 start, in UTC
    expect(ics).toContain("DTSTART:20991017T030000Z\r\nDTEND:20991017T053000Z");
    expect(ics).toContain("DESCRIPTION:Your MicroMobility booking. Be at the meeting point by the gathering time and show your ticket there.");
    expect(ics).not.toMatch(/bike rental/i);
    expect(ics).not.toMatch(/ride reminder/i);
    // a circuit night is still a bike rental; the pool is a booking to turn up for
    expect(icsFor(jcc, "Ride", "")).toContain("bike rental");
    expect(icsFor(ticketSession({ ...satRow, ride_kind: "swim", needs_approval: false })!, "Swim", "")).toContain("DESCRIPTION:Your MicroMobility booking. Arrive 10 minutes early and show your ticket when you arrive.");
  });
  it("reads the distance each runner picked, 3 or 5 km only, and never as a bike type", () => {
    const at = (run_km: unknown) => ticketRow({ id: "r1", session_id: run.id, session_date: "2099-10-17", status: "waiting", type_preference: "None", run_km });
    expect(at(5)).toMatchObject({ runKm: 5, type: "None" });
    expect(at("3")!.runKm).toBe(3);
    for (const bad of [4, 0, null, undefined, "", "five"]) expect(at(bad)!.runKm, String(bad)).toBeNull();
    // a ride's row has none
    expect(ticketRow({ id: "j", session_id: "j1", session_date: "2099-03-01", status: "waiting", type_preference: "Road" })!.runKm).toBeNull();
  });
  it("says Runner number and the distance in the ticket's words", () => {
    expect(t.runnerNumber).toBe("Runner number");
    expect(TICKET.ar.runnerNumber).toBe("رقم العدّاء");
    expect(t.rtKm("5")).toBe("5 km");
    expect(TICKET.ar.rtKm("3")).toBe("3 كم");
  });
  it("draws the card: the runner's number and distance, the yacht club, the meeting point, no helmet line, cancel only", () => {
    const card = (s: typeof run, r: Record<string, unknown>, place: string | null) => renderToStaticMarkup(createElement(TicketCard, {
      locale: "en", today: "2099-10-10", rows: [ticketRow({ id: "rh1abcdef", session_id: s.id, session_date: s.date, session_day: "Saturday", status: "waiting", queue_num: 12, price: 0, paid: false, name: "Test Runner", ...r })!],
      session: s, name: "Run for Her", cue: null, t, gather: "Gathering", start: "Start", typeName: (x: string) => x,
      links: { edit: "https://book.example.test/?ev=runher", manage: "https://book.example.test/?tab=bookings", place }, now: Date.parse("2099-10-10T09:00:00Z"),
    }));
    const html = card(run, { type_preference: "None", run_km: 5 }, run.meetUrl);
    expect(html).toContain("Runner number");
    expect(html).not.toContain("Queue number");
    expect(html).toMatch(/class="tk-type tk-km">5 km</);
    expect(html).toContain("Jeddah Yacht Club");
    expect(html).not.toContain("Gathering at"); // the times say when it gathers, once (bk9 item 9)
    expect(html).toMatch(/href="https:\/\/maps\.app\.goo\.gl\/run"[^>]*>.*?Meeting point/);
    expect(html).not.toContain("Get directions");
    expect(html).not.toContain("Helmets");
    expect(html).not.toContain("Riders"); // a ticket for one has no party heading (bk9): its number is said once
    expect(html).not.toContain(">Edit<");
    expect(html).not.toContain("Move to another date");
    expect(html).toContain(">Cancel<");
    // a circuit night keeps its own words: the queue number, the bike type, the helmet, Edit and Move to another date
    const ride = card(jcc, { type_preference: "Road", price: 75 }, "https://maps.app.goo.gl/jcc");
    expect(ride).toContain("Queue number");
    expect(ride).not.toMatch(/tk-km"/);
    expect(ride).toContain("Helmets");
    expect(ride).toContain(">Edit<");
    expect(ride).toContain("Move to another date");
    expect(ride).toContain("Get directions");
  });
});

describe("the Saturday ride's breakfast spot told at staff's time, the meeting point at once (the owner, 2026-10-06)", () => {
  const NOW = Date.parse("2099-03-02T09:00:00Z"); // noon on the 2nd in Riyadh
  // what list_sessions gives a rider while the time is ahead: the time and the meeting point, no breakfast stop
  const held = ticketSession({ ...satRow, reveal_at: "2099-03-03T17:00:00Z" })!;
  const bare = ticketSession({ ...satRow, meet_url: null, reveal_at: "2099-03-03T17:00:00Z" })!; // a database before 170000
  it("holds the breakfast spot back while the time is ahead; the meeting point does not count as told", () => {
    expect(held.revealAt).toBe("2099-03-03T17:00:00Z");
    expect(held.meetUrl).toBe("https://maps.app.goo.gl/x");
    expect(spotHeld(held, NOW)).toBe(true);
    expect(meetHeld(held, NOW)).toBe(false);
    expect(meetHeld(bare, NOW)).toBe(true);
    expect(spotHeld(ticketSession({ ...satRow, reveal_at: "2099-03-03T17:00:00Z", breakfast_name: "Bean Box" })!, NOW)).toBe(false);
    // a copy read before the time and drawn after it still says when, for a few hours at most
    expect(spotHeld(held, Date.parse("2099-03-03T17:01:00Z"))).toBe(true);
    expect(spotHeld(held, Date.parse("2099-03-04T01:00:00Z"))).toBe(false);
    expect(spotHeld(sat, NOW)).toBe(false);
    expect(ticketSession({ ...satRow, reveal_at: "later" })!.revealAt).toBeNull();
  });
  it("says when in Riyadh time, with today and tomorrow in the page's words", () => {
    const w = { today: "Today", tomorrow: "Tomorrow" };
    expect(revealWhen("2099-03-03T17:00:00Z", "en", "2099-03-02", w)).toBe("Tomorrow · 8 PM");
    expect(revealWhen("2099-03-03T17:30:00Z", "en", "2099-03-01", w)).toBe("Tuesday · 3 Mar 2099 · 8:30 PM");
    expect(revealWhen(null, "en", "2099-03-01", w)).toBe("");
  });
  it("keeps the meeting point in the calendar and on the card, says when the breakfast spot is told, never the circuit", () => {
    expect(ticketRoute(held, new Map(), NOW)).toBeNull();
    const ics = icsFor(held, "Saturday Social Ride - Wednesday", icsPlace(held), new Date(NOW));
    expect(ics).toContain("LOCATION:https://maps.app.goo.gl/x");
    expect(ics).toContain("Breakfast spot: announced Tomorrow · 8 PM");
    expect(icsFor(bare, "x", icsPlace(bare), new Date(NOW))).not.toContain("LOCATION:");
    const html = renderToStaticMarkup(createElement(TicketCard, {
      locale: "en", today: "2099-03-02", rows: [ticketRow({ id: "s1abcdef", session_id: held.id, session_date: held.date, session_day: "Wednesday", status: "waiting", approval: "approved", queue_num: 3, price: 0, paid: false, name: "Ann", type_preference: "Road" })!],
      session: held, name: "Saturday Social Ride", cue: null, t: TICKET.en, gather: "Gathering", start: "Start", typeName: (x: string) => x,
      links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: held.meetUrl }, now: NOW,
    }));
    expect(html).toContain("Breakfast spot: announced Tomorrow · 8 PM");
    expect(html).toMatch(/class="tk-venue[^>]*>Meeting point</);
    expect(html).toContain('href="https://maps.app.goo.gl/x"');
    expect(html).not.toContain("Jeddah Corniche Circuit");
    expect(TICKET.ar.revealSpotsAt("غدًا · 8 م")).toBe("موقع الإفطار: يُعلَن عنه غدًا · 8 م");
  });
});

describe("the breakfast spot for members only (bike_slots._bfm; the booking app's _bfOff, 2026-11-13)", () => {
  const NOW = Date.parse("2099-03-02T09:00:00Z");
  const MEM = '{"_time":"05:45 - 06:15","_bfm":1}';
  const told = ticketSession({ ...satRow, bike_slots: MEM, breakfast_name: "Bean Box", breakfast_url: "https://maps.example.test/bean" })!;
  const held = ticketSession({ ...satRow, bike_slots: MEM, reveal_at: "2099-03-03T17:00:00Z" })!;
  const card = (s: TicketSession) => renderToStaticMarkup(createElement(TicketCard, {
    locale: "en", today: "2099-03-02", rows: [ticketRow({ id: "s1abcdef", session_id: s.id, session_date: s.date, session_day: "Wednesday", status: "waiting", approval: "approved", queue_num: 3, price: 0, paid: false, name: "Ann", type_preference: "Road" })!],
    session: s, name: "Saturday Social Ride", cue: null, t: TICKET.en, gather: "Gathering", start: "Start", typeName: (x: string) => x,
    links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: s.meetUrl }, now: NOW,
  }));
  it("reads the switch from the ride's settings; every booking is the default", () => {
    expect(told.bfMembers).toBe(true);
    expect(sat.bfMembers).toBeUndefined();
    // a rider who is in on the ride (checked in, or let in by staff: bfIn) is the one the Saturday rule lets through
    expect(bfFor(sat, false, true)).toBe(sat);
    expect(bfFor(told, true, true)).toBe(told);
    expect(bfFor(told, false, true).bfOff).toBe(true);
    expect(bfFor(told, false, true).bfLater).toBeUndefined();
  });
  it("a member is told it; anyone else reads no stop and no \"announced at\" line, and keeps the meeting point", () => {
    expect(breakfastFor(bfFor(told, true, true), "en")).toMatchObject({ name: "Bean Box" });
    expect(card(bfFor(told, true, true))).toContain("Bean Box");
    const off = bfFor(told, false, true);
    expect(breakfastFor(off, "en")).toBeNull();
    expect(card(off)).not.toContain("Bean Box");
    expect(card(off)).toContain('href="https://maps.app.goo.gl/x"');
    expect(card(bfFor(held, true, true))).toContain("Breakfast spot: announced Tomorrow · 8 PM");
    const hidden = bfFor(held, false, true);
    expect(card(hidden)).not.toContain("Breakfast spot: announced");
    // nor the line that says it shows after the check-in: it never will for this rider
    expect(card(bfFor(told, false))).not.toContain("shown here after you check in");
    expect(card(hidden)).toMatch(/class="tk-venue[^>]*>Meeting point</);
    const ics = icsFor(hidden, "Saturday Social Ride - Wednesday", icsPlace(hidden), new Date(NOW));
    expect(ics).not.toContain("Breakfast spot: announced");
    expect(ics).toContain("LOCATION:https://maps.app.goo.gl/x");
  });
});

describe("the Saturday ride's breakfast only for the riders who rode (the owner, 2026-12-11; the booking app's _bfIn, _bfOff)", () => {
  const NOW = Date.parse("2099-03-02T09:00:00Z");
  const pub = { ...satRow, hide_queue: false };
  // what list_sessions gives: the stop to an account that is in, nothing of it to anyone else
  const given = ticketSession({ ...pub, breakfast_name: "Bean Box", breakfast_url: "https://maps.example.test/bean" })!;
  const blank = ticketSession(pub)!;
  const later = ticketSession({ ...pub, reveal_at: "2099-03-03T17:00:00Z" })!;
  const row = (more: Record<string, unknown> = {}) => ticketRow({ id: "s1abcdef", session_id: given.id, session_date: given.date, session_day: "Wednesday", status: "waiting", approval: "approved", queue_num: 3, price: 0, paid: false, name: "Ann Lee", type_preference: "Road", ...more })!;
  const IN = { status: "active", checked_in_at: "2099-03-04T02:50:00Z" };
  const card = (s: TicketSession, rows: TicketRow[], more: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(TicketCard, {
    locale: "en", today: "2099-03-02", rows, session: s, name: "Saturday Social Ride", cue: null, t: TICKET.en, gather: "Gathering", start: "Start", typeName: (x: string) => x,
    links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: s.meetUrl }, now: NOW, ...more,
  }));
  it("counts a booking in once checked in and riding or done, or let in by staff; a cancelled one never", () => {
    expect(row().bfPassAt).toBeUndefined();
    expect(row({ bf_pass_at: "2099-03-04T04:00:00Z" }).bfPassAt).toBe("2099-03-04T04:00:00Z");
    expect(bfIn(row())).toBe(false);
    expect(bfIn(row(IN))).toBe(true);
    expect(bfIn(row({ ...IN, status: "done" }))).toBe(true);
    expect(bfIn(row({ checked_in_at: "2099-03-04T02:50:00Z" }))).toBe(false); // back to waiting
    expect(bfIn(row({ bf_pass_at: "2099-03-04T04:00:00Z" }))).toBe(true);
    expect(bfIn(row({ status: "waitlist", bf_pass_at: "2099-03-04T04:00:00Z" }))).toBe(true);
    expect(ticketRow({ id: "x", session_id: given.id, session_date: given.date, status: "cancelled", bf_pass_at: "2099-03-04T04:00:00Z", checked_in_at: "2099-03-04T02:50:00Z" })).toBeNull();
    for (const status of ["cancelled", "removed"]) expect(bfIn({ status, checkedInAt: "2099-03-04T02:50:00Z", bfPassAt: "2099-03-04T04:00:00Z" })).toBe(false);
    expect(bfIn(null)).toBe(false);
  });
  it("tells a rider who is not in nothing of the stop, on this ride alone", () => {
    expect(bfFor(given, true)).toMatchObject({ bfOff: true, bfLater: true });
    expect(bfFor(given, true, true)).toBe(given);
    expect(bfForRows(given, true, [row(), null])).toMatchObject({ bfOff: true, bfLater: true });
    expect(bfForRows(given, true, [row(), row(IN)])).toBe(given);
    expect(bfForRows(given, true, [row({ bf_pass_at: "2099-03-04T04:00:00Z" })])).toBe(given);
    // a booking that is in on another session opens nothing here
    expect(bfForRows(given, true, [row({ ...IN, session_id: "2099-03-11-ss", session_date: "2099-03-11" })]).bfOff).toBe(true);
    expect(breakfastFor(bfFor(given, true), "en")).toBeNull();
    // Run for Her is as it was
    const run = ticketSession({ ...satRow, id: "2099-03-04-rh", ride_kind: "runher", breakfast_name: "Bean Box" })!;
    expect(bfFor(run, false)).toBe(run);
  });
  it("says on a held place of a published ride that the spot shows after the check-in, and nothing else of it", () => {
    const html = card(bfForRows(blank, false, [row()]), [row()]);
    expect(html).toContain("Breakfast spot: shown here after you check in at the ride");
    expect(html).not.toContain("Breakfast pass");
    const ar = renderToStaticMarkup(createElement(TicketCard, { locale: "ar", today: "2099-03-02", rows: [row()], session: bfFor(blank, false), name: "x", cue: null, t: TICKET.ar, gather: "g", start: "s", typeName: (x: string) => x, links: { edit: null, manage: "https://book.example.test/", place: null }, now: NOW }));
    expect(ar).toContain("مكان الإفطار: يظهر هنا بعد تسجيل حضورك في الجولة");
    // the time the spot is announced is not said, on the ticket or in its calendar file
    const held = bfFor(later, false);
    expect(card(held, [row()])).not.toContain("Breakfast spot: announced");
    expect(card(held, [row()])).toContain("shown here after you check in");
    expect(icsFor(held, "Saturday Social Ride - Wednesday", icsPlace(held), new Date(NOW))).not.toContain("Breakfast spot");
    // not on a waitlisted place, a ride whose list is not out, or a past card
    expect(card(bfFor(blank, false), [row({ status: "waitlist", waitlist_num: 2 })])).not.toContain("shown here after you check in");
    expect(card(bfFor(ticketSession(satRow)!, false), [row()])).not.toContain("shown here after you check in");
    expect(card(bfFor(blank, false), [row({ status: "done" })], { past: true })).not.toContain("shown here after you check in");
  });
  it("frames the stop as the rider's breakfast pass, with the name, once the rider is in", () => {
    for (const mine of [[row(IN)], [row({ bf_pass_at: "2099-03-04T04:00:00Z" })]]) {
      const html = card(bfForRows(given, false, mine), mine);
      expect(html).toContain("tk-bfp");
      expect(html).toMatch(/<span>Breakfast pass<\/span><bdi class="tk-bfp-nm">Ann Lee<\/bdi>/);
      expect(html).toContain("Bean Box");
      expect(html).toContain('href="https://maps.example.test/bean"');
      expect(html).not.toContain("shown here after you check in");
    }
    expect(renderToStaticMarkup(createElement(TicketCard, { locale: "ar", today: "2099-03-02", rows: [row(IN)], session: given, name: "x", cue: null, t: TICKET.ar, gather: "g", start: "s", typeName: (x: string) => x, links: { edit: null, manage: "https://book.example.test/", place: null }, now: NOW }))).toContain("تذكرة الإفطار");
    // the day's card keeps the pass after the bike is back; an earlier day's does not
    const done = [row({ ...IN, status: "done" })];
    expect(card(given, done, { past: true, today: given.date })).toContain("Breakfast pass");
    expect(card(given, done, { past: true, today: "2099-03-09" })).not.toContain("Bean Box");
    // Run for Her's stop is no pass
    const run = ticketSession({ ...satRow, id: "2099-03-04-rh", ride_kind: "runher", breakfast_name: "Bean Box" })!;
    expect(card(run, [row({ ...IN, session_id: run.id })])).not.toContain("Breakfast pass");
  });
});

describe("Run for Her's breakfast spot told at staff's time, at the Jeddah Yacht Club all along (the owner, 2026-10-14)", () => {
  const NOW = Date.parse("2099-10-15T09:00:00Z");
  // what list_sessions gives a runner while the time is ahead: location, route and breakfast blank, the meeting point kept
  const runRow = { id: "2099-10-17-rh", session_date: "2099-10-17", event_kind: "community", ride_kind: "runher", needs_approval: false, hide_queue: true, paid_ride: false, bike_slots: '{"_time":"06:00 - 06:30"}', meet_url: "https://maps.app.goo.gl/run", location: null, reveal_at: "2099-10-16T17:00:00Z", title: "Run for Her" };
  const held = ticketSession(runRow)!;
  const bare = ticketSession({ ...runRow, meet_url: null })!;
  it("is held, names the Jeddah Yacht Club, never the circuit", () => {
    expect(spotHeld(held, NOW)).toBe(true);
    expect(spotHeld(bare, NOW)).toBe(true);
    expect(meetHeld(held, NOW)).toBe(false);
    expect(meetHeld(bare, NOW)).toBe(false); // it always meets at the yacht club
    expect(breakfastFor(held, "en")).toBeNull();
    expect(venueOf(held)).toEqual({ kind: "jyc" });
    expect(venueText(venueOf(bare), TICKET.en)).toBe("Jeddah Yacht Club");
    expect(icsPlace(bare)).toBe("Jeddah Yacht Club");
    const ics = icsFor(bare, "Run for Her - Saturday", icsPlace(bare), new Date(NOW));
    expect(ics).toContain("LOCATION:Jeddah Yacht Club");
    expect(ics).toContain("Breakfast spot: announced Tomorrow · 8 PM");
    expect(ics).not.toContain("Jeddah Corniche Circuit");
    expect(icsFor(held, "x", icsPlace(held), new Date(NOW))).toContain("LOCATION:https://maps.app.goo.gl/run");
  });
  it("its ticket says when the breakfast spot is told and where the run is", () => {
    const html = renderToStaticMarkup(createElement(TicketCard, {
      locale: "en", today: "2099-10-15", rows: [ticketRow({ id: "r1abcdef", session_id: bare.id, session_date: bare.date, session_day: "Saturday", status: "waiting", queue_num: 3, price: 0, paid: false, name: "Ann", type_preference: null })!],
      session: bare, name: "Run for Her", cue: null, t: TICKET.en, gather: "Gathering", start: "Start", typeName: (x: string) => x,
      links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: null }, now: NOW,
    }));
    expect(html).toContain("Breakfast spot: announced Tomorrow · 8 PM");
    expect(html).toMatch(/class="tk-venue[^>]*>Jeddah Yacht Club</);
    expect(html).not.toContain("Jeddah Corniche Circuit");
  });
  it("shows the stop once told", () => {
    const told = ticketSession({ ...runRow, location: "JYC", breakfast_name: "Bean Box" })!;
    expect(spotHeld(told, NOW)).toBe(false);
    expect(breakfastFor(told, "en")?.name).toBe("Bean Box");
  });
});

describe("a Victory Lap ticket (ride_kind 'vlap', 2026-10-17)", () => {
  // As the booking app makes the race: Community members and Victory Lap tag holders, 150 SAR per athlete,
  // nobody approves it, doors then the first heat, at the circuit.
  const vlRow = { id: "2099-10-26-vl", session_date: "2099-10-26", event_kind: "community", ride_kind: "vlap", needs_approval: false, hide_queue: true, open_to_all: false, paid_ride: true, bike_slots: '{"_time":"16:30 - 17:15"}', meet_url: null, location: "JCC", title: "Victory Lap", capacity: 300 };
  const vls = ticketSession(vlRow)!;
  const t = TICKET.en;
  const entry = (o: Record<string, unknown>) => ticketRow({ id: "vl1abcdef", session_id: vls.id, session_date: vls.date, session_day: "Monday", status: "waiting", queue_num: 7, price: 150, paid: false, name: "Sara Ahmed", type_preference: "None", ...o })!;

  it("has no bikes, opens its doors then the first heat, is paid, at the circuit, and has no route", () => {
    expect(vls).toMatchObject({ kind: "vlap", bikes: false, gathers: true, approval: false, free: false, freeRide: false, times: ["16:30", "17:15"] });
    expect(vls.vl).toEqual({ races: ["ws", "ms", "wd", "md", "xd"], divs: ["so", "se", "op", "el"], pair: true, pay: {}, share: {} });
    expect(venueText(venueOf(vls), t)).toBe("Jeddah Corniche Circuit");
    expect(meetsAt(vls)).toBe(false);
    expect(ticketRoute(vls, new Map())).toBeNull();
    expect(countdownMoments(vls, vls.date).map((x) => x[1])).toEqual(["gather", "start"]);
    expect(ticketStages([row({ status: "active" })], vls.bikes, null, "en").stages.map((x) => x.key)).toEqual(["booked", "in", "done"]);
    expect(icsFor(vls, "Victory Lap - Monday", icsPlace(vls))).not.toMatch(/bike rental/i);
    // a ride without the settings column reads every race open
    expect(ticketSession({ ...vlRow, vl: { races: ["ws", "bad"], divs: "x", pair: false, pay: { en: "Pay by link" } } })!.vl).toEqual({ races: ["ws"], divs: ["so", "se", "op", "el"], pair: false, pay: { en: "Pay by link" }, share: {} });
    expect(ticketSession(jccRow)!.vl).toBeNull();
  });

  it("reads an athlete's place: the race, division, T-shirt, 5 km time, and a team only on Doubles", () => {
    expect(entry({ vl: { race: "wd", div: "op", shirt: "m", t5k: "u20", team: "vl-4k7q" } }).vl).toEqual({ race: "wd", div: "op", shirt: "M", t5k: "u20", team: "VL-4K7Q", pair: false });
    expect(entry({ vl: '{"race":"ws","div":"so","shirt":"XL","team":"VL-ABCD"}' }).vl).toEqual({ race: "ws", div: "so", shirt: "XL", t5k: null, team: null, pair: false });
    expect(entry({ vl: { race: "xd", div: "el", shirt: "S", pair: true } }).vl).toMatchObject({ team: null, pair: true });
    expect(entry({ vl: { race: "zz", div: "zz", shirt: "XXXL", t5k: "fast" } }).vl).toEqual({ race: null, div: null, shirt: null, t5k: null, team: null, pair: false });
    expect(entry({}).vl).toBeNull();
    expect(entry({ vl: "not json" }).vl).toBeNull();
  });

  it("makes a Singles and a Doubles place on the same race two tickets, each with its own rows", () => {
    const rows = [
      { id: "s1", session_id: vls.id, session_date: "2099-10-26", status: "waiting", queue_num: 3, vl: { race: "ws", div: "so", shirt: "S" } },
      { id: "d1", session_id: vls.id, session_date: "2099-10-26", status: "waiting", queue_num: 9, vl: { race: "xd", div: "op", shirt: "S", team: "VL-AB12" } },
      { id: "j", session_id: "j1", session_date: "2099-10-25", status: "waiting", queue_num: 1 },
    ];
    const g = ticketGroups(rows, "2099-10-20");
    expect(g.map((x) => [x.key, x.rows.map((r) => r.id)])).toEqual([["j1", ["j"]], [`${vls.id}|d`, ["d1"]], [`${vls.id}|s`, ["s1"]]]);
    expect(new Set(g.map((x) => x.key)).size).toBe(3);
    // tonight: a Singles place done stays a past card while the Doubles one is still to race
    const tonight = doneToday([{ ...rows[0], status: "done" }, rows[1]], "2099-10-26");
    expect(tonight.map((x) => x.key)).toEqual([`${vls.id}|s`]);
  });

  it("draws the card: Athlete number, the race and division, the team's code and partner, T-shirt, 5 km time and the ticket question", () => {
    const card = (r: Record<string, unknown>, o: { partners?: Map<string, string> | null; s?: typeof vls; past?: boolean } = {}) => renderToStaticMarkup(createElement(TicketCard, {
      locale: "en", today: "2099-10-20", rows: [entry(r)], session: o.s ?? vls, name: "Victory Lap", cue: null, t, gather: "Gathering", start: "Start", typeName: (x: string) => x,
      links: { edit: "https://book.example.test/?ev=vlap", manage: "https://book.example.test/?tab=bookings", place: "https://maps.app.goo.gl/jcc" }, now: Date.parse("2099-10-20T09:00:00Z"),
      vlPartners: o.partners ?? null, past: o.past ?? false,
    }));
    const dbl = card({ vl: { race: "xd", div: "op", shirt: "M", t5k: "m2030", team: "VL-4K7Q" } });
    expect(dbl).toContain("Athlete number");
    expect(dbl).not.toContain("Queue number");
    expect(dbl).toMatch(/class="tk-type tk-vl">Mixed Doubles · Open</);
    expect(dbl).toContain("Team code");
    expect(dbl).toContain(">VL-4K7Q<");
    expect(dbl).toContain("Waiting for your partner. Send them the code.");
    expect(dbl).toContain("Open · 6.1 km");
    expect(dbl).toContain("T-shirt size: M");
    expect(dbl).toContain("5 km time: 20 to 30 min");
    // a database without the ticket question yet (no vl_ticket column) asks nothing
    expect(dbl).not.toContain("Do you already have a ticket");
    expect(dbl).not.toContain("Payment:");
    expect(dbl).toContain("/site/victory-lap-dark.webp");
    expect(dbl).toContain("Jeddah Corniche Circuit");
    // never the booth, a bike, a helmet, Edit or a move; its details change in the booking app
    expect(dbl).not.toContain("Pay at the booth");
    expect(dbl).not.toContain("You pay at the booth");
    expect(dbl).not.toContain("Helmets");
    expect(dbl).not.toContain(">Edit<");
    expect(dbl).not.toContain("Move to another date");
    expect(dbl).toContain(">Change details<");
    expect(dbl).toContain(">Cancel<");
    // the partner by first name once they joined (customer_vl_teams)
    expect(card({ vl: { race: "xd", div: "op", shirt: "M", team: "VL-4K7Q" } }, { partners: new Map([["vl1abcdef", "Omar"]]) })).toContain("With Omar");
    // "Do you already have a ticket, or would you like to buy one?" (2026-10-23): unanswered, both answers
    const ask = card({ vl: { race: "ws", div: "so", shirt: "S" }, vl_ticket: null });
    expect(ask).toContain("Do you already have a ticket, or would you like to buy one?");
    expect(ask).toContain(">I already have a ticket<");
    expect(ask).toContain(">I’d like to buy one<");
    expect(card({ vl: { race: "ws", div: "so", shirt: "S" }, vl_ticket: "have" })).toContain("You have a ticket for the race.");
    const buy = card({ vl: { race: "ws", div: "so", shirt: "S" }, vl_ticket: "buy" });
    expect(buy).toContain("Transfer the ticket price and upload the receipt to complete your ticket.");
    expect(buy).toContain(">Upload receipt<");
    expect(buy).toContain(">Change<");
    expect(card({ vl: { race: "ws", div: "so", shirt: "S" }, vl_ticket: "buy", vl_receipt_at: "2099-10-21T10:00:00Z", paid: true })).toContain("Receipt confirmed. Your ticket is paid.");
    const sent = card({ vl: { race: "ws", div: "so", shirt: "S" }, vl_ticket: "buy", vl_receipt_at: "2099-10-21T10:00:00Z" });
    expect(sent).toContain("Receipt sent. Our team will check it and confirm your ticket.");
    expect(sent).not.toContain("Your ticket is paid");
    // nothing on the waitlist, on a past card, or on a place staff marked paid with no answer
    expect(card({ vl: { race: "ws", div: "so", shirt: "S" }, vl_ticket: null, status: "waitlist" })).not.toContain("Do you already have a ticket");
    expect(card({ vl: { race: "ws", div: "so", shirt: "S" }, vl_ticket: null }, { past: true })).not.toContain("Do you already have a ticket");
    expect(card({ vl: { race: "ws", div: "so", shirt: "S" }, vl_ticket: null, paid: true })).not.toMatch(/ticket for the race|Do you already have a ticket|upload the receipt/);
    // Singles: no team; asked for a partner: our team finds one
    const solo = card({ vl: { race: "ws", div: "so", shirt: "S" }, paid: true });
    expect(solo).not.toContain("Team code");
    expect(solo).toContain("Sprint Open · 4 km");
    expect(card({ vl: { race: "wd", div: "el", shirt: "S", pair: true } })).toContain("Looking for a partner: our team will pair you and let you know.");
  });

  it("has its words in Arabic, Victory Lap's name in Arabic letters", () => {
    const a = TICKET.ar;
    expect(a.athleteNumber).toBe("رقم الرياضي");
    expect(a.vlRaces.xd).toBe("زوجي مختلط");
    expect(a.vlWithPartner("عمر")).toBe("مع عمر");
    expect(a.vtQ).toBe("هل لديك تذكرة بالفعل، أم المطلوب شراء واحدة؟");
    for (const v of [...Object.values(a.vlRaces), a.vlTeamCode, a.vlWaitPartner, a.vlPairWait, a.vlEdit]) expect(v).not.toMatch(/Victory|[A-Za-z]{3,}/);
    // the divisions are Kamin Sports' names: in Arabic in Arabic, in English in every other language, as the booking app keeps them
    expect(vlDivName("el", "ar")).toBe("النخبة");
    expect(vlDivName("el", "fr")).toBe("Elite");
    expect(vlDivName("so", "zh")).toBe("Sprint Open");
  });

  // Victory Lap 2nd Edition (the booking app, 2026-12-27; Saturday 2 January 2027): the same kind, its own divisions
  describe("the 2nd edition", () => {
    const VL2 = { races: ["ws", "ms", "wd", "md", "xd"], divs: ["so", "op", "el"], pair: true, ed: 2 };
    const row2 = { ...vlRow, id: "2027-01-02-vl", session_date: "2027-01-02", bike_slots: '{"_time":"16:00"}', title: "Victory Lap 2nd Edition", title_ar: "فيكتوري لاب النسخة الثانية", vl: VL2 };
    const s2 = ticketSession(row2)!;

    it("is told by the date's mark (sessions.vl.ed) or, with no session row, by the date's id", () => {
      expect(VL_ED2_IDS).toEqual(["2027-01-02-vl"]);
      expect(vlEdOf(VL2)).toBe(2);
      expect(vlEdOf(JSON.stringify(VL2), "2099-01-01-vl")).toBe(2);
      expect(vlEdOf({ ed: "2" })).toBe(2);
      expect(vlEdOf(null, "2027-01-02-vl")).toBe(2);
      expect(vlEdOf(undefined, "2026-10-26-vl")).toBe(1);
      expect(vlEdOf({ ed: 1 })).toBe(1);
      expect(vlEdOf({ ed: 3 })).toBe(1);
      expect(vlEdOf(null)).toBe(1);
      expect(vlEdOf(vlConfig(VL2))).toBe(2); // the settings as read keep the mark
      expect(vlConfig(null).ed).toBeUndefined();
    });
    it("has three divisions under its own names and distances: Sprint 4 km, Open 6 km, Elite 6 km", () => {
      expect(vlDivName("so", "en", 2)).toBe("Sprint");
      expect(vlDivName("so", "ar", 2)).toBe("سبرنت");
      expect(vlDivName("so", "fr", 2)).toBe("Sprint");
      expect([vlDivName("op", "en", 2), vlDivName("el", "en", 2), vlDivName("op", "ar", 2), vlDivName("el", "ar", 2)]).toEqual(["Open", "Elite", "مفتوح", "النخبة"]);
      expect(vlDivNames("en", 2)).toMatchObject({ so: "Sprint", op: "Open", el: "Elite" });
      expect([vlDivKm("so", 2), vlDivKm("op", 2), vlDivKm("el", 2)]).toEqual([4, 6, 6]);
      // the first edition's stay as they were
      expect([vlDivKm("so"), vlDivKm("se"), vlDivKm("op"), vlDivKm("el")]).toEqual([4, 4, 6.1, 6.1]);
      expect(vlDivNames("en")).toEqual({ so: "Sprint Open", se: "Sprint Elite", op: "Open", el: "Elite" });
    });
    it("defaults to its own divisions when none are set, and never lists Sprint Elite", () => {
      expect(vlConfig({ ed: 2 }).divs).toEqual(["so", "op", "el"]);
      expect(vlConfig(null, "2027-01-02-vl")).toMatchObject({ divs: ["so", "op", "el"], ed: 2 });
      expect(vlConfig({ ed: 2, divs: ["so", "se", "el"] }).divs).toEqual(["so", "el"]);
      expect(vlConfig(null, "2026-10-26-vl").divs).toEqual(["so", "se", "op", "el"]);
      expect(s2.vl).toEqual({ races: ["ws", "ms", "wd", "md", "xd"], divs: ["so", "op", "el"], pair: true, pay: {}, share: {}, ed: 2 });
      expect(ticketSession({ ...row2, vl: null })!.vl).toMatchObject({ divs: ["so", "op", "el"], ed: 2 }); // by its id
    });
    it("has one time: a start, never a gathering", () => {
      expect(s2).toMatchObject({ kind: "vlap", gathers: true, times: ["16:00", "16:00"], title: "Victory Lap 2nd Edition" });
      expect(countdownMoments(s2, s2.date)).toEqual([[Date.parse("2027-01-02T16:00:00+03:00"), "start"]]);
      expect(timesText(s2.times, s2.gathers, (x) => fmtClock(x, "en"), { gather: "Gathering", start: "Start" })).toBe("4 PM");
    });
    it("draws the ticket with the edition's division name and distance", () => {
      const card = (r: Record<string, unknown>, s: typeof s2, today = "2026-12-28") => renderToStaticMarkup(createElement(TicketCard, {
        locale: "en", today, rows: [ticketRow({ id: "vl2abcdef", session_id: s.id, session_date: s.date, session_day: "Saturday", status: "waiting", queue_num: 7, price: 150, paid: false, name: "Sara Ahmed", type_preference: "None", ...r })!],
        session: s, name: "Victory Lap 2nd Edition", cue: null, t, gather: "Gathering", start: "Start", typeName: (x: string) => x,
        links: { edit: "https://book.example.test/?ev=vlap", manage: "https://book.example.test/?tab=bookings", place: "https://maps.app.goo.gl/jcc" }, now: Date.parse("2026-12-28T09:00:00Z"), vlPartners: null,
      }));
      const sprint = card({ vl: { race: "ws", div: "so", shirt: "S" } }, s2);
      expect(sprint).toMatch(/class="tk-type tk-vl">Women’s Singles · Sprint</);
      expect(sprint).toContain("Sprint · 4 km");
      expect(sprint).not.toContain("Sprint Open");
      expect(sprint).toContain("Victory Lap 2nd Edition");
      expect(sprint).not.toMatch(/Gathering|undefined/);
      const open = card({ vl: { race: "xd", div: "op", shirt: "M", team: "VL-4K7Q" } }, s2);
      expect(open).toContain("Open · 6 km");
      expect(open).not.toContain("6.1 km");
      expect(card({ vl: { race: "ms", div: "el", shirt: "M" } }, s2)).toContain("Elite · 6 km");
      // the first edition's ticket reads as before
      const one = card({ session_id: vls.id, session_date: vls.date, vl: { race: "ws", div: "so", shirt: "S" } }, vls as typeof s2, "2099-10-20");
      expect(one).toContain("Sprint Open · 4 km");
      expect(card({ session_id: vls.id, session_date: vls.date, vl: { race: "ms", div: "el", shirt: "M" } }, vls as typeof s2, "2099-10-20")).toContain("Elite · 6.1 km");
    });

    // Paid on the organiser's website (the booking app's _vkTkHtml, 2026-12-28): the date's settings hold the link
    // (sessions.vl.pay_url), MicroMobility takes no money. TESTCODE30 stands for the members' code, which is in no file.
    describe("paid on the organiser's website", () => {
      const PAY = "https://www.kaminsports.sa/events/victory-lap-2nd-edition/register";
      const kRow = { ...row2, paid_ride: false, price: null, vl: { ...VL2, pay_url: PAY } };
      const k2 = ticketSession(kRow)!;
      const card = (r: Record<string, unknown>, s: typeof k2, o: { code?: { code: string; pct: number } | null; past?: boolean; noQ?: boolean } = {}) => renderToStaticMarkup(createElement(TicketCard, {
        locale: "en", today: "2026-12-28", rows: [ticketRow({ id: "vl2abcdef", session_id: s.id, session_date: s.date, session_day: "Saturday", status: "waiting", queue_num: 7, price: 0, paid: false, name: "Sara Ahmed", type_preference: "None", vl: { race: "ws", div: "so", shirt: "S" }, ...(o.noQ ? {} : { vl_ticket: null }), ...r })!],
        session: s, name: "Victory Lap 2nd Edition", cue: null, t, gather: "Gathering", start: "Start", typeName: (x: string) => x,
        links: { edit: "https://book.example.test/?ev=vlap", manage: "https://book.example.test/?tab=bookings", place: "https://maps.app.goo.gl/jcc" }, now: Date.parse("2026-12-28T09:00:00Z"), vlPartners: null,
        past: o.past ?? false, ...("code" in o ? { vlCode: o.code } : {}),
      }));
      const MONEY = /IBAN|Riyad Bank|Sports Fitness Unit|bank transfer|receipt|Transfer|Amount|Total|tk-total|>Free<|Pay at|Pending|SAR|tk-amt|Do you already have a ticket/;

      it("shows the step still to do with the link, and no bank, price, total, Free or ticket question", () => {
        const html = card({}, k2);
        expect(html).toContain("Still to do: register and pay on Kamin Sports’ website.");
        expect(html).toMatch(new RegExp(`<a class="vt-b solid vk-go" href="${PAY.replace(/[.]/g, "\\.")}" target="_blank" rel="noopener">Register on Kamin Sports</a>`));
        expect(html).toContain(">I have registered and paid<");
        expect(html).not.toMatch(MONEY);
        expect(html).not.toContain("vk-code"); // no code until the database answered one
        // whatever the place's own payment says, and with a later answer
        expect(card({ paid: true }, k2)).toContain("Still to do: register and pay");
        expect(card({ vl_ticket: "buy" }, k2)).toContain("Still to do: register and pay");
        expect(card({ vl_ticket: "buy" }, k2)).not.toMatch(MONEY);
      });
      it("says it is done once the athlete answered, with Change", () => {
        const html = card({ vl_ticket: "have" }, k2);
        expect(html).toContain("You are registered and paid with Kamin Sports.");
        expect(html).toContain(">Change<");
        expect(html).not.toContain("Still to do");
        expect(html).not.toContain("You have a ticket for the race.");
        expect(html).not.toMatch(MONEY);
      });
      it("shows the members' code only when the database answered one", () => {
        const html = card({}, k2, { code: { code: "TESTCODE30", pct: 30 } });
        expect(html).toContain("Community members get 30% off with this code");
        expect(html).toMatch(/<bdi class="vt-v" dir="ltr" translate="no">TESTCODE30<\/bdi>/);
        expect(html).toContain('aria-label="Copy TESTCODE30"');
        for (const none of [card({}, k2, { code: null }), card({}, k2)]) {
          expect(none).not.toContain("TESTCODE30");
          expect(none).not.toContain("% off");
          expect(none).not.toContain("vk-code");
        }
        // done: the step is over, the code is not said on the line
        expect(card({ vl_ticket: "have" }, k2, { code: { code: "TESTCODE30", pct: 30 } })).not.toContain("TESTCODE30");
      });
      it("shows nothing on a past, done or waitlisted place, or on a database without the question", () => {
        for (const [i, html] of [card({}, k2, { past: true }), card({ status: "done" }, k2), card({ status: "waitlist" }, k2), card({}, k2, { noQ: true })].entries()) {
          expect(html, String(i)).not.toContain("Kamin Sports");
          expect(html).not.toMatch(/>Free<|tk-total/);
        }
      });
      // Kamin Sports' Doubles form is ONE registration and payment for both partners (the booking app's _vkCase, 2026-12-28)
      describe("on a Doubles place", () => {
        const team = { race: "xd", div: "op", shirt: "M", team: "VL-4K7Q" }, lone = { race: "wd", div: "op", shirt: "M", pair: true };
        const CODE = { code: { code: "TESTCODE30", pct: 30 } };
        it("with a team code: the team's own words, the link and the members' code as on a Singles place", () => {
          const html = card({ vl: team }, k2, CODE);
          expect(html).toContain("Still to do: one of you registers and pays for the team on Kamin Sports’ website.");
          expect(html).toContain(">Our team is registered and paid<");
          expect(html).toContain(`href="${PAY}" target="_blank" rel="noopener">Register on Kamin Sports</a>`);
          expect(html).toContain("TESTCODE30");
          expect(html).not.toContain("Still to do: register and pay on");
          expect(html).not.toContain(">I have registered and paid<");
          expect(html).not.toMatch(MONEY);
          const done = card({ vl: team, vl_ticket: "have" }, k2, CODE);
          expect(done).toContain("Your team is registered and paid with Kamin Sports.");
          expect(done).not.toContain("You are registered and paid");
          expect(done).toContain(">Change<");
        });
        it("still to be paired: one line alone, no link, no code and no button, whatever was answered", () => {
          for (const a of [null, "buy", "have"]) {
            const html = card({ vl: lone, vl_ticket: a }, k2, CODE);
            expect(html, String(a)).toContain("Our team will pair you with a partner and let you know. Once you are paired, one of you registers and pays for the team on Kamin Sports’ website.");
            expect(html).not.toMatch(/kaminsports|vk-go|vk-code|TESTCODE30|% off|Register on Kamin Sports|registered and paid|Still to do|>Change</);
            expect(html).not.toMatch(MONEY);
          }
          // and nothing at all where a Singles place shows nothing
          expect(card({ vl: lone, status: "waitlist" }, k2, CODE)).not.toContain("Once you are paired");
          expect(card({ vl: lone }, k2, { ...CODE, past: true })).not.toContain("Once you are paired");
        });
        it("is told from the place's own race and team", () => {
          expect(vlKaminCase(null)).toBe("");
          expect(vlKaminCase({ race: null, team: null })).toBe("");
          for (const race of ["ws", "ms"]) expect(vlKaminCase({ race, team: null })).toBe("");
          for (const race of ["wd", "md", "xd"]) {
            expect(vlKaminCase({ race, team: "VL-4K7Q" })).toBe("d");
            expect(vlKaminCase({ race, team: null })).toBe("p");
          }
        });
        it("has its words in every language", () => {
          for (const l of LOCALE_CODES) {
            const w = serverLocalize(TICKET, l);
            for (const k of ["vkSubDbl", "vkDoneDbl", "vkDoneNoteDbl", "vkNeedDbl", "vkPairFirst"] as const) {
              expect(w[k].trim(), `${l} ${k}`).not.toBe("");
              if (l !== "en") expect(w[k], `${l} ${k}`).not.toBe(TICKET.en[k]);
            }
          }
          expect(TICKET.ar.vkDoneDbl).toBe("تم تسجيل فريقنا والدفع");
        });
      });
      it("ignores a link that is not https: the date behaves as the first edition", () => {
        const plain = ticketSession({ ...row2, vl: { ...VL2, pay_url: "http://www.kaminsports.sa/register" } })!;
        expect(plain.vl?.payUrl).toBeUndefined();
        const html = card({ price: 150 }, plain as typeof k2, { code: { code: "TESTCODE30", pct: 30 } });
        expect(html).toContain("Do you already have a ticket, or would you like to buy one?");
        expect(html).toContain(">I already have a ticket<");
        expect(html).not.toMatch(/Kamin Sports|kaminsports|TESTCODE30/);
        // and the first edition's own ticket never shows any of it
        const first = card({ session_id: vls.id, session_date: vls.date, price: 150 }, vls as typeof k2, { code: { code: "TESTCODE30", pct: 30 } });
        expect(first).toContain("Do you already have a ticket, or would you like to buy one?");
        expect(first).not.toMatch(/Kamin Sports|TESTCODE30/);
      });
    });
  });
});

describe("a DEFE 5KM Run ticket (ride_kind 'defe5k', 2026-10-18)", () => {
  // As the booking app makes the run: members only, free, nobody approves it, one start time (7 PM), at the
  // circuit (location JCC) with the meeting point's map link; everyone runs 5 km.
  const dfRow = { id: "2099-10-22-df", session_date: "2099-10-22", event_kind: "community", ride_kind: "defe5k", needs_approval: false, hide_queue: true, open_to_all: false, paid_ride: false, bike_slots: '{"_time":"19:00"}', meet_url: "https://maps.app.goo.gl/defe", location: "JCC", title: "DEFE 5KM Run", capacity: 300 };
  const df = ticketSession(dfRow)!;
  const t = TICKET.en;
  const at = (o: Record<string, unknown>) => ticketRow({ id: "df1abcdef", session_id: df.id, session_date: df.date, session_day: "Thursday", status: "waiting", queue_num: 7, price: 0, paid: false, name: "Test Runner", type_preference: "None", run_km: 5, ...o })!;
  const card = (rows: TicketRow[], o: { today?: string; past?: boolean } = {}) => renderToStaticMarkup(createElement(TicketCard, {
    locale: "en", today: o.today ?? "2099-10-10", rows, session: df, name: "DEFE 5KM Run", cue: null, t, gather: "Gathering", start: "Start", typeName: (x: string) => x, past: o.past,
    links: { edit: "https://book.example.test/?ev=community", manage: "https://book.example.test/?tab=bookings", place: df.meetUrl }, now: Date.parse("2099-10-10T09:00:00Z"),
    wallet: { bookingId: "df1abcdef", groupIds: ["df1abcdef"] },
  }));

  it("has no bikes, no gathering, one start time, is free, and shows its number", () => {
    expect(df).toMatchObject({ kind: "defe5k", bikes: false, gathers: false, approval: false, free: true, times: ["19:00", "19:00"], location: "JCC" });
    expect(isDefe(df)).toBe(true);
    expect(codeReady([row({})], df)).toBe(true);
    expect(bookingRef(row({ sessionId: df.id, queueNum: 7 }), df)).toBe("MMC-7-q1abcd");
    expect(venueText(venueOf(df), t)).toBe("Jeddah Corniche Circuit");
    expect(meetsAt(df)).toBe(true);
    expect(icsPlace(df)).toBe("https://maps.app.goo.gl/defe");
    // the calendar runs two hours from the start, never a whole day
    const ics = icsFor(df, "DEFE 5KM Run", icsPlace(df), new Date("2099-10-01T00:00:00Z"));
    expect(ics).toContain("DTSTART:20991022T160000Z");
    expect(ics).toContain("DTEND:20991022T180000Z");
    expect(countdownMoments(df, df.date)).toEqual([[Date.parse("2099-10-22T19:00:00+03:00"), "start"]]);
  });
  it("reads the runner's answer to the race question: yes, no, or none yet", () => {
    expect(at({ race_reg: "yes" }).raceReg).toBe("yes");
    expect(at({ race_reg: "no" }).raceReg).toBe("no");
    for (const v of [null, undefined, "", "maybe", true]) expect(at({ race_reg: v }).raceReg, String(v)).toBeNull();
    expect(at({}).runKm).toBe(5);
  });
  it("asks the race question on a place still to run, never once done or past, never on another kind", () => {
    expect(raceRegAsked(at({}), df, "2099-10-10")).toBe(true);
    expect(raceRegAsked(at({ status: "waitlist" }), df, "2099-10-22")).toBe(true);
    expect(raceRegAsked(at({ status: "active" }), df, "2099-10-22")).toBe(true);
    expect(raceRegAsked(at({ status: "done" }), df, "2099-10-22")).toBe(false);
    expect(raceRegAsked(at({}), df, "2099-10-23")).toBe(false);
    expect(raceRegAsked(at({}), jcc, "2099-10-10")).toBe(false);
    expect(raceRegAsked(undefined, df, "2099-10-10")).toBe(false);
  });
  it("draws Defe's ticket: runner number, 5 km, 7 PM at the circuit, the kit and race lines, no inline question, cancel only, no wallet pass", () => {
    const html = card([at({})]);
    expect(html).toContain("tk-card ev-defe5k");
    expect(html).toContain("/site/defe-logo.svg");
    expect(html).toContain("Runner number");
    expect(html).toMatch(/class="tk-type tk-km">5 km</);
    expect(html).toMatch(/<bdi dir="ltr" translate="no">7 PM<\/bdi>/);
    expect(html).not.toContain("7 PM – 7 PM");
    expect(html).toContain("Jeddah Corniche Circuit");
    expect(html).toContain("Kit collection");
    expect(html).toContain("Jeddah Park · Wed 21 Oct · 4–10 PM");
    expect(html).toContain("Jeddah Corniche Circuit · Thu 22 Oct · 7 PM");
    // unanswered, the unskippable pop-up asks it (RaceGate, 2026-10-18), not the ticket
    expect(html).not.toContain("Have you registered for the race?");
    expect(html).not.toContain("Register for the race<");
    expect(html).toMatch(/href="https:\/\/maps\.app\.goo\.gl\/defe"[^>]*>.*?Meeting point/);
    expect(html).not.toContain("Helmets");
    expect(html).not.toContain(">Edit<");
    expect(html).not.toContain("Move to another date");
    expect(html).toContain(">Cancel<");
    expect(html).not.toContain("tk-wallet");
  });
  it("shows the members' code and the way to Defe's registration page after No, and the note with Change after Yes", () => {
    const no = card([at({ race_reg: "no" })]);
    expect(no).toContain("Register through Defe to take part in the race.");
    // the discount code, above the Register button, bold and left to right
    expect(no).toContain('<p class="tk-rr-code">Use discount code <strong dir="ltr">MICRO50</strong> for 50% off, for the first 50 members.</p>');
    expect(no.indexOf("tk-rr-code")).toBeLessThan(no.indexOf("tk-rr-link"));
    expect(card([at({})])).not.toContain("MICRO50"); // not before the answer is No
    expect(no).toContain(`href="${DEFE_RACE_URL.replace(/&/g, "&amp;")}"`);
    expect(no).toMatch(/target="_blank" rel="noopener"[^>]*>Register for the race</);
    expect(no).toMatch(/aria-pressed="true"[^>]*>No</);
    const yes = card([at({ race_reg: "yes" })]);
    expect(yes).toContain("You told us you are registered for the race through Defe website.");
    expect(yes).toContain(">Change<");
    expect(yes).not.toContain("Have you registered for the race?");
  });
  it("leaves the question and the race lines off a done place and a past card", () => {
    const done = card([at({ status: "done" })], { today: "2099-10-22" });
    expect(done).not.toContain("Have you registered for the race?");
    const past = card([at({ status: "done" })], { today: "2099-10-22", past: true });
    expect(past).not.toContain("Kit collection");
    expect(past).not.toContain("Have you registered for the race?");
  });
  it("has the booking app's words in Arabic", () => {
    expect(TICKET.ar.defeRegQ).toBe("هل سجّلت في السباق؟");
    expect(TICKET.ar.defeRegYesNote).toBe("سبق أن أكّدت تسجيلك في السباق عبر موقع دفء.");
    expect(TICKET.ar.defeKitTxt).toBe("جدة بارك · الأربعاء 21 أكتوبر · 4\u00a0م - 10\u00a0م");
    expect(DEFE_RACE_URL).toBe("https://in.njuko.com/defe5k?utm_id=97760_v0_s00_e0_tv5");
    expect(DEFE_RACE_CODE).toBe("MICRO50");
    expect(TICKET.ar.defeRegNoNote).toBe("المشاركة في السباق تتطلب التسجيل عبر دفء.");
    expect(TICKET.ar.defeRegCode).toBe("رمز الخصم {0} يمنح خصم 50%، لأول 50 عضوًا.");
  });
});

describe("a yoga ticket (ride_kind 'yoga', 2026-11-12)", () => {
  // As the booking app makes it (supabase/checks/yoga-session-2026-11-21.sql): members only, free, nobody approves it, a
  // start and an end (4 to 5:30 PM), at SILKDEER with its map; one place per account.
  const MAP = "https://maps.app.goo.gl/TfCSEPEPxA4C5f7d7";
  const ygRow = { id: "2099-11-21-yg", session_date: "2099-11-21", event_kind: "community", ride_kind: "yoga", needs_approval: false, hide_queue: true, open_to_all: false, paid_ride: false, bike_slots: '{"_time":"16:00 - 17:30"}', meet_url: MAP, location: "SILKDEER", title: null, capacity: 15 };
  const yg = ticketSession(ygRow)!;
  const t = TICKET.en;
  const at = (o: Record<string, unknown> = {}) => ticketRow({ id: "yg1abcdef", session_id: yg.id, session_date: yg.date, session_day: "Saturday", status: "waiting", queue_num: 3, price: 0, paid: false, name: "Test Member", type_preference: "None", ...o })!;
  const card = (rows: TicketRow[], o: { today?: string; past?: boolean; ar?: boolean } = {}) => renderToStaticMarkup(createElement(TicketCard, {
    locale: o.ar ? "ar" : "en", today: o.today ?? "2099-11-10", rows, session: yg, name: o.ar ? "هاثا يوغا لراكبي الدراجات" : "Hatha Yoga for Cyclists", cue: null, t: o.ar ? TICKET.ar : t, gather: "Gathering", start: "Start", typeName: (x: string) => x, past: o.past,
    links: { edit: "https://book.example.test/?ev=community", manage: "https://book.example.test/?tab=bookings", place: placeLink(yg, "https://dir.example.test/jcc") }, now: Date.parse("2099-11-10T09:00:00Z"),
    wallet: { bookingId: "yg1abcdef", groupIds: ["yg1abcdef"] },
  }));

  it("has no bike and no gathering, a start and an end, is free, and is at SILKDEER with its own map", () => {
    expect(yg).toMatchObject({ kind: "yoga", bikes: false, gathers: false, approval: false, free: true, times: ["16:00", "17:30"], location: "SILKDEER", meetUrl: MAP });
    expect(codeReady([at()], yg)).toBe(true);
    expect(venueText(venueOf(yg), t)).toBe("SILKDEER");
    expect(meetsAt(yg)).toBe(false); // a venue, not a meeting point: its button says Directions
    expect(placeLink(yg, "https://dir.example.test/jcc")).toBe(MAP);
    expect(placeLink({ ...yg, meetUrl: null }, "https://dir.example.test/jcc")).toBe("https://www.google.com/maps/search/?api=1&query=SILKDEER");
    expect(icsPlace(yg)).toBe("SILKDEER");
    // a yoga date with a map and no place's name is at its meeting point, never the circuit
    const noName = { ...yg, location: null };
    expect(venueText(venueOf(noName), t)).toBe("Meeting point");
    expect(icsPlace(noName)).toBe(MAP);
    expect(placeLink(noName, "https://dir.example.test/jcc")).toBe(MAP);
    // the calendar holds its window, 4 to 5:30 PM in Jeddah
    const ics = icsFor(yg, "Hatha Yoga for Cyclists", icsPlace(yg), new Date("2099-11-01T00:00:00Z"));
    expect(ics).toContain("DTSTART:20991121T130000Z");
    expect(ics).toContain("DTEND:20991121T143000Z");
    expect(ics).toContain("LOCATION:SILKDEER");
    expect(ics).not.toMatch(/bike/i);
    // the countdown is to the start alone: no bikes to collect
    expect(countdownMoments(yg, yg.date)).toEqual([[Date.parse("2099-11-21T16:00:00+03:00"), "start"]]);
  });
  it("draws the Sunset Hatha ticket: the mark, a start and an end at SILKDEER, who leads it, the level and what to bring, Free", () => {
    const html = card([at()]);
    expect(html).toContain("tk-card ev-yoga tk-live");
    expect(html).toContain('src="/site/tk/yoga-mark.svg"'); // the booking app's mark of today
    expect(html).toContain("Queue number");
    expect(html).toMatch(/<bdi dir="ltr" translate="no">4 PM - 5:30 PM<\/bdi>/);
    expect(html).toMatch(/class="tk-venue[^>]*>SILKDEER</);
    expect(html).toContain('<p><span class="tk-yg-k">Led by</span><span class="tk-yg-v">Jassim Alsaady</span></p>');
    expect(html).toContain('<span class="tk-yg-k">Level</span><span class="tk-yg-v">All levels, no yoga experience needed</span>');
    expect(html).toContain('<span class="tk-yg-k">Bring</span><span class="tk-yg-v">Your yoga mat, and wear comfortable clothing</span>');
    // a free place: Free for its total, never a price of 0 for each participant
    expect(html).toMatch(/class="tk-total"><span class="tk-total-k">Total<\/span><strong>Free<\/strong>/);
    expect(html).not.toContain("tk-rider-pay");
    expect(html).not.toContain("Riders"); // a ticket for one has no party heading (bk9): its number is said once
    // no bike anywhere in what it says (its markup's class names aside), nor in its calendar entry
    expect(html.replace(/<[^>]*>/g, " ")).not.toMatch(/\b(bike|bikes|ride|rider|riders|Helmets?)\b/i);
    expect(decodeURIComponent(/href="data:text\/calendar;charset=utf-8,([^"]*)"/.exec(html)?.[1] ?? "")).not.toMatch(/\b(bike|bikes|ride|rider|riders)\b/i);
    expect(html).toContain(`href="${MAP}"`);
    expect(html).toContain(">Cancel<");
  });
  it("leaves what to know off a past card, and has the booking app's words in Arabic", () => {
    const past = card([at({ status: "done" })], { today: "2099-11-21", past: true });
    expect(past).not.toContain("tk-yg-know");
    const ar = card([at()], { ar: true });
    expect(ar).toContain("يقدّمها");
    expect(ar).toContain("جاسم الساعدي");
    expect(TICKET.ar.ygLevelV).toBe("جميع المستويات، ولا تلزم خبرة سابقة في اليوغا");
    expect(TICKET.ar.ygBringV).toBe("سجادة اليوغا، مع ارتداء ملابس مريحة");
    expect(ar).toContain("مجاني");
  });
  it("is priced as any other kind when staff make it a paid one: each place's price, and no Free", () => {
    const paid = ticketSession({ ...ygRow, paid_ride: true })!;
    const html = renderToStaticMarkup(createElement(TicketCard, {
      locale: "en", today: "2099-11-10", rows: [at({ price: 50 })], session: paid, name: "Hatha Yoga for Cyclists", cue: null, t, gather: "Gathering", start: "Start", typeName: (x: string) => x,
      links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: null }, now: Date.parse("2099-11-10T09:00:00Z"),
    }));
    // the money said once, beside the Total (bk9 item 2): no amount on a lone rider's row
    expect(html).not.toContain("tk-rider-pay");
    expect(html).toContain("Pay at the booth");
    expect(html).not.toMatch(/<strong>Free<\/strong>/);
  });
});

// The Saturday Social Ride's booking number (the owner, 2026-10-25): shown once the list is out, to a rider on it.
describe("satNumOk", () => {
  const sat = (over: Partial<TicketSession> = {}) => ({ kind: "saturday", approval: true, published: true, ...over }) as TicketSession;
  const r = (over: Partial<TicketRow> = {}) => ({ approval: "approved", status: "waiting", partner: null, ...over }) as TicketRow;
  it("shows it on a published Saturday ride to an approved rider", () => expect(satNumOk([r()], sat())).toBe(true));
  it("hides it before Publish", () => expect(satNumOk([r()], sat({ published: false }))).toBe(false));
  it("hides it from a rider not on the list", () => {
    expect(satNumOk([r({ approval: "pending" })], sat())).toBe(false);
    expect(satNumOk([r({ approval: "rejected" })], sat())).toBe(false);
    expect(satNumOk([r({ status: "waitlist" })], sat())).toBe(false);
    expect(satNumOk([r({ partner: "defe" })], sat())).toBe(false);
  });
  it("hides it on every other ride staff approve", () => expect(satNumOk([r()], sat({ kind: "swim" }))).toBe(false));
});

describe("the Saturday ride's card", () => {
  const t = TICKET.en;
  const satRow = (o: Record<string, unknown>) => ticketSession({ id: "2099-01-10", session_date: "2099-01-10", event_kind: "community", ride_kind: "saturday", needs_approval: true, hide_queue: true, bike_slots: '{"_time":"06:30 - 07:00"}', ...o })!;
  const card = (s: TicketSession, r: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(TicketCard, {
    locale: "en", today: "2099-01-05", rows: [ticketRow({ id: "bk1abcdef", session_id: s.id, session_date: s.date, session_day: "Saturday", status: "waiting", queue_num: 12, price: 0, paid: false, name: "Spec Rider", type_preference: "Road", approval: "approved", ...r })!],
    session: s, name: "Saturday Social Ride", cue: null, t, gather: "Gathering", start: "Start", typeName: (x: string) => x,
    links: { edit: "https://book.example.test/", manage: "https://book.example.test/?tab=bookings", place: "https://maps.app.goo.gl/x" }, now: Date.parse("2099-01-05T09:00:00Z"),
  }));
  it("shows the booking number only once the list is published, to a rider on it", () => {
    expect(card(satRow({}))).not.toContain("#12");
    const out = card(satRow({ hide_queue: false }));
    expect(out).toContain("Booking number");
    expect(out).toContain("#12");
    expect(out).not.toContain("Edit");
    expect(card(satRow({ hide_queue: false }), { approval: "pending" })).not.toContain("#12");
  });
});

describe("men only, women only or mixed on the ticket (the owner, 2026-10-27)", () => {
  const t = TICKET.en;
  const pool = (o: Record<string, unknown> = {}) => ticketSession({ id: "2099-01-12-sw", session_date: "2099-01-12", event_kind: "community", ride_kind: "swim", needs_approval: true, hide_queue: false, bike_slots: '{"_time":"18:00 - 19:30"}', ...o })!;
  const card = (s: TicketSession, past = false, words = t) => renderToStaticMarkup(createElement(TicketCard, {
    locale: "en", today: "2099-01-05", past, rows: [ticketRow({ id: "bk2abcdef", session_id: s.id, session_date: s.date, session_day: "Tuesday", status: "waiting", price: 0, paid: false, name: "Spec Swimmer", type_preference: "None", approval: "approved" })!],
    session: s, name: "Triathlon Pool Session", cue: null, t: words, gather: "Gathering", start: "Start", typeName: (x: string) => x,
    links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: null }, now: Date.parse("2099-01-05T09:00:00Z"),
  }));
  it("reads the session's rule, and a read without the column as mixed", () => {
    expect(pool({ gender_only: "female" }).gender).toBe("female");
    expect(pool({ gender_only: "male" }).gender).toBe("male");
    expect(pool().gender).toBeNull();
  });
  it("names it on a chip: Women only, Men only, or Mixed on a pool session open to both", () => {
    expect(card(pool({ gender_only: "female" }))).toContain('<span class="sg-chip sg-female">Women only</span>');
    expect(card(pool({ gender_only: "male" }))).toContain('<span class="sg-chip sg-male">Men only</span>');
    expect(card(pool())).toContain('<span class="sg-chip sg-mixed">Mixed</span>');
    expect(card(pool({ gender_only: "female" }), true)).toContain("Women only"); // tonight's past card too
    expect(card(pool({ gender_only: "female" }), false, TICKET.ar)).toContain('<span class="sg-chip sg-female">للنساء فقط</span>');
  });
  it("puts no chip on a session of another kind open to both", () => {
    expect(card(pool({ ride_kind: "saturday" }))).not.toContain("sg-chip");
    expect(card(pool({ ride_kind: "saturday", gender_only: "female" }))).toContain("Women only"); // one for a single gender says so, of any kind
  });
});

// The owner, 2026-11-03: a circuit night's waitlist collects from 9:15 PM, and the ticket says it is waitlisted.
describe("a circuit night's waitlist", () => {
  const jccS = ticketSession(jccRow)!;
  const row = (id: string, status: "waiting" | "waitlist", q: number, w: number | null) => ({
    id, sessionId: "j1", date: "2099-03-01", day: "Sunday", queueNum: q, status, waitlistNum: w, approval: null, price: 75, paid: false,
    name: "Rider " + q, type: "Road", checkedInAt: null, checkedOutAt: null, rideDuration: null, bikeId: null, addonLines: [], runKm: null,
  });
  const card = (rows: ReturnType<typeof row>[], s = jccS) => renderToStaticMarkup(createElement(TicketCard, {
    locale: "en", today: "2099-02-01", rows, session: s, name: "Open Sports Day", cue: null, t: TICKET.en, gather: "Gathering", start: "Start", typeName: (x: string) => x,
    links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: null }, now: Date.parse("2099-02-01T09:00:00Z"),
  }));

  it("is a quarter of an hour after the start, and only on the circuit", () => {
    expect(wlCollectTime(jccS)).toBe("21:15");
    expect(wlCollectTime({ ...jccS, kind: "petromin" })).toBeNull();
    expect(wlCollectTime({ ...jccS, times: null })).toBeNull();
    expect(wlCollectTime(undefined)).toBeNull();
  });
  it("says 9:15 PM under a solid band, and not the riders' 8:15 PM", () => {
    const html = card([row("w", "waitlist", 12, 3)]);
    expect(html).toContain("tk-label wl solid");
    expect(html).toContain("Waitlisted riders collect bikes from 9:15 PM");
    expect(html).not.toContain("8:15");
  });
  it("keeps 8:15 PM for a rider with a place", () => {
    const html = card([row("a", "waiting", 2, null)]);
    expect(html).toContain("Collect bikes from 8:15 PM");
    expect(html).not.toContain("tk-wl-collect");
  });
  it("says 9:15 PM on the waitlisted rider's own row in a mixed party", () => {
    const html = card([row("a", "waiting", 2, null), row("w", "waitlist", 12, 3)]);
    expect(html).toContain("Collect bikes from 8:15 PM");
    expect(html.match(/tk-wl-collect row/g)).toHaveLength(1);
  });
  it("leaves another ride's waitlist as it was", () => {
    const html = card([row("w", "waitlist", 12, 3)], { ...jccS, kind: "petromin" });
    expect(html).toContain("tk-label wl");
    expect(html).not.toContain("tk-label wl solid");
    expect(html).not.toContain("tk-wl-collect");
  });
  // The owner, 2026-11-10: staff set the waitlist's time on the session (bike_slots._wlCollect).
  it("takes the time staff set on the session, and none when they emptied the box", () => {
    const at = (slots: Record<string, unknown>, ride_kind: string | null = null) => ticketSession({ ...jccRow, ride_kind, event_kind: ride_kind ? "community" : null, bike_slots: JSON.stringify({ _time: "21:00 - 23:00", _collect: "20:15", ...slots }) })!;
    expect(wlCollectTime(at({ _wlCollect: "21:40" }))).toBe("21:40");
    expect(wlCollectTime(at({ _wlCollect: "9:30" }))).toBe("09:30");
    expect(wlCollectTime(at({ _wlCollect: "" }))).toBeNull();
    expect(wlCollectTime(at({ _wlCollect: "<x>" }))).toBeNull();
    expect(wlCollectTime(at({}))).toBe("21:15");
    const html = card([row("w", "waitlist", 12, 3)], at({ _wlCollect: "21:40" }));
    expect(html).toContain("Waitlisted riders collect bikes from 9:40 PM");
    expect(html).not.toContain("9:15");
  });
  // The owner, 2026-11-10: "don't tell customers how much is their number in line in waiting list or anywhere else".
  it("never says which number in the line a waitlisted rider is", () => {
    for (const rows of [[row("w", "waitlist", 12, 3)], [row("a", "waiting", 2, null), row("w", "waitlist", 12, 3)]]) {
      const html = card(rows);
      expect(html).not.toMatch(/in line:|number \d+ in line|number 3/i);
      expect(html).not.toContain("In line");
    }
    // a waitlist leads with its state, no big number and no explanation paragraph (bk9 item 5); its code stays
    const wl = card([row("w", "waitlist", 12, 3)]);
    expect(wl).toContain("tk-wl-lead");
    expect(wl).not.toMatch(/class="tk-num /);
    expect(wl).not.toContain("You’re in line for a place.");
    expect(wl).toContain('class="tk-qr"');
  });
});

// The owner, 2026-11-08: "when a code is used show it besides the booking and what type of code it is with a logo" (the
// booking app's _codeRowHtml): the row that used a code says its kind, with the kind's mark, and the code.
describe("the code a booking used", () => {
  const jccS = ticketSession(jccRow)!;
  const at = (o: Record<string, unknown>) => ticketRow({ id: "c1abcdef", session_id: "j1", session_date: "2099-03-01", session_day: "Sunday", status: "waiting", queue_num: 4, price: 28.75, paid: false, name: "Ann", type_preference: "Hybrid", ...o })!;
  const card = (rows: TicketRow[], locale = "en") => renderToStaticMarkup(createElement(TicketCard, {
    locale, today: "2099-02-01", rows, session: jccS, name: "Open Sports Day", cue: null, t: locale === "ar" ? TICKET.ar : TICKET.en, gather: "Gathering", start: "Start", typeName: (x: string) => x,
    links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: null }, now: Date.parse("2099-02-01T09:00:00Z"),
  }));

  it("reads the codes off the row, and their kind off the code", () => {
    expect(at({ promo_code: "RW-K7MQ2X-4FZ" }).promoCode).toBe("RW-K7MQ2X-4FZ");
    expect(at({ promo_code: "<x>" }).promoCode).toBeNull();
    expect(at({ ride_code: "IMC" }).rideCode).toBe("IMC");
    expect(["RW-A", "rf-b", "RB-C", "BD-D", "VL-E", "vl-1a2b3c4d", "WP-1A2B3C4D", "SUMMER10"].map(codeKindOf)).toEqual(["rw", "rf", "rb", "bd", "vl", "vl", "wp", "promo"]);
  });

  it("names the kind beside its mark on the row that used it, and nothing on a row without one", () => {
    const html = card([at({ promo_code: "RW-K7MQ2X-4FZ" }), at({ id: "c2abcdef", queue_num: 5, name: "Ben", price: 57.5 })]);
    expect(html).toContain("tk-code-tag ck-rw");
    expect(html).toContain("Referral discount");
    expect(html).toContain("RW-K7MQ2X-4FZ");
    expect(html.match(/class="tk-code"/g)).toHaveLength(1);
    expect(card([at({ promo_code: "BD-1A2B3C4D", price: 0 })], "ar")).toContain("ركوبة مجانية للتبرع بالدم");
    // a volunteer's free ride for an event worked (VL-, 2026-11-09), with its own mark and name
    const vl = card([at({ promo_code: "VL-1A2B3C4D", price: 0 })]);
    expect(vl).toContain("tk-code-tag ck-vl");
    expect(vl).toContain("Volunteer free ride");
    expect(card([at({ promo_code: "VL-1A2B3C4D", price: 0 })], "ar")).toContain("ركوبة مجانية للتطوع");
    expect(card([at({ ride_code: "IMC", price: 0 })])).toContain("Ride code");
  });

  // a ride code's tag picture beside the code (my_ride_code_tags, rentals 20261207160000; the user, 2026-12-07)
  it("draws a ride code's tag picture beside the code, and only a well-formed one", () => {
    const PNG = "data:image/png;base64,iVBORw0KGgo=";
    expect(codeTagsOf([{ code: "IMC", logo: PNG }, { code: "BAD", logo: "javascript:x" }, { code: "N", logo: null }, null])).toEqual({ IMC: PNG });
    expect(codeTagsOf(null)).toEqual({});
    const withTag = (tags: Record<string, string> | null) => renderToStaticMarkup(createElement(TicketCard, {
      locale: "en", today: "2099-02-01", rows: [at({ ride_code: "IMC", price: 0 })], session: jccS, name: "Open Sports Day", cue: null, t: TICKET.en, gather: "Gathering", start: "Start", typeName: (x: string) => x,
      links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: null }, now: Date.parse("2099-02-01T09:00:00Z"), codeTags: tags,
    }));
    expect(withTag({ IMC: PNG })).toContain(`<img class="tk-code-logo" src="${PNG}"`);
    expect(withTag({ OTHER: PNG })).not.toContain("tk-code-logo");
    expect(withTag(null)).not.toContain("tk-code-logo");
  });
});


// The owner, 2026-11-12: "change the qr code of the booking card to orange when its checked in but not paid and green
// when its paid" (the booking app's _qrTone).
describe("the code's colour says paid or owed", () => {
  const s = ticketSession(jccRow)!;
  const card = (rows: TicketRow[], today = "2099-02-01") => renderToStaticMarkup(createElement(TicketCard, {
    locale: "en", today, rows, session: s, name: "Open Sports Day", cue: null, t: TICKET.en, gather: "Gathering", start: "Start", typeName: (x: string) => x,
    links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: null }, now: Date.parse("2099-02-01T09:00:00Z"),
  }));
  const ink = (html: string) => html.match(/<path d="M[^"]*" fill="(#[0-9a-f]+)"/)?.[1];

  it("is green once paid, orange once checked in and owing, the dark ink otherwise", () => {
    expect(qrTone([row({ status: "waiting", paid: false })], false)).toBe(null);
    expect(qrTone([row({ status: "active", paid: false })], false)).toBe("due");
    expect(qrTone([row({ status: "active", paid: true })], false)).toBe("paid");
    expect(qrTone([row({ status: "waiting", paid: true })], false)).toBe("paid"); // paid before the ride
    // a party: one checked in and owing is orange; one paid and one still to come stays dark
    expect(qrTone([row({ status: "active" }), row({ status: "waiting", paid: true })], false)).toBe("due");
    expect(qrTone([row({ status: "active", paid: true }), row({ status: "waiting" })], false)).toBe(null);
    // a seat on the waitlist owes nothing yet; nothing owed on a free ride, nor at 0; on the house is marked paid
    expect(qrTone([row({ status: "active", paid: true }), row({ status: "waitlist" })], false)).toBe("paid");
    expect(qrTone([row({ status: "active" })], true)).toBe(null);
    expect(qrTone([row({ status: "active", price: 0 })], false)).toBe(null);
    expect(qrTone([row({ status: "active", price: 0, paid: true })], false)).toBe("paid");
  });

  it("paints the corner code and the day's big one in that ink", () => {
    expect(ink(card([row({ status: "waiting" })]))).toBe(QR_TICKET_DARK); // the ticket's own ink, as the booking app draws it
    const due = card([row({ status: "active" })]);
    expect(due).toContain('data-tone="due"');
    expect(ink(due)).toBe(QR_INK.due);
    const paid = card([row({ status: "active", paid: true })], "2099-03-01"); // the ride's day: the big code
    expect(paid).toContain("tk-qr-big");
    expect(paid).toContain('data-tone="paid"');
    expect(ink(paid)).toBe(QR_INK.paid);
  });
});

// Full review 2026-12-24.
describe("the full review's ticket fixes", () => {
  const r = (o: Partial<TicketRow>) => ({ id: "q1", status: "waiting", approval: null, paid: false, price: 0, ...o }) as TicketRow;
  it("a ticket whose session did not load shows no code while staff's answer is awaited", () => {
    expect(codeReady([r({ approval: "pending" })], undefined)).toBe(false);
    expect(ticketLook([r({ approval: "pending" })], undefined)).toBe("");
    expect(codeReady([r({})], undefined)).toBe(true);
    expect(codeReady([r({ approval: "approved" })], undefined)).toBe(true);
  });
  it("a Saturday ride's code is the member's green or the usual ink, never the money's", () => {
    expect(qrTone([r({ paid: true })], false, { member: false })).toBe(null);
    expect(qrTone([r({ status: "active", price: 50 })], false, { member: false })).toBe(null);
    expect(qrTone([r({})], false, { member: true })).toBe("paid");
    expect(qrTone([r({ paid: true })], false, null)).toBe("paid");
    // only a place on the waitlist: nothing is held yet, so it is not green either (the app's _qrTone asks this first)
    expect(qrTone([r({ status: "waitlist" })], true, { member: true })).toBe(null);
    expect(qrTone([r({ status: "waitlist" }), r({ id: "q2" })], true, { member: true })).toBe("paid");
  });
  it("a ride that gathers is met at its meeting point in the calendar file, with a bike or without, and never sent to the booth", () => {
    const file = (ride_kind: string) => icsFor(ticketSession({ ...satRow, ride_kind })!, "Ride", "", new Date("2099-01-01T00:00:00Z"));
    for (const kind of ["saturday", "wed", "snd96"]) {
      expect(file(kind), kind).toContain(`DESCRIPTION:${TICKET.en.icsMeet}`);
      expect(file(kind), kind).not.toMatch(/bike rental|at the booth/i);
      expect(file(kind), kind).toContain(`DESCRIPTION:${TICKET.en.icsAlarmRide}`); // still a ride's reminder
    }
    expect(icsFor(jcc, "Ride", "")).toContain(`DESCRIPTION:${TICKET.en.icsBike}`); // the circuit night hands its bikes out at the booth
  });
  it("a session with no times is an all-day calendar entry with no alarm, and the file speaks the page's language", () => {
    const s = { id: "2099-03-01-x", date: "2099-03-01", times: null, gathers: false, bikes: true, kind: "jcc" } as unknown as TicketSession;
    const ics = icsFor(s, "Ride", "");
    expect(ics).toContain("DTSTART;VALUE=DATE:20990301\r\nDTEND;VALUE=DATE:20990302");
    expect(ics).not.toContain("VALARM");
    const timed = { ...s, times: ["18:00", "20:00"] } as unknown as TicketSession;
    const ar = icsFor(timed, "Ride", "", new Date("2099-01-01T00:00:00Z"), {}, { icsBike: "حجز", icsMeet: "m", icsVisit: "v", icsAlarmRide: "تذكير", icsAlarmBooking: "b", revealSpotsAt: (n) => n, today: "اليوم", tomorrow: "غدًا", venueCircuit: "حلبة كورنيش جدة", locale: "ar" });
    expect(ics.includes("bike rental") && ar.includes("DESCRIPTION:حجز") && ar.includes("LOCATION:حلبة كورنيش جدة") && ar.includes("DESCRIPTION:تذكير")).toBe(true);
    expect(ar).toContain("DTSTART:20990301T150000Z");
  });
});

// The review of that round, 2026-12-25.
describe("My Bookings' headings and what More expects", () => {
  it("puts a day's heading over the first booking of it, and none over a bike already in the workshop", () => {
    const at = (date: string, first?: boolean) => ({ date, first });
    // a bike handed in for a day gone by, and one with no day, stand first: "Today" goes over the ride tonight
    expect(dayHeads([at("2026-12-18", true), at("9999-12-31", true), at("2026-12-24"), at("2026-12-24"), at("2026-12-25"), at("2026-12-30"), at("2027-01-20"), at("9999-12-31")], "2026-12-24"))
      .toEqual([null, null, "today", null, "tomorrow", "week", "later", null]);
    expect(dayHeads([], "2026-12-24")).toEqual([]);
  });
  it("expects Add-ons where the session sells some or a rider holds one, and Add a locker where it rents them and a rider may take one", () => {
    const night = (o: Record<string, unknown>) => ticketSession({ ...jccRow, ...o })!;
    expect(night({ addons: '["gel","bar"]', lockers: true })).toMatchObject({ sells: true, lockers: true });
    expect(night({ addons: "[]", lockers: null })).toMatchObject({ sells: false, lockers: false });
    expect("sells" in jcc || "lockers" in jcc).toBe(false); // a read without the columns says nothing, and is taken as yes
    const gel = { id: "gel", qty: 1, p: 12 }, locker = { id: "locker", qty: 1, p: 10 };
    expect(moreLikely([row({})], jcc)).toEqual({ addons: true, locker: true });
    expect(moreLikely([row({})], night({ addons: ["gel"], lockers: true }))).toEqual({ addons: true, locker: true });
    expect(moreLikely([row({})], night({ addons: [], lockers: false }))).toEqual({ addons: false, locker: false });
    expect(moreLikely([row({ addonLines: [gel] })], night({ addons: [], lockers: false }))).toEqual({ addons: true, locker: false }); // sold no more, still to take off
    // a locker is no add-on to edit, and no other is taken beside it, nor on a booking already paid
    expect(moreLikely([row({ addonLines: [locker] }), row({ id: "q2", paid: true })], night({ addons: [], lockers: true }))).toEqual({ addons: false, locker: false });
    expect(moreLikely([row({ addonLines: [locker] }), row({ id: "q2" })], night({ addons: [], lockers: true })).locker).toBe(true);
    // the circuit night and a paid Petromin night rent them, no other ride
    expect(moreLikely([row({})], sat).locker).toBe(false);
    const pm = { ...satRow, ride_kind: "petromin", needs_approval: false, lockers: true };
    expect([moreLikely([row({})], ticketSession({ ...pm, paid_ride: true })!).locker, moreLikely([row({})], ticketSession(pm)!).locker]).toEqual([true, false]);
    expect(moreLikely([row({})], undefined).locker).toBe(false);
  });
});
