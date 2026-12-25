// The Saturday Social Ride asks "Do you own a bike?" in place of a bike type (the owner, 2026-12-11: "dont ask them for
// the bike type, change it to a question that asks do you own a bike? yes or no, if no just show them a message under it
// that says come early to get the bike to your preference"). Yes books the type Own, No books Any, which the database
// takes from a rider on a Saturday ride alone (rentals 20261211230000); every other ride keeps its bike types and refuses
// Any; a Saturday ticket whose type is Any shows no type chip.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as tickets-xp.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import { describe, expect, it } from "vitest";
import TicketCard from "@/components/booking/TicketCard";
import { T as TICKET } from "@/components/booking/tickets.text";
import { BOOK_MORE_WORDS } from "@/components/experiences/BookMore.words";
import { LOCALE_CODES } from "@/i18n/locales";
import { OWN_Q_TYPES, ownQ, riderDone, validateRiders, type BookSession, type Rider } from "../booking";
import { bookingEntries, checkBooking, liveSession, readInput } from "../booking-server";
import { ticketSession, ticketTypeShown, type TicketRow } from "../tickets";

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;
const r = (type: Rider["type"], height = "175", name = ""): Rider => ({ name, height, type });
const sat = { kind: "saturday", community: true } as Pick<BookSession, "kind" | "community">;
const jcc = { kind: "jcc", community: false } as Pick<BookSession, "kind" | "community">;
const row = { id: "2026-10-06", session_date: "2026-10-06", day: "Tuesday", status: "open", bike_slots: '{"_time":"19:00-21:00"}' };
const satLive = liveSession({ ...row, event_kind: "community", ride_kind: "saturday" }, "2026-10-03")!;
const jccLive = liveSession(row, "2026-10-03")!;
const wedLive = liveSession({ ...row, event_kind: "community", ride_kind: "wed" }, "2026-10-03")!;
const acct = { name: "Sara Ali", live: {}, rejected: [], gender: "female" as const, house: null };
const input = (riders: Rider[], group: "beg" | "int" | null = "beg") => ({ sessionId: row.id, riders, group, addons: [], promo: null, waiver: true, payNow: false, wallet: false, seatOnly: false });

describe("the Saturday ride's question", () => {
  it("is asked on the Saturday ride alone, with two answers: Yes (Own) and No (Any)", () => {
    expect(ownQ({ kind: "saturday" })).toBe(true);
    for (const kind of ["jcc", "wed", "fri", "petromin", "snd96", "event"] as const) expect(ownQ({ kind })).toBe(false);
    expect([...OWN_Q_TYPES]).toEqual(["Own", "Any"]);
  });
  it("blocks the step while it is unanswered, and takes no bike type for an answer", () => {
    expect(validateRiders(sat, [r("")], "beg", "Sara")).toEqual({ i: 0, field: "type" });
    expect(validateRiders(sat, [r("Hybrid")], "beg", "Sara")).toEqual({ i: 0, field: "type" }); // a type carried from elsewhere is no answer
    expect(validateRiders(sat, [r("Own")], "beg", "Sara")).toBeNull();
    expect(validateRiders(sat, [r("Any")], "beg", "Sara")).toBeNull();
    expect(validateRiders(sat, [r("Any")], null, "Sara")).toEqual({ i: -1, field: "group" }); // the group is still asked
    expect(validateRiders(sat, [r("Any", "99")], "beg", "Sara")).toEqual({ i: 0, field: "height" }); // and the height
    expect(riderDone(r("Any"), false)).toBe(true);
    expect(riderDone(r(""), false)).toBe(false);
    // a folded row is done only when the step's own check would pass it: a height for every rider, one's own bike too
    expect(riderDone(r("Own", ""), false)).toBe(false);
    expect(riderDone(r("Own", "99"), false)).toBe(false);
    expect(riderDone(r("Kids", "150"), false)).toBe(false);
    expect(riderDone(r("Own", ""), false, false)).toBe(true); // no bike, no height asked
  });
  it("leaves every other ride its bike types: Any is refused there", () => {
    expect(validateRiders(jcc, [r("Any")], null, "Sara")).toEqual({ i: 0, field: "type" });
    expect(validateRiders({ kind: "wed", community: true }, [r("Any")], null, "Sara")).toEqual({ i: 0, field: "type" });
    expect(validateRiders(jcc, [r("Road")], null, "Sara")).toBeNull();
  });
});

