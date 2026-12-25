import { describe, expect, it } from "vitest";
import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import TicketCard from "@/components/booking/TicketCard";
import KtbusOffer from "@/components/xp/KtbusOffer";
import { KTBUS_WORDS } from "@/components/xp/Ktbus.words";
import { T as TICKET } from "@/components/booking/tickets.text";
import { LOCALES } from "@/i18n/locales";
import { EVENT_OF, infoPrice, rentsBikes } from "../event-info";
import { FEATURED_KINDS, featuredOf, rideKind, toSession } from "../rides";
import { MEMBERS_EYES, farmForMembers } from "../farm";
import { NON_BIKE_KINDS } from "../bike-kinds";
import { hasDetailsStep, needsBike, regSteps, waiverKind } from "../booking";
import { NO_KIND, kindStep, ktbusRefusal, readKind } from "../booking-kinds";
import { ktbBookedOf, ktbFull, ktbPairOf, payableOnline } from "../booking-server";
import { refusalOf } from "../booking";
import { codeReady, kindById, meetsAt, placeLink, ticketCue, ticketRow, ticketSession, venueOf, type TicketRow } from "../tickets";
import { ktbDocsOf, ktbDocsShown } from "../ktbus";
import { KTB_BANK, KTB_GATE_URL, KTB_OPTS, KTB_PRICE, isKtbus, ktbFullOf, ktbGateAsk, ktbGateBody, ktbGateOf, ktbHold, ktbLeavesAt, ktbOffer, ktbOfferDate, ktbOneEntry, ktbOptOf, ktbOptShut, ktbPairHidden, ktbRef, ktbTba, ktbVehOf } from "../ktbus";
import KtbusGate from "@/components/booking/KtbusGate";
import { ticketGroups } from "../tickets";
import { WED_MEET_URL, wedMeetUrl } from "../wed";
import { xpKindFor, xpKindOf } from "../xp/kinds";
import { xpPrice } from "../xp/session";

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;

// KAUST Triathlon Transport (the user, 2026-12-02; lib/ktbus.ts): the bus and the bike van to the KAUST Triathlon and back,
// for Community members, one option a booking (bus 100, van 50, both 120 SAR, the database's price), paid by bank transfer
// with its receipt staff confirm, no QR code or number until then, meeting at the Saturday ride's start point at a time
// announced later.
const KB = { id: "2026-12-04-kb", session_date: "2026-12-04", status: "open", title: "KAUST Triathlon Transport", ride_kind: "ktbus", event_kind: "community", bike_slots: '{"_time":"05:00 - 05:30","_tba":true}', open_to_all: false, paid_ride: true, needs_approval: false, capacity: 500, location: null, meet_url: null };

