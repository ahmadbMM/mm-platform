import { describe, expect, it, onTestFinished, vi } from "vitest";
import { createHmac, createHash, randomBytes } from "node:crypto";
import { createElement, type ReactElement } from "react";
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import { hmacSha256Hex, liveTicketCode, sha256, ticketKeyOf, ticketWindow } from "../ticket-code";
import { ticketRow, ticketSession } from "../tickets";
import { T as TICKET } from "@/components/booking/tickets.text";
import TicketCard from "@/components/booking/TicketCard";

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;

// The live ticket code (the booking app's _tcdCode, 2026-12-22): the same code, byte for byte, as the booking app makes and
// its scanner checks (tests/sc-ticket.spec.ts there holds the same vector).
const KEY = "0123456789abcdef0123456789abcdef";

describe("the live ticket code", () => {
  it("hashes as node does", () => {
    for (let i = 0; i < 200; i++) {
      const k = randomBytes(16).toString("hex"), m = `id${i}${"x".repeat(i % 130)}`;
      expect(hmacSha256Hex(k, m)).toBe(createHmac("sha256", k).update(m).digest("hex"));
    }
    const long = "k".repeat(100);
    expect(hmacSha256Hex(long, "m")).toBe(createHmac("sha256", long).update("m").digest("hex"));
    expect(Buffer.from(sha256([...Buffer.from("abc")])).toString("hex")).toBe(createHash("sha256").update("abc").digest("hex"));
  });

  it("makes the booking app's code; a booking without a secret keeps its ref", () => {
    expect(liveTicketCode("MMC-12-ab12cd", "ab12cdef", KEY, 1766400000000)).toBe("MMC-12-ab12cd.z203k.f2714d9d");
    expect(liveTicketCode("MMC-12-ab12cd", "ab12cdef", KEY, 1766400000000 + 29_000)).toBe(liveTicketCode("MMC-12-ab12cd", "ab12cdef", KEY, ticketWindow(1766400000000) * 30_000));
    expect(liveTicketCode("MMC-12-ab12cd", "ab12cdef", KEY, 1766400000000 + 60_000)).not.toBe("MMC-12-ab12cd.z203k.f2714d9d");
    expect(liveTicketCode("MMC-12-ab12cd", "ab12cdef", null, 1766400000000)).toBe("MMC-12-ab12cd");
    expect(liveTicketCode("MMC-12-ab12cd", "ab12cdef", "nope", 1766400000000)).toBe("MMC-12-ab12cd");
    expect(ticketKeyOf(KEY)).toBe(KEY);
    expect(ticketKeyOf(KEY.toUpperCase())).toBeNull();
  });

  it("my_bookings' secret reaches the row, and the ticket draws the live code named by its plain ref", () => {
    const sRow = { id: "j1", session_date: "2099-03-01", event_kind: null, ride_kind: null, needs_approval: null, hide_queue: null, bike_slots: '{"_time":"21:00 - 23:00","_collect":"20:15"}', meet_url: null, paid_ride: null };
    const s = ticketSession(sRow)!;
    const base = { id: "q1abcdef", session_id: "j1", session_date: "2099-03-01", session_day: "Sunday", status: "waiting", queue_num: 4, price: 75, paid: true, name: "Test Rider", type_preference: "Road" };
    const plain = ticketRow(base)!, live = ticketRow({ ...base, ticket_key: KEY })!;
    expect(plain.ticketKey).toBeUndefined();
    expect(live.ticketKey).toBe(KEY);
    vi.useFakeTimers({ now: Date.parse("2099-03-01T15:00:00Z"), toFake: ["Date"] }); // the calendar link says the second it was made
    onTestFinished(() => { vi.useRealTimers(); });
    const card = (r: typeof plain, now: number) => renderToStaticMarkup(createElement(TicketCard, {
      locale: "en", today: "2099-03-01", rows: [r], session: s, name: "Circuit Night", cue: null, t: TICKET.en, gather: "Gathering", start: "Start", typeName: (x: string) => x,
      links: { edit: "https://book.example.test/", manage: "https://book.example.test/?tab=bookings", place: "https://dir.example.test/" }, now,
    }));
    const at = Date.parse("2099-03-01T15:00:00Z");
    const a = card(live, at), b = card(live, at + 10_000), c = card(live, at + 60_000), p = card(plain, at);
    expect(a).toContain("tk-qr-big");
    expect(a).toContain("MMC-4-q1abcd"); // the name and the printed ref stay the plain ref the desk can type
    expect(a).toBe(b); // the same window: the same code
    expect(a).not.toBe(c); // the next one: another code
    expect(a).not.toBe(p); // and not the plain ref's
  });
});