describe("the booking the site sends", () => {
  it("No sends Any and Yes sends Own on a Saturday ride", () => {
    const no = readInput({ sessionId: row.id, riders: [{ name: "", height: "168", type: "Any" }], group: "beg", waiver: true })!;
    expect(no.riders[0].type).toBe("Any");
    const okNo = checkBooking(no, satLive, acct);
    expect(okNo).toEqual({ ok: true, riders: [r("Any", "168")] });
    expect(bookingEntries(no, [r("Any", "168")], satLive, acct, null)[0]).toMatchObject({ type_preference: "Any", height: 168, ride_group: "beg" });
    expect(checkBooking(input([r("Own")]), satLive, acct)).toEqual({ ok: true, riders: [r("Own")] });
    expect(bookingEntries(input([r("Own")]), [r("Own")], satLive, acct, null)[0]).toMatchObject({ type_preference: "Own" });
    // Any is no type staff can close
    expect(checkBooking(input([r("Any")]), { ...satLive, closedTypes: ["Road", "Hybrid", "Mountain", "Kids"] }, acct)).toMatchObject({ ok: true });
    // a real type from an older page is still taken: the database takes it too
    expect(checkBooking(input([r("Hybrid")]), satLive, acct)).toMatchObject({ ok: true });
  });
  it("refuses Any on every other ride, and still asks each of them for a real type", () => {
    expect(checkBooking(input([r("Any")], null), jccLive, acct)).toEqual({ ok: false, error: "pick_type" });
    expect(checkBooking(input([r("Any")], null), wedLive, acct)).toEqual({ ok: false, error: "pick_type" });
    expect(checkBooking(input([r("")], null), jccLive, acct)).toEqual({ ok: false, error: "pick_type" });
    expect(checkBooking(input([r("Road")], null), jccLive, acct)).toMatchObject({ ok: true });
    expect(readInput({ sessionId: row.id, riders: [{ name: "", height: "168", type: "Gravel" }] })).toBeNull();
  });
});

describe("the steps", () => {
  const flow = readFileSync(resolve(__dirname, "../../components/experiences/BookingFlow.tsx"), "utf8");
  it("draw the question in place of the type list on a Saturday ride, the note under No alone", () => {
    expect(flow).toContain("if (ownQ(sel)) return ownField(r, i);");
    expect(flow).toContain("{m.ownQ}");
    expect(flow).toContain('{r.type === "Any" && <p className="bk-note" id={`bk-own-n-${i}`} role="status">{m.ownNoMsg}</p>}');
    // nothing carried from the account or another ride answers it; what was answered on this very date, before a reload, does
    expect(flow).toContain("party: XpPartyRider[] = riders, same = selId === s.id) => {");
    expect(flow).toContain('type: ownQ(s) ? (same && (r.type === "Own" || r.type === "Any") ? r.type : ("" as const))');
    // the review never says "Any"
    expect(flow).toContain('{r.type && r.type !== "Any" && <span className={`tk-type');
  });
  it("say it in every language the site speaks", () => {
    expect(BOOK_MORE_WORDS.en).toMatchObject({ ownQ: "Do you own a bike?", ownYes: "Yes", ownNo: "No", ownNoMsg: "Come early to get the bike of your preference." });
    expect(BOOK_MORE_WORDS.ar).toMatchObject({ ownQ: "هل لديك دراجة؟", ownYes: "نعم", ownNo: "لا", ownNoMsg: "الحضور المبكر يتيح لك اختيار الدراجة التي تفضّلها." });
    for (const l of LOCALE_CODES) {
      const w = BOOK_MORE_WORDS[l];
      for (const k of ["ownQ", "ownYes", "ownNo", "ownNoMsg"] as const) expect(w[k].trim(), `${l} ${k}`).not.toBe("");
      if (l !== "en") { expect(w.ownQ, l).not.toBe(BOOK_MORE_WORDS.en.ownQ); expect(w.ownNoMsg, l).not.toBe(BOOK_MORE_WORDS.en.ownNoMsg); }
    }
  });
});

describe("the ticket", () => {
  const session = (kind: string | null) => ticketSession({ id: "s1", session_date: "2099-03-07", event_kind: kind ? "community" : null, ride_kind: kind, needs_approval: kind === "saturday", hide_queue: null, bike_slots: '{"_time":"06:00 - 06:30"}', meet_url: null, paid_ride: null })!;
  const trow = (type: string): TicketRow => ({ id: "q1abcdef", sessionId: "s1", date: "2099-03-07", day: "Saturday", queueNum: 4, status: "waiting", waitlistNum: null, approval: "pending", price: 0, paid: false, name: "Ann", type,
    checkedInAt: null, checkedOutAt: null, rideDuration: null, bikeId: null, addonLines: [], runKm: null });
  const card = (kind: string | null, type: string) => renderToStaticMarkup(createElement(TicketCard, {
    locale: "en", today: "2099-03-01", rows: [trow(type)], session: session(kind), name: "Ride", cue: null, t: TICKET.en, gather: "Gathering", start: "Start", typeName: (x: string) => `type:${x}`,
    links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: null }, now: Date.parse("2099-03-01T09:00:00Z"),
  }));
  it("shows no type chip for a Saturday booking whose type is Any, and Own as ever", () => {
    expect(ticketTypeShown("saturday", "Any")).toBe(false);
    expect(ticketTypeShown("saturday", "Own")).toBe(true);
    expect(ticketTypeShown("saturday", "Hybrid")).toBe(true);
    expect(ticketTypeShown("jcc", "Any")).toBe(true); // staff's "No preference" on another ride reads as before
    expect(ticketTypeShown("saturday", "None")).toBe(false);
    expect(ticketTypeShown("saturday", "")).toBe(false);
    const any = card("saturday", "Any");
    expect(any).not.toContain("tk-type");
    expect(any).not.toContain("type:Any");
    expect(card("saturday", "Own")).toContain("type:Own");
    expect(card(null, "Any")).toContain("type:Any");
  });
});