describe("the kind", () => {
  it("is read from ride_kind 'ktbus' and its '-kb' id", () => {
    expect(rideKind(KB)).toBe("ktbus");
    expect(kindById("2026-12-04-kb")).toBe("ktbus");
    expect(isKtbus({ kind: "ktbus" })).toBe(true);
    expect(isKtbus({ kind: "ktri" })).toBe(false);
  });
  it("is a date inside MicroMobility Experiences, featured as made, for members' eyes alone, with no bike", () => {
    expect(EVENT_OF.ktbus).toBe("community");
    expect(FEATURED_KINDS).toContain("ktbus");
    expect(featuredOf("ktbus", KB.bike_slots)).toBe(true);
    expect(featuredOf("ktbus", '{"_feat":0}')).toBe(false);
    expect(MEMBERS_EYES.has("ktbus")).toBe(true);
    expect(farmForMembers([{ kind: "ktbus" }, { kind: "ktri" }], false)).toEqual([{ kind: "ktri" }]);
    expect(rentsBikes("ktbus")).toBe(false);
    expect(NON_BIKE_KINDS.has("ktbus")).toBe(true);
    expect(needsBike({ kind: "ktbus" })).toBe(false);
    expect(waiverKind({ kind: "ktbus" })).toBe("activity");
    const k = xpKindFor("ktbus");
    expect(k.slug).toBe("kaust-transport");
    expect(xpKindOf("kaust-transport")?.kind).toBe("ktbus");
    expect(k).toMatchObject({ card: "community", seen: "members", public: false, here: true, nameKey: "ktbusName" });
  });
  it("meets at the Saturday ride's start point when the row names no map, with a gathering time announced later", () => {
    const s = toSession(KB)!;
    expect(s.kind).toBe("ktbus");
    expect(s.meetUrl).toBe(WED_MEET_URL);
    expect(s.times).toBeNull();
    expect(s.gather).toBe(false); // a time to leave, never a gathering (2026-12-02: "the bus moves at 5 p.m.")
    expect(s.collect).toBeNull();
    expect(s.price).toBeNull();
    expect(wedMeetUrl("ktbus", "https://maps.example.test/x")).toBe("https://maps.example.test/x");
    const t = ticketSession(KB)!;
    expect(t.bikes).toBe(false);
    expect(meetsAt(t)).toBe(true);
    expect(venueOf(t)).toEqual({ kind: "meet" });
    expect(placeLink(t, "https://dir.example.test")).toBe(WED_MEET_URL);
    // the booking app's mark (bike_slots._tba) holds back its placeholder time until staff untick it
    expect(ktbTba('{"_time":"05:00 - 05:30","_tba":true}')).toBe(true);
    expect(ktbTba({ _tba: 1 })).toBe(true);
    for (const v of ['{"_time":"05:00 - 05:30"}', '{"_tba":false}', null, "not json"]) expect(ktbTba(v)).toBe(false);
    expect(ticketSession(KB)!.times).toBeNull();
    expect(toSession({ ...KB, bike_slots: '{"_time":"05:15","_tba":false}' })!.times).toEqual(["05:15", "05:15"]);
    // the mark is KAUST Triathlon Transport's alone
    expect(toSession({ ...KB, ride_kind: "wed", bike_slots: '{"_time":"18:30 - 19:00","_tba":true}' })!.times).toEqual(["18:30", "19:00"]);
  });
  it("says its price from its lowest option, whatever paid_ride says, and is never paid online", () => {
    expect(xpPrice({ kind: "ktbus", free: false, price: null, members: true, noCarbon: true, closedTypes: [] }, [], { member: true, vlap: false })).toEqual({ priceFrom: 50, from: true, unit: null, free: false });
    expect(xpPrice({ kind: "ktbus", free: true, price: null, members: true, noCarbon: true, closedTypes: [] }, [], { member: true, vlap: false }).priceFrom).toBe(50);
    expect(infoPrice({ kind: "ktbus", free: true }, { free: "Free", seat: null, from: null, athlete: "from SAR 50" })).toBe("from SAR 50");
    expect(payableOnline({ kind: "ktbus", free: false })).toBe(false);
  });
});

describe("the options", () => {
  it("are bus 100, van 50 and both 120 SAR, read safely", () => {
    expect([...KTB_OPTS]).toEqual(["bus", "van", "both"]);
    expect(KTB_PRICE).toEqual({ bus: 100, van: 50, both: 120 });
    expect(ktbOptOf("van")).toBe("van");
    for (const v of ["Bus", "", null, 1, "all"]) expect(ktbOptOf(v)).toBeNull();
  });
  it("are asked on the booking's own step, required, and set right after it", () => {
    expect(kindStep({ kind: "ktbus" })).toBe("ktbus");
    expect(hasDetailsStep({ kind: "ktbus" })).toBe(true);
    expect(regSteps({ kind: "ktbus" })).toEqual([1, 2, 3]);
    expect(readKind({ ktbus: "both" }).ktbus).toBe("both");
    expect(readKind({ ktbus: "free" }).ktbus).toBeNull();
    expect(ktbusRefusal({ kind: "ktbus" }, NO_KIND)).toBe("invalid");
    // the gate question is answered too, Yes or No (2026-12-02: the booking's last step; No still books)
    expect(ktbusRefusal({ kind: "ktbus" }, readKind({ ktbus: "bus" }))).toBe("invalid");
    expect(ktbusRefusal({ kind: "ktbus" }, readKind({ ktbus: "bus", ktGate: true }))).toBeNull();
    expect(ktbusRefusal({ kind: "ktbus" }, readKind({ ktbus: "van", ktGate: false, ktBike: "own" }))).toBeNull();
    expect(readKind({ ktbus: "van", ktGate: "maybe" }).ktGate).toBeNull();
    // whose bike goes on the van: asked on the van and both, never on the bus alone (2026-12-02 evening)
    expect(ktbusRefusal({ kind: "ktbus" }, readKind({ ktbus: "both", ktGate: true }))).toBe("invalid");
    expect(ktbusRefusal({ kind: "ktbus" }, readKind({ ktbus: "both", ktGate: true, ktBike: "rented" }))).toBeNull();
    expect(readKind({ ktBike: "borrowed" }).ktBike).toBeNull();
    expect(ktbusRefusal({ kind: "ktri" }, NO_KIND)).toBeNull();
  });
});

