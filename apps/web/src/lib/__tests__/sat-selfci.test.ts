import { describe, expect, it } from "vitest";
import { ciwOf, ksaAt, satRouteOf, satTkChip, satTkRoute, selfCiAnswer, selfCiBody, selfCiCode, selfCiEntry, selfCiSay, selfCiWindow } from "../sat-selfci";
import { ticketSession } from "../tickets";
import { SAT_RIDE_WORDS } from "@/components/booking/SatRide.words";
import { LOCALES } from "@/i18n/locales";

// The Saturday ride's ticket, round three (the booking app's sr3, 2026-12-13): self check-in, the chip, the route.
describe("the poster's code", () => {
  it("is read from its link or alone, and nothing else", () => {
    expect(selfCiCode("https://experiences.micromobility.sa/?satci=MM-SAT-AB12CD34")).toBe("MM-SAT-AB12CD34");
    expect(selfCiCode("https://x.sa/?a=1&satci=MM-SAT-AB12CD34")).toBe("MM-SAT-AB12CD34");
    expect(selfCiCode("  MM-SAT-AB12CD34 ")).toBe("MM-SAT-AB12CD34");
    expect(selfCiCode("MMC-12-ab12cd")).toBe("");
    expect(selfCiCode("https://example.com/")).toBe("");
    expect(selfCiCode(null)).toBe("");
  });
});

describe("the window", () => {
  it("is the two Riyadh times on the ride's day, only when on", () => {
    const w = selfCiWindow({ on: true, f: "05:30", t: "06:45" }, "2026-12-19");
    expect(w).toEqual({ from: Date.parse("2026-12-19T05:30:00+03:00"), to: Date.parse("2026-12-19T06:45:00+03:00"), f: "05:30", t: "06:45", pt: true });
    expect(selfCiWindow({ on: true, f: "05:30", t: "06:45", pt: false }, "2026-12-19")?.pt).toBe(false);
    expect(selfCiWindow({ on: false, f: "05:30", t: "06:45" }, "2026-12-19")).toBeNull();
    expect(selfCiWindow({ on: false }, "2026-12-19")).toBeNull();
    expect(selfCiWindow({ on: true, f: "07:00", t: "06:00" }, "2026-12-19")).toBeNull();
    expect(selfCiWindow(null, "2026-12-19")).toBeNull();
    expect(ksaAt("2026-12-19", "25:00")).toBeNaN();
  });
  it("is the ride's own when staff gave it one, the setting's otherwise", () => {
    const set = { on: true, f: "05:30", t: "06:45" };
    expect(ciwOf('{"_time":"07:00 - 07:30","_ciw":"06:30-07:45"}')).toEqual(["06:30", "07:45"]);
    expect([ciwOf({ _ciw: "07:00-05:00" }), ciwOf({ _ciw: "25:00-26:00" }), ciwOf({ _ciw: "06:30" }), ciwOf('{"_time":"06:00 - 06:30"}'), ciwOf("x"), ciwOf(null)]).toEqual([null, null, null, null, null, null]);
    const w = selfCiWindow(set, "2026-12-26", ciwOf({ _ciw: "06:30-07:45" }));
    expect(w).toEqual({ from: Date.parse("2026-12-26T06:30:00+03:00"), to: Date.parse("2026-12-26T07:45:00+03:00"), f: "06:30", t: "07:45", pt: true });
    expect(selfCiWindow(set, "2026-12-26", null)?.f).toBe("05:30");
    expect(selfCiWindow({ on: false }, "2026-12-26", ["06:30", "07:45"])).toBeNull(); // off stays off
  });
});

