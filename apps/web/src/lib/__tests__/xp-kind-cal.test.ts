import { beforeEach, describe, expect, it, vi } from "vitest";
import { xpKindFor } from "../xp/kinds";
import { XP_CAL_HOST, xpCalFeed, xpCalItems, xpCalNote } from "../xp/kind-cal";
import type { XpSession } from "../xp/session";
import { xpKindWords } from "@/components/xp/XpKind.words";
import { free, xs } from "./xp-kind-fixtures";

// A kind's calendar to follow (lib/xp/kind-cal.ts, app/api/xp/cal/[kind]/route.ts; the owner's pick XF14): a public
// kind's listed dates open to everyone, and nothing of anyone.

const loadXp = vi.fn();
vi.mock("@/lib/xp/load", () => ({ loadXp: (locale: string) => loadXp(locale) }));
const { GET } = await import("@/app/api/xp/cal/[kind]/route");

const NOW = Date.parse("2026-12-01T09:00:00Z");
const sat = (id: string, date: string, o: Partial<XpSession> = {}) => free({ id, date, kind: "saturday", name: "Saturday Social Ride", start: "06:30", end: "08:30", gather: "06:00", place: { name: "Meeting point, Corniche", map: null, pin: null }, ...o });
const unfold = (ics: string) => ics.replace(/\r\n /g, "");
const events = (ics: string) => unfold(ics).split("BEGIN:VEVENT").slice(1).map((e) => Object.fromEntries(e.split("\r\n").filter((l) => l.includes(":")).map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1)])));