describe("two sessions, the bus and the van (2026-12-02 evening: 15 each)", () => {
  const VAN = { ...KB, id: "2026-12-04-kv", title: "KAUST Triathlon Bike Van", bike_slots: '{"_time":"17:00","_tba":false,"_veh":"van"}' };
  it("tell their vehicle by bike_slots._veh and their id", () => {
    expect(ktbVehOf('{"_veh":"van"}')).toBe("van");
    expect(ktbVehOf({ _veh: "bus" })).toBe("bus");
    expect(ktbVehOf(null)).toBe("bus");
    expect(toSession(VAN)!.veh).toBe("van");
    expect(toSession(KB)!.veh).toBe("bus");
    expect(toSession({ ...KB, ride_kind: "wed" })!.veh).toBeUndefined();
    expect(kindById("2026-12-04-kv")).toBe("ktbus");
  });
  it("are ONE entry for riders: the van is booked from the bus's", () => {
    const bus = toSession(KB)!, van = toSession(VAN)!, wed = toSession({ ...KB, id: "2026-12-02-wc", ride_kind: "wed" })!;
    expect(ktbOneEntry([van, bus, wed]).map((x) => x.id)).toEqual([bus.id, wed.id]);
    expect(ktbOneEntry([van, wed]).map((x) => x.id)).toEqual([van.id, wed.id]);
  });
  it("say Full per vehicle: the bus closes bus and both, the van closes van and both", () => {
    expect(ktbFullOf({ bus: true, van: false })).toEqual({ bus: true, van: false });
    expect(ktbFullOf("nope")).toEqual({ bus: false, van: false });
    const shut = (f: { bus: boolean; van: boolean }) => KTB_OPTS.filter((o) => ktbOptShut(o, f));
    expect(shut({ bus: true, van: false })).toEqual(["bus", "both"]);
    expect(shut({ bus: false, van: true })).toEqual(["van", "both"]);
    expect(shut({ bus: false, van: false })).toEqual([]);
  });
  it("are booked in one call, its rows read back, and its refusals worded", async () => {
    expect(ktbBookedOf({ ok: true, entries: [{ id: "a1", session_id: "2026-12-04-kb", kt_trans: "both", price: 120 }, { id: "a2", session_id: "2026-12-04-kv", kt_trans: "both", price: 0 }] }))
      .toEqual([{ id: "a1", queue_num: null, status: "waiting", waitlist_num: null, price: 120 }, { id: "a2", queue_num: null, status: "waiting", waitlist_num: null, price: 0 }]);
    expect(ktbBookedOf(null)).toEqual([]);
    expect(refusalOf({ message: "BUS_FULL" })).toBe("bus_full");
    expect(refusalOf({ message: "VAN_FULL", details: "VAN_FULL" })).toBe("van_full");
    const env = { u: process.env.NEXT_PUBLIC_SUPABASE_URL, k: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY };
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://db.example.test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    try {
      const seen: string[] = [];
      const answer = (body: unknown, status = 200) => (async (url: string | URL | Request, init?: RequestInit) => { seen.push(`${String(url)} ${String(init?.body ?? "")}`); return new Response(JSON.stringify(body), { status }); }) as typeof fetch;
      expect(await ktbFull({ bus: "2026-12-04-kb", van: "2026-12-04-kv" }, answer({ bus: true, van: false }))).toEqual({ bus: true, van: false });
      expect(seen[0]).toBe('https://db.example.test/rest/v1/rpc/kt_trans_full {"p_bus":"2026-12-04-kb","p_van":"2026-12-04-kv"}');
      expect(await ktbFull({ bus: "x", van: "y" }, answer({ message: "missing" }, 404))).toEqual({ bus: false, van: false });
      // the date's pair found by kind and vehicle, else the ids' own convention
      expect(await ktbPairOf({ id: "2026-12-04-kb", date: "2026-12-04" }, undefined, answer([{ id: "2026-12-04-kb", bike_slots: '{"_veh":"bus"}' }, { id: "2026-12-04-vx", bike_slots: '{"_veh":"van"}' }]))).toEqual({ bus: "2026-12-04-kb", van: "2026-12-04-vx" });
      expect(await ktbPairOf({ id: "2026-12-04-kb", date: "2026-12-04" }, undefined, answer([]))).toEqual({ bus: "2026-12-04-kb", van: "2026-12-04-kv" });
    } finally { process.env.NEXT_PUBLIC_SUPABASE_URL = env.u; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = env.k; }
  });
  it("show a 'both' booking as ONE ticket, its bus row's", () => {
    const base = { status: "waiting", session_date: "2026-12-04", queue_num: 3, type_preference: "None", name: "Sara Haddad", kt_trans: "both" };
    const rows = [{ ...base, id: "a1", session_id: "2026-12-04-kb", price: 120, kt_pair: "a2" }, { ...base, id: "a2", session_id: "2026-12-04-kv", price: 0, kt_pair: "a1" }];
    expect(ticketGroups(rows, "2026-12-02").map((g) => g.sessionId)).toEqual(["2026-12-04-kb"]);
    expect(ktbPairHidden({ ktTrans: "both", ktPair: "a1", sessionId: "2026-12-04-xx", price: 0 })).toBe(true);
    expect(ktbPairHidden({ ktTrans: "van", ktPair: null, sessionId: "2026-12-04-kv", price: 50 })).toBe(false);
    // the bus row put on the house (price 0) still carries the booking's ticket
    expect(ktbPairHidden({ ktTrans: "both", ktPair: "a2", sessionId: "2026-12-04-kb", price: 0 })).toBe(false);
    const house = [{ ...base, id: "a1", session_id: "2026-12-04-kb", price: 0, paid: true, kt_pair: "a2" }, { ...base, id: "a2", session_id: "2026-12-04-kv", price: 0, kt_pair: "a1" }];
    expect(ticketGroups(house, "2026-12-02").map((g) => g.sessionId)).toEqual(["2026-12-04-kb"]);
  });
});