describe("the Check in button's booking", () => {
  const sat = { kind: "saturday" as const };
  const row = (o: Record<string, unknown> = {}) => ({ id: "q1", status: "waiting" as const, approval: "approved" as string | null, date: "2026-12-19", ...o });
  it("is an approved place not checked in on today's Saturday ride", () => {
    expect(selfCiEntry([row()], sat, "2026-12-19")).toBe("q1");
  });
  it("is none on another day, a past card, another kind, a ride called off, a place not approved or checked in", () => {
    expect(selfCiEntry([row()], sat, "2026-12-18")).toBeNull();
    expect(selfCiEntry([row()], sat, "2026-12-19", true)).toBeNull();
    expect(selfCiEntry([row()], { kind: "wed" as const }, "2026-12-19")).toBeNull();
    expect(selfCiEntry([row()], { kind: "saturday" as const, rideCancelled: true }, "2026-12-19")).toBeNull();
    expect(selfCiEntry([row({ approval: "pending" })], sat, "2026-12-19")).toBeNull();
    expect(selfCiEntry([row({ status: "active" })], sat, "2026-12-19")).toBeNull();
    expect(selfCiEntry([row({ status: "waitlist" })], sat, "2026-12-19")).toBeNull();
    expect(selfCiEntry([row()], undefined, "2026-12-19")).toBeNull();
  });
});

describe("what the ticket posts and what it is told", () => {
  it("reads the body safely", () => {
    expect(selfCiBody({ booking: "q1", code: "MM-SAT-AB12CD34", lat: 21.5, lng: 39.1, acc: 12 })).toEqual({ booking: "q1", code: "MM-SAT-AB12CD34", lat: 21.5, lng: 39.1, acc: 12 });
    expect(selfCiBody({ booking: "q1", code: "MM-SAT-AB12CD34", lat: 21.5, lng: 39.1 })?.acc).toBeNull();
    expect(selfCiBody({ booking: "q 1", code: "MM-SAT-AB12CD34", lat: 21.5, lng: 39.1 })).toBeNull();
    expect(selfCiBody({ booking: "q1", code: "<x>", lat: 21.5, lng: 39.1 })).toBeNull();
    expect(selfCiBody({ booking: "q1", code: "MM-SAT-AB12CD34", lat: 95, lng: 39.1 })).toBeNull();
    expect(selfCiBody({ booking: "q1", code: "MM-SAT-AB12CD34", lat: "21.5", lng: 39.1 })).toBeNull();
    // either way alone (2026-12-24): the code with no position, the position with no code; neither is nothing
    expect(selfCiBody({ booking: "q1", code: "MM-SAT-AB12CD34" })).toEqual({ booking: "q1", code: "MM-SAT-AB12CD34", lat: null, lng: null, acc: null });
    expect(selfCiBody({ booking: "q1", code: null, lat: 21.5, lng: 39.1, acc: 8 })).toEqual({ booking: "q1", code: null, lat: 21.5, lng: 39.1, acc: 8 });
    expect(selfCiBody({ booking: "q1" })).toBeNull();
    expect(selfCiBody({ booking: "q1", lat: 21.5 })).toBeNull();
  });
  it("says each of the database's words as the booking app does", () => {
    expect(selfCiSay(selfCiAnswer({ ok: true, at: "2026-12-19T02:40:00Z" }))).toBe("done");
    expect(selfCiSay(selfCiAnswer({ ok: true, noop: true }))).toBe("done");
    expect(selfCiSay(selfCiAnswer({ ok: false, error: "far" }))).toBe("far");
    expect(selfCiSay(selfCiAnswer({ ok: false, error: "location" }))).toBe("noLoc");
    expect(selfCiAnswer({ ok: false, error: "window", f: "05:30", t: "06:45" })).toEqual({ ok: false, error: "window", f: "05:30", t: "06:45" });
    expect(selfCiSay(selfCiAnswer({ ok: false, error: "window", f: "05:30", t: "06:45" }))).toBe("win");
    expect(selfCiSay(selfCiAnswer({ ok: false, error: "code" }))).toBe("badQr");
    for (const e of ["denied", "booking", "member", "place", "point", "odd"]) expect(selfCiSay(selfCiAnswer({ ok: false, error: e }))).toBe("no");
    expect(selfCiSay(null)).toBe("conn");
  });
});