describe("the feed", () => {
  const items = [sat("2026-12-05-sat", "2026-12-05"), sat("2026-12-12-sat", "2026-12-12", { end: null, gather: undefined })];
  const ics = xpCalFeed({ name: "Saturday Social Ride · MicroMobility", origin: "https://micromobility.sa", lang: "en", items, now: NOW });
  it("is a calendar that names itself and says Riyadh's offset once", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("X-WR-CALNAME:Saturday Social Ride · MicroMobility");
    expect(ics).toContain("BEGIN:VTIMEZONE\r\nTZID:Asia/Riyadh\r\nBEGIN:STANDARD\r\nDTSTART:19700101T000000\r\nTZOFFSETFROM:+0300\r\nTZOFFSETTO:+0300");
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it("gives each date a stable id, Riyadh's times from the gathering to the end, its place and its own address", () => {
    const [a, b] = events(ics);
    expect(a.UID).toBe(`2026-12-05-sat@${XP_CAL_HOST}`);
    expect(a["DTSTART;TZID=Asia/Riyadh"]).toBe("20261205T060000");
    expect(a["DTEND;TZID=Asia/Riyadh"]).toBe("20261205T083000");
    expect(a.SUMMARY).toBe("Saturday Social Ride");
    expect(a.LOCATION).toBe("Meeting point\\, Corniche");
    expect(a.URL).toBe("https://micromobility.sa/experiences/saturday-ride/2026-12-05");
    expect(a.DTSTAMP).toBe("20261201T090000Z");
    // no end said: two hours from the start
    expect(b["DTSTART;TZID=Asia/Riyadh"]).toBe("20261212T063000");
    expect(b["DTEND;TZID=Asia/Riyadh"]).toBe("20261212T083000");
    // the same ids on another read, at another time, on another host
    const again = xpCalFeed({ name: "x", origin: "https://staging.example", items, now: NOW + 86_400_000 });
    expect(events(again).map((e) => e.UID)).toEqual([a.UID, b.UID]);
  });
  it("carries the page's language in each address, and rolls an end past midnight to the next day", () => {
    const late = xs({ id: "late", date: "2026-12-31", start: "22:00", end: "00:30" });
    const [e] = events(xpCalFeed({ name: "x", origin: "https://micromobility.sa", lang: "ar", items: [late], now: NOW }));
    expect(e.URL).toBe("https://micromobility.sa/experiences/open-sports-day/2026-12-31?lang=ar");
    expect(e["DTSTART;TZID=Asia/Riyadh"]).toBe("20261231T220000");
    expect(e["DTEND;TZID=Asia/Riyadh"]).toBe("20270101T003000");
  });
  it("lists only dates open to everyone, of a kind everyone sees, and says nothing of people, prices or places left", () => {
    const mixed = [sat("open", "2026-12-05"), sat("members", "2026-12-12", { members: true }), free({ id: "farm", date: "2026-12-13", kind: "farm" }), sat("untimed", "2026-12-19", { start: null, end: null, gather: undefined })];
    expect(xpCalItems(mixed).map((s) => s.id)).toEqual(["open"]);
    const text = xpCalFeed({ name: "x", origin: "https://micromobility.sa", items: mixed, now: NOW });
    expect(events(text)).toHaveLength(1);
    expect(text).not.toMatch(/ATTENDEE|ORGANIZER|SAR|spots?|seats?|booked/i);
  });
});

describe("a date's note", () => {
  const o = { booth: true, locale: "en", words: xpKindWords("en") };
  const MAP = "https://www.google.com/maps/dir/?api=1&destination=21.624565%2C39.106812";
  const night = xs({ id: "n", date: "2026-12-06", collect: "20:15" });
  it("says when bikes go out, that it is paid at the booth, and the way there", () => {
    expect(xpCalNote(night, o)).toBe(`Bike collection from 8:15 PM. Pay at the booth.\n${MAP}`);
    expect(xpCalNote(night, { ...o, locale: "ar", words: xpKindWords("ar") })).toBe(`استلام الدراجات من 8:15\u00a0م. الدفع عند الكشك.\n${MAP}`);
  });
  it("carries no pay words on a free date, one paid elsewhere, one said no price, or a kind not booked here", () => {
    for (const s of [free({ id: "f", date: "2026-12-06", kind: "jcc", collect: "20:15" }), { ...night, pay: "On their website" }, { ...night, priceFrom: undefined }]) expect(xpCalNote(s, o)).toBe(`Bike collection from 8:15 PM.\n${MAP}`);
    expect(xpCalNote(night, { ...o, booth: false })).not.toMatch(/pay/i);
  });
  it("is the date's own map link where it has no pin, and nothing at all with nothing to say", () => {
    expect(xpCalNote(sat("s", "2026-12-05", { place: { name: "x", map: "https://maps.example/s", pin: null } }), o)).toBe("https://maps.example/s");
    expect(xpCalNote(sat("s", "2026-12-05"), o)).toBe("");
    expect(xpCalFeed({ name: "x", origin: "https://micromobility.sa", items: [sat("s", "2026-12-05")], note: (s) => xpCalNote(s, o), now: NOW })).not.toContain("DESCRIPTION");
  });
  it("is folded and escaped into the entry", () => {
    const text = xpCalFeed({ name: "x", origin: "https://micromobility.sa", items: [night], note: (s) => xpCalNote(s, o), now: NOW });
    expect(events(text)[0].DESCRIPTION).toBe(`Bike collection from 8:15 PM. Pay at the booth.\\n${MAP}`);
    for (const line of text.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});

describe("GET /api/xp/cal/<kind>", () => {
  const call = (kind: string, q = "") => GET(new Request(`https://micromobility.sa/api/xp/cal/${kind}${q}`), { params: Promise.resolve({ kind }) });
  const xp = (sessions: XpSession[], more: Record<string, unknown> = {}) => ({ closed: false, names: { saturday: "Saturday Social Ride", yoga: "Hatha Yoga for Cyclists", farm: "Farm House Night", wed: "Wednesday Community Ride" }, sessions, ...more });
  beforeEach(() => loadXp.mockReset());

  it("answers a public kind's dates as a calendar", async () => {
    loadXp.mockResolvedValue(xp([sat("2026-12-05-sat", "2026-12-05"), sat("m", "2026-12-12", { members: true }), free({ id: "y", date: "2026-12-06", kind: "yoga" })]));
    const r = await call("saturday-ride");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(r.headers.get("cache-control")).toContain("public");
    const body = await r.text();
    expect(body).toContain("X-WR-CALNAME:Saturday Social Ride · MicroMobility");
    expect(events(body).map((e) => e.UID)).toEqual([`2026-12-05-sat@${XP_CAL_HOST}`]); // not the members' date, not another kind's
    expect(loadXp).toHaveBeenCalledWith("en");
  });
  it("reads the page's language from ?lang=", async () => {
    loadXp.mockResolvedValue(xp([sat("2026-12-05-sat", "2026-12-05")]));
    const body = await (await call("saturday-ride", "?lang=ar")).text();
    expect(loadXp).toHaveBeenCalledWith("ar");
    expect(unfold(body)).toContain("URL:https://micromobility.sa/experiences/saturday-ride/2026-12-05?lang=ar");
  });
  it("is not found for a members' kind, a tag holders' kind, the Blood Donation event and a word that is no kind, without reading anything", async () => {
    for (const kind of ["farm-night", "tee-painting", "wednesday-ride", "petromin", "blood-donation", "nothing", "jcc"]) {
      const r = await call(kind);
      expect(r.status, kind).toBe(404);
      expect(await r.text()).not.toMatch(/Farm|Blood|Petromin|Wednesday/i);
    }
    expect(loadXp).not.toHaveBeenCalled();
    expect(xpKindFor("farm").public).toBe(false);
  });
  it("is not found while the rebuilt Experiences are off for the request, or the page is closed", async () => {
    loadXp.mockResolvedValue(null);
    expect((await call("saturday-ride")).status).toBe(404);
    loadXp.mockResolvedValue(xp([sat("a", "2026-12-05")], { closed: true }));
    expect((await call("saturday-ride")).status).toBe(404);
  });
  it("answers an empty calendar for a public kind with no date open to everyone", async () => {
    loadXp.mockResolvedValue(xp([sat("m", "2026-12-12", { members: true })]));
    const r = await call("saturday-ride");
    expect(r.status).toBe(200);
    expect(events(await r.text())).toHaveLength(0);
  });
});