describe("KAUST gate access (the booking's last step, 2026-12-02)", () => {
  it("links the one booking address for it", () => {
    expect(KTB_GATE_URL).toBe("https://vms.kaust.edu.sa/Public/EventVisitors/VisitorsInformation?UniqueKey=hbEjIKUn1AcTFvUXKuUMevPkFJE767s1A");
  });
  it("is read as Yes, No or no answer, and asked on the ticket until Yes", () => {
    expect(ktbGateOf(true)).toBe(true);
    expect(ktbGateOf(false)).toBe(false);
    expect(ktbGateOf(null)).toBeNull();
    expect(ktbGateAsk(false)).toBe(true);
    expect(ktbGateAsk(null)).toBe(true);
    expect(ktbGateAsk(true)).toBe(false);
    expect(ktbGateAsk(undefined)).toBe(false); // a database without the column asks nothing
    expect(ktbGateBody({ entryId: "6f1c2a8e-1111-4222-8333-944455556666", yes: true })).toEqual({ entryId: "6f1c2a8e-1111-4222-8333-944455556666", yes: true });
    expect(ktbGateBody({ entryId: "6f1c2a8e-1111-4222-8333-944455556666", yes: "yes" })).toBeNull();
  });
  it("says where to book it and takes I have it now", () => {
    const html = renderToStaticMarkup(createElement(KtbusGate, { entryId: "6f1c2a8e-1111-4222-8333-944455556666", w: KTBUS_WORDS.en, failed: "x" }));
    expect(html).toContain("You need it to enter KAUST. Book your gate access here:");
    expect(html).toContain(`href="${KTB_GATE_URL.replace(/&/g, "&amp;")}"`);
    expect(html).toContain('target="_blank"');
    expect(html).toContain("noopener");
    expect(html).toContain("I have it now");
  });
});