describe("the ride called off or moved, and its route", () => {
  const base = { id: "2026-12-19", session_date: "2026-12-19", ride_kind: "saturday", event_kind: "community", bike_slots: null };
  it("reads the new columns from the session", () => {
    const s = ticketSession({ ...base, cancelled_at: null, moved_from: "2026-12-12", route_url: "https://maps.example/r", route_km: "42.5", route_note: "Corniche loop", route_note_ar: "حلقة الكورنيش" });
    expect(s?.rideCancelled).toBe(false);
    expect(s?.movedFrom).toBe("2026-12-12");
    expect(s?.satRoute).toEqual({ url: "https://maps.example/r", km: 42.5, note: "Corniche loop", noteAr: "حلقة الكورنيش" });
    expect(ticketSession({ ...base, cancelled_at: "2026-12-18T10:00:00Z" })?.rideCancelled).toBe(true);
    expect(ticketSession(base)?.satRoute).toBeUndefined();
    expect(satRouteOf({ route_url: "http://insecure.example", route_km: 0 })).toEqual({ url: null, km: null, note: null, noteAr: null });
  });
  it("carries the ride's own self check-in window, and none for a ride that follows the setting", () => {
    expect(ticketSession({ ...base, bike_slots: '{"_time":"06:00 - 06:30","_ciw":"05:15-07:00"}' })?.ciw).toEqual(["05:15", "07:00"]);
    expect(ticketSession({ ...base, bike_slots: '{"_time":"06:00 - 06:30"}' })?.ciw).toBeUndefined();
  });
  it("says Ride cancelled, or Ride moved when the date differs", () => {
    expect(satTkChip({ kind: "saturday", date: "2026-12-19", rideCancelled: true })).toEqual({ cancelled: true });
    expect(satTkChip({ kind: "saturday", date: "2026-12-19", movedFrom: "2026-12-12" })).toEqual({ moved: "2026-12-19" });
    expect(satTkChip({ kind: "saturday", date: "2026-12-19", movedFrom: "2026-12-19" })).toBeNull();
    expect(satTkChip({ kind: "jcc", date: "2026-12-19", rideCancelled: true })).toBeNull();
  });
  it("shows the route once the breakfast spot is told and while the ride is on, the note in the page's language", () => {
    const r = { url: "https://maps.example/r", km: 42, note: "Corniche loop", noteAr: "حلقة الكورنيش" };
    expect(satTkRoute({ kind: "saturday", satRoute: r }, false, "en")).toEqual({ km: 42, note: "Corniche loop", url: "https://maps.example/r" });
    expect(satTkRoute({ kind: "saturday", satRoute: r }, false, "ar")?.note).toBe("حلقة الكورنيش");
    expect(satTkRoute({ kind: "saturday", satRoute: { ...r, note: null } }, false, "fr")?.note).toBe("حلقة الكورنيش");
    expect(satTkRoute({ kind: "saturday", satRoute: r }, true, "en")).toBeNull();
    expect(satTkRoute({ kind: "saturday", rideCancelled: true, satRoute: r }, false, "en")).toBeNull();
    expect(satTkRoute({ kind: "saturday", satRoute: { url: null, km: null, note: null, noteAr: null } }, false, "en")).toBeNull();
    expect(satTkRoute({ kind: "saturday", satRoute: { url: "javascript:alert(1)", km: null, note: null, noteAr: null } }, false, "en")).toBeNull();
  });
});

describe("the words", () => {
  it("are in every language the site speaks, with the window's two times and the moved date kept", () => {
    for (const { code } of LOCALES) {
      const w = SAT_RIDE_WORDS[code as keyof typeof SAT_RIDE_WORDS];
      expect(w, code).toBeTruthy();
      for (const [k, v] of Object.entries(w)) expect(v.trim(), `${code} ${k}`).not.toBe("");
      expect(w.win, code).toContain("{0}");
      expect(w.win, code).toContain("{1}");
      expect(w.moved, code).toContain("{0}");
    }
  });
});
