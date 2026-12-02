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
import { NO_KIND, kindStep, ktbusAfter, ktbusRefusal, readKind } from "../booking-kinds";
import { ktbBusFull, payableOnline } from "../booking-server";
import { refusalOf } from "../booking";
import { codeReady, kindById, meetsAt, placeLink, ticketCue, ticketRow, ticketSession, venueOf, type TicketRow } from "../tickets";
import { KTB_BANK, KTB_BUS_CAP, KTB_OPTS, KTB_PRICE, isKtbus, ktbOnBus, ktbHold, ktbOffer, ktbOptBody, ktbOptOf, ktbRef, ktbTba } from "../ktbus";
import { WED_MEET_URL, wedMeetUrl } from "../wed";
import { xpKindFor, xpKindOf } from "../xp/kinds";
import { xpPrice } from "../xp/session";

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;

// KAUST Triathlon Transport (the user, 2026-12-02; lib/ktbus.ts): the bus and the bike van to the KAUST Triathlon and back,
// for Community members, one option a booking (bus 100, van 50, both 135 SAR, the database's price), paid by bank transfer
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
    expect(s.gather).toBe(true);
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
  it("are bus 100, van 50 and both 135 SAR, read safely", () => {
    expect([...KTB_OPTS]).toEqual(["bus", "van", "both"]);
    expect(KTB_PRICE).toEqual({ bus: 100, van: 50, both: 135 });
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
    expect(ktbusRefusal({ kind: "ktbus" }, readKind({ ktbus: "bus" }))).toBeNull();
    expect(ktbusRefusal({ kind: "ktri" }, NO_KIND)).toBeNull();
    expect(ktbusAfter({ kind: "ktbus" }, readKind({ ktbus: "van" }))).toBe("van");
    expect(ktbusAfter({ kind: "wed" }, readKind({ ktbus: "van" }))).toBeNull();
  });
  it("go to the ticket's own route only as a booking id and one of the three", () => {
    expect(ktbOptBody({ entryId: "6f1c2a8e-1111-4222-8333-944455556666", opt: "both" })).toEqual({ entryId: "6f1c2a8e-1111-4222-8333-944455556666", opt: "both" });
    expect(ktbOptBody({ entryId: "6f1c2a8e-1111-4222-8333-944455556666", opt: "car" })).toBeNull();
    expect(ktbOptBody({ entryId: "../x", opt: "bus" })).toBeNull();
    expect(ktbOptBody(null)).toBeNull();
  });
});

describe("the bus's seats (the user, 2026-12-02: \"15 seats only\")", () => {
  it("cap the bus and both, never the van, at 15 unless staff set another number", () => {
    expect(KTB_BUS_CAP).toBe(15);
    expect(ktbOnBus("bus")).toBe(true);
    expect(ktbOnBus("both")).toBe(true);
    expect(ktbOnBus("van")).toBe(false);
    expect(ktbOnBus(null)).toBe(false);
  });
  it("are the database's to count: kt_bus_full answers full or not, a failed read says not full", async () => {
    const env = { u: process.env.NEXT_PUBLIC_SUPABASE_URL, k: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY };
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://db.example.test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    try {
      const seen: string[] = [];
      const answer = (body: unknown, status = 200) => (async (url: string | URL | Request, init?: RequestInit) => { seen.push(`${String(url)} ${String(init?.body)}`); return new Response(JSON.stringify(body), { status }); }) as typeof fetch;
      expect(await ktbBusFull("2026-12-04-kb", answer(true))).toBe(true);
      expect(seen[0]).toBe('https://db.example.test/rest/v1/rpc/kt_bus_full {"p_session":"2026-12-04-kb"}');
      expect(await ktbBusFull("2026-12-04-kb", answer(false))).toBe(false);
      expect(await ktbBusFull("2026-12-04-kb", answer({ message: "function not found" }, 404))).toBe(false);
    } finally { process.env.NEXT_PUBLIC_SUPABASE_URL = env.u; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = env.k; }
  });
  it("refuse a booking or a change with BUS_FULL, read as bus_full", () => {
    expect(refusalOf({ code: "P0001", message: "BUS_FULL", details: "BUS_FULL" })).toBe("bus_full");
  });
});

describe("the payment", () => {
  it("is MicroMobility's own Alinma account, with the booking's reference", () => {
    expect(KTB_BANK).toMatchObject({ bank: "Alinma Bank", iban: "SA8205000068206200175000", acct: "68206200175000" });
    expect(ktbRef("6f1c2a8e-1111-4222-8333-944455556666")).toBe("KB-556666");
  });
  it("holds the code and the number until staff confirm it, and while no option is set", () => {
    expect(ktbHold([{ paid: false, price: 100, ktTrans: "bus" }])).toBe(true);
    expect(ktbHold([{ paid: true, price: 100, ktTrans: "bus" }])).toBe(false);
    expect(ktbHold([{ paid: false, price: 0, ktTrans: null }])).toBe(true);
    const s = ticketSession(KB)!;
    const r = (o: Record<string, unknown>) => ticketRow({ id: "6f1c2a8e-1111-4222-8333-944455556666", session_id: s.id, session_date: s.date, status: "waiting", queue_num: 7, price: 135, type_preference: "None", name: "Sara Haddad", vl_ticket: null, vl_receipt_at: null, kt_trans: "both", ...o })!;
    expect(r({}).ktTrans).toBe("both");
    expect(codeReady([r({ paid: false })], s)).toBe(false);
    expect(codeReady([r({ paid: true })], s)).toBe(true);
  });
});

describe("a KAUST Triathlon Transport ticket", () => {
  const s = ticketSession(KB)!;
  const row = (o: Record<string, unknown>): TicketRow => ticketRow({ id: "6f1c2a8e-1111-4222-8333-944455556666", session_id: s.id, session_date: s.date, session_day: "Friday", status: "waiting", queue_num: 7, price: 135, paid: false, type_preference: "None", name: "Sara Haddad", vl_ticket: null, vl_receipt_at: null, kt_trans: "both", ...o })!;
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
  it("says the gathering time once staff set it, and the number and code once paid", () => {
    const timed = ticketSession({ ...KB, bike_slots: '{"_time":"05:15 - 05:45"}' })!;
    const html = card([row({ paid: true, vl_receipt_at: "2026-12-02T08:00:00Z" })], timed);
    expect(html).toContain("5:15");
    expect(html).not.toContain("To be announced");
    expect(html).not.toContain("Payment needed");
    expect(html).toContain("#7");
  });
  it("asks the option again when it did not save", () => {
    const html = card([row({ kt_trans: null, price: 0 })]);
    expect(html).toContain("Choose your transport");
    expect(html).not.toContain("Transfer the amount and upload the receipt");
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
  it("is a card with the three prices and a link to the transport's steps", () => {
    const html = renderToStaticMarkup(createElement(KtbusOffer, { locale: "en", href: "/experiences/kaust-transport/2026-12-04/book" }));
    expect(html).toContain("Need a ride to KAUST?");
    for (const n of ["100", "50", "135"]) expect(html).toContain(` ${n}</bdi>`);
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

describe("the words", () => {
  it("are in every language the site speaks, none empty, no price inside a text", () => {
    for (const l of LOCALES) {
      const w = KTBUS_WORDS[l.code as keyof typeof KTBUS_WORDS];
      expect(w, l.code).toBeTruthy();
      for (const [k, v] of Object.entries(w)) {
        expect(v.trim(), `${l.code} ${k}`).not.toBe("");
        expect(v, `${l.code} ${k}`).not.toMatch(/\b(100|50|135)\b/);
      }
    }
  });
});