describe("the payment", () => {
  it("is MicroMobility's own Alinma account, with the booking's reference", () => {
    expect(KTB_BANK).toMatchObject({ bank: "Alinma Bank", iban: "SA8205000068206200175000", acct: "68206200175000" });
    expect(ktbRef("6f1c2a8e-1111-4222-8333-944455556666")).toBe("KB556666");
  });
  it("holds the code and the number until staff confirm it, and while no option is set", () => {
    expect(ktbHold([{ paid: false, price: 100, ktTrans: "bus" }])).toBe(true);
    expect(ktbHold([{ paid: true, price: 100, ktTrans: "bus" }])).toBe(false);
    expect(ktbHold([{ paid: false, price: 0, ktTrans: null }])).toBe(true);
    const s = ticketSession(KB)!;
    const r = (o: Record<string, unknown>) => ticketRow({ id: "6f1c2a8e-1111-4222-8333-944455556666", session_id: s.id, session_date: s.date, status: "waiting", queue_num: 7, price: 120, type_preference: "None", name: "Sara Haddad", vl_ticket: null, vl_receipt_at: null, kt_trans: "both", ...o })!;
    expect(r({}).ktTrans).toBe("both");
    expect(codeReady([r({ paid: false })], s)).toBe(false);
    expect(codeReady([r({ paid: true })], s)).toBe(true);
  });
});

describe("a KAUST Triathlon Transport ticket", () => {
  const s = ticketSession(KB)!;
  const row = (o: Record<string, unknown>): TicketRow => ticketRow({ id: "6f1c2a8e-1111-4222-8333-944455556666", session_id: s.id, session_date: s.date, session_day: "Friday", status: "waiting", queue_num: 7, price: 120, paid: false, type_preference: "None", name: "Sara Haddad", vl_ticket: null, vl_receipt_at: null, kt_trans: "both", ...o })!;
  const card = (rows: TicketRow[], session = s, ar = false) => renderToStaticMarkup(createElement(TicketCard, {
    locale: ar ? "ar" : "en", today: "2026-12-02", rows, session, name: ar ? "النقل إلى ترايثلون كاوست" : "KAUST Triathlon Transport", cue: ticketCue(rows, session, null), t: ar ? TICKET.ar : TICKET.en,
    gather: "Gathering", start: "Start", typeName: (x: string) => x,
    links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: null },
    now: Date.parse("2026-12-02T09:00:00Z"),
  })).replace(/^(<link [^>]*>)+/, "");
  it("wears the KAUST Triathlon's look, holds the code and number, and says the option, the trip and To be announced", () => {
    const html = card([row({})]);
    expect(html).toContain("ev-ktri ev-ktbus");
    expect(html).toContain("/site/ktri-mark.svg");
    expect(html).toContain("Payment needed");
    expect(html).toContain("Your QR code and number appear here once your payment is confirmed.");
    expect(html).not.toContain("#7");
    expect(html).toContain("Bus seat + bike on the van");
    expect(html).toContain("Saturday Social Ride meeting point");
    expect(html).toContain("To be announced");
    expect(html).toContain("Round trip to KAUST Urban Beach");
    // the transfer's line, Arena Heros' own: no question, no "I have a ticket"
    expect(html).toContain("Transfer the amount and upload the receipt to confirm your place.");
    expect(html).not.toContain("Pay at the booth");
  });
  it("says when the bus leaves once staff set it, and the number and code once paid", () => {
    const timed = ticketSession({ ...KB, bike_slots: '{"_time":"17:00","_tba":false}' })!;
    const html = card([row({ paid: true, vl_receipt_at: "2026-12-02T08:00:00Z" })], timed);
    expect(html).toContain("Bus leaves");
    expect(html).toContain("5 PM · Friday 4 Dec");
    expect(html).not.toContain("To be announced");
    expect(html).not.toContain("Gathering");
    expect(html).not.toContain("Payment needed");
    expect(html).toContain("#7");
  });
  it("says whose bike goes on the van", () => {
    expect(card([row({ kt_bike: "rented" })])).toContain("Your bike");
    expect(card([row({ kt_bike: "rented" })])).toContain("Rented from MicroMobility");
    expect(card([row({ kt_bike: "own" })])).toContain(">Own bike<");
    expect(card([row({ kt_trans: "bus", price: 100, kt_bike: null })])).not.toContain("Your bike");
  });
  it("has no Change: it is changed by cancelling and booking again", () => {
    const html = card([row({})]);
    expect(html).toContain("To change, cancel and book again.");
    expect(html).not.toContain("Choose your transport");
  });
  it("asks for KAUST gate access while the answer is No or none, and says nothing once Yes", () => {
    expect(card([row({ kt_gate: false })])).toContain("I have it now");
    expect(card([row({ kt_gate: null })])).toContain("Book KAUST gate access");
    expect(card([row({ kt_gate: true })])).not.toContain("I have it now");
    expect(card([row({})])).not.toContain("I have it now"); // a read without the column
  });
  it("speaks Arabic on the Arabic page", () => {
    const html = card([row({})], s, true);
    expect(html).toContain("مقعد في الحافلة + الدراجة في الشاحنة");
    expect(html).toContain("يُعلن لاحقًا");
  });
});

