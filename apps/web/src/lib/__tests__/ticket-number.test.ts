import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as blood.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import TicketCard from "@/components/booking/TicketCard";
import { T as TICKET } from "@/components/booking/tickets.text";
import { serverLocalize } from "@/i18n/dicts";
import { ticketRow, ticketSession, type TicketRow } from "../tickets";

// The circuit's booking number as large as the room beside the code allows (the booking app's 168abcc5; the user,
// 2026-11-15: "make the number of the booking in jcc booking cards bigger"): a one- or two-digit number is sized by
// the ticket head's width up to 120px there, and on every ticket no larger than the room beside the code (2026-12-15).
const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;
const SRC = fileURLToPath(new URL("../..", import.meta.url));
const CSS = readFileSync(join(SRC, "components/booking/booking.css"), "utf8");
const JCC = { id: "2099-11-20", session_date: "2099-11-20", day: "Friday", status: "open", title: null, ride_kind: null, event_kind: "regular",
  bike_slots: JSON.stringify({ _time: "20:00-22:00" }), open_to_all: true, paid_ride: true, capacity: 40, needs_approval: false };
const row = (n: number, o: Record<string, unknown> = {}) => ticketRow({ id: `b${n}`, session_id: JCC.id, session_date: JCC.session_date, session_day: "Friday", status: "waiting", queue_num: n, price: 75, paid: false, name: "Sara Khalid", type_preference: "Hybrid", ...o }) as TicketRow;
const card = (rows: TicketRow[], locale = "en", past = false) => renderToStaticMarkup(createElement(TicketCard, {
  locale, today: "2099-11-01", rows, session: ticketSession(JCC) ?? undefined, name: "Open Sports Day", cue: null, t: serverLocalize(TICKET, locale), gather: "Gathering", start: "Start",
  typeName: (x: string) => x, links: { edit: null, manage: "/bookings", place: null }, now: Date.parse("2099-11-01T09:00:00Z"), past,
}));
const numClass = (html: string) => /<p class="(tk-num[^"]*)"/.exec(html)?.[1];

describe("the circuit's booking number", () => {
  it("says how wide it is, so it is drawn on one line beside its code (the user, 2026-12-15), and a long list wraps", () => {
    expect(numClass(card([row(7)]))).toBe("tk-num big n3 nw nw3");
    expect(numClass(card([row(45)], "ar"))).toBe("tk-num big n3 nw nw3");
    expect(numClass(card([row(128)]))).toBe("tk-num big nw nw4");
    expect(numClass(card([row(12), row(13, { id: "b13" })]))).toMatch(/^tk-num mid nw nw\d$/);
    expect(numClass(card([row(12), row(15, { id: "b15" }), row(118, { id: "b118" })]))).toBe("tk-num small");
  });
  it("is sized by the head's width less the code's column, up to 120px on the circuit's held tickets", () => {
    expect(CSS).toContain(".tk-card:not(.tk-wl) .tk-head { container-type: inline-size; --tk-qr: 156px; }");
    // never under 22px, so "#128–130" stays readable on a 320px phone (2026-12-20)
    expect(CSS).toContain("font-size: max(22px, min(var(--tk-cap), calc((100cqw - var(--tk-qr)) / var(--nw))))");
    expect(CSS).toContain(".tk-card.ev-jcc:not(.tk-wl, .tk-past) .tk-num.big { --tk-cap: 120px; }");
    for (let n = 3; n <= 10; n++) expect(CSS).toContain(`.nw${n} { --nw: `);
    // the ride day's ticket has no code beside the number: the whole width is its own, on a phone too
    const phone = CSS.indexOf(".tk-num.big { font-size: 56px; letter-spacing: -2px; }");
    expect(CSS.indexOf(".tk-card:not(.tk-wl) .tk-head { --tk-qr: 130px; }")).toBeGreaterThan(phone);
    expect(CSS.indexOf(".tk-card:not(.tk-wl) .tk-head:not(:has(> .tk-right)) { --tk-qr: 0px; }", phone)).toBeGreaterThan(phone);
  });
  it("leaves the waitlist and a past ticket as they were", () => {
    expect(card([row(7, { status: "waitlist" })])).toContain("tk-wl");
    expect(card([row(7, { status: "done" })], "en", true)).toContain("tk-past");
  });
});