describe("Need a ride to KAUST?", () => {
  it("is offered while the account holds no transport booking and a date is open", () => {
    expect(ktbOffer(false, true)).toBe(true);
    expect(ktbOffer(true, true)).toBe(false);
    expect(ktbOffer(false, false)).toBe(false);
  });
  it("is for Community members alone, finds the transport by its kind, and goes once the bus has left (Thu 3 Dec 17:00)", () => {
    const bus = { kind: "ktbus", date: "2026-12-03", start: "17:00", bookable: true, status: "open" };
    const before = Date.parse("2026-12-03T16:59:00+03:00"), after = Date.parse("2026-12-03T17:00:00+03:00");
    expect(ktbOfferDate([bus], { member: true }, before)).toBe(bus);
    expect(ktbOfferDate([bus], { member: false }, before)).toBeNull();
    expect(ktbOfferDate([bus], { member: true, holds: true }, before)).toBeNull();
    expect(ktbOfferDate([bus], { member: true }, after)).toBeNull();
    expect(ktbOfferDate([{ ...bus, status: "full" }], { member: true }, before)).toBeNull();
    expect(ktbOfferDate([{ ...bus, held: "booked" }], { member: true }, before)).toBeNull();
    expect(ktbOfferDate([{ ...bus, kind: "ktri", date: "2026-12-04" }], { member: true }, before)).toBeNull();
    expect(ktbLeavesAt("2026-12-03", "17:00")).toBe(after);
    expect(ktbLeavesAt("2026-12-03", null)).toBe(Date.parse("2026-12-04T00:00:00+03:00"));
  });
  it("is a card with the three prices and a link to the transport's steps", () => {
    const html = renderToStaticMarkup(createElement(KtbusOffer, { locale: "en", href: "/experiences/kaust-transport/2026-12-04/book" }));
    expect(html).toContain("Need a ride to KAUST?");
    for (const n of ["100", "50", "120"]) expect(html).toContain(` ${n}</bdi>`);
    expect(html).toContain('href="/experiences/kaust-transport/2026-12-04/book"');
    expect(html).not.toMatch(/dialog/);
  });
  it("shows on a KAUST Triathlon ticket given the transport's address", () => {
    const kt = ticketSession({ ...KB, id: "2026-12-04-kt", ride_kind: "ktri", title: "KAUST Triathlon" })!;
    const rows = [ticketRow({ id: "7f1c2a8e-1111-4222-8333-944455556666", session_id: kt.id, session_date: kt.date, status: "waiting", queue_num: 3, price: 0, type_preference: "Own", name: "Sara Haddad", tri_race: "visitor" })!];
    const base = { locale: "en", today: "2026-12-02", rows, session: kt, name: "KAUST Triathlon", cue: null, t: TICKET.en, gather: "Gathering", start: "Start", typeName: (x: string) => x, links: { edit: null, manage: "", place: null }, now: Date.parse("2026-12-02T09:00:00Z") };
    expect(renderToStaticMarkup(createElement(TicketCard, { ...base, ktbusHref: "/experiences/kaust-transport/2026-12-04/book" }))).toContain("Need a ride to KAUST?");
    expect(renderToStaticMarkup(createElement(TicketCard, base))).not.toContain("Need a ride to KAUST?");
  });
});

describe("KAUST gate pass: the driver's and the bus's documents (2026-12-02 night)", () => {
  // a 1x1 picture made here: no real document is ever in this public repository
  const IMG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  it("are read safely from customer_kt_bus_docs: pictures alone, never anything else", () => {
    expect(ktbDocsOf([{ label: "Bus registration", img: IMG }, { label: "x", img: "https://example.test/a.jpg" }, { img: "data:text/html;base64,AAAA" }, null])).toEqual([{ label: "Bus registration", img: IMG }]);
    expect(ktbDocsOf(JSON.stringify([{ img: IMG }]))).toEqual([{ label: "", img: IMG }]);
    expect(ktbDocsOf("nope")).toEqual([]);
    expect(ktbDocsOf({})).toEqual([]);
  });
  it("are shown on a bus or bus + van place on the bus, never the van alone", () => {
    expect(ktbDocsShown({ ktTrans: "bus" }, { veh: "bus" })).toBe(true);
    expect(ktbDocsShown({ ktTrans: "both" }, { veh: "bus" })).toBe(true);
    expect(ktbDocsShown({ ktTrans: "van" }, { veh: "van" })).toBe(false);
    expect(ktbDocsShown({ ktTrans: "both" }, { veh: "van" })).toBe(false);
  });
  it("say on the ticket to apply through the hotel, and load the pictures when drawn", () => {
    const s = ticketSession({ ...KB, bike_slots: '{"_time":"17:00","_veh":"bus"}' })!;
    const row = (o: Record<string, unknown>) => ticketRow({ id: "6f1c2a8e-1111-4222-8333-944455556666", session_id: s.id, session_date: s.date, status: "waiting", queue_num: 7, price: 100, paid: false, type_preference: "None", name: "Sara Haddad", kt_trans: "bus", ...o })!;
    const card = (r: TicketRow, ss = s) => renderToStaticMarkup(createElement(TicketCard, { locale: "en", today: "2026-12-02", rows: [r], session: ss, name: "KAUST Triathlon Bus", cue: null, t: TICKET.en, gather: "", start: "", typeName: (x: string) => x, links: { edit: null, manage: "", place: null }, now: Date.parse("2026-12-02T09:00:00Z") }));
    expect(card(row({}))).toContain("You must apply for your KAUST gate pass through your hotel, with your own details and the driver");
    expect(card(row({ kt_trans: "both", price: 120 }))).toContain("data-ktb-docs");
    const van = ticketSession({ ...KB, id: "2026-12-04-kv", bike_slots: '{"_time":"17:00","_veh":"van"}' })!;
    expect(card(row({ session_id: van.id, kt_trans: "van", price: 50 }), van)).not.toContain("data-ktb-docs");
    expect(KTBUS_WORDS.ar.docsLine).toBe("يلزم التقديم على تصريح بوابة كاوست عن طريق الفندق، ببياناتك وبيانات السائق أدناه.");
  });
});

describe("the words", () => {
  it("are in every language the site speaks, none empty, no price inside a text", () => {
    for (const l of LOCALES) {
      const w = KTBUS_WORDS[l.code as keyof typeof KTBUS_WORDS];
      expect(w, l.code).toBeTruthy();
      for (const [k, v] of Object.entries(w)) {
        expect(v.trim(), `${l.code} ${k}`).not.toBe("");
        expect(v, `${l.code} ${k}`).not.toMatch(/\b(100|50|120)\b/);
      }
    }
  });
});
