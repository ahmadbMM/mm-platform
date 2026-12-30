import { describe, expect, it } from "vitest";
import { xpWords } from "@/components/xp/xp.words";
import { toSession, type RideKind, type RidePrice, type RideSession } from "../rides";
import { askedFor, matchScore, fold } from "../fold";
import { folded, snippet } from "../site-search";
import { xpSearchPrices, xpSearchRides } from "../xp/search-rides";
import { buildXpSessions } from "../xp/session";

/** Whether a text answers all that was typed. */
const holds = (text: string, q: string) => matchScore(askedFor(q), fold(text)) >= 1;

// The site's search (the owner's pick 4, 2026-12-30): how what is typed is matched (lib/fold.ts), and the rides in it
// (lib/xp/search-rides.ts): one entry for each kind every visitor may see, never one kept for members or a tag's holders.
describe("what is typed", () => {
  it("is compared word by word, in Arabic however its letters are typed", () => {
    expect(holds("Saturday Social Ride", " saturday  RIDE")).toBe(true);
    expect(holds("Saturday Social Ride", "saturday pool")).toBe(false);
    expect(holds("الأسعار", "اسعار")).toBe(true);
    expect(holds("جولة السبت", "جوله السبت")).toBe(true);
    expect(holds("تعلّم", "تعلم")).toBe(true);
  });
  it("shows the part of a long answer around the first word", () => {
    const long = `${"a ".repeat(60)}warranty ${"b ".repeat(80)}`;
    const s = snippet(long, askedFor("warranty x"));
    expect(s).toContain("warranty");
    expect(s.startsWith("…") && s.endsWith("…")).toBe(true);
    expect(snippet("Short", askedFor("none"))).toBe("Short");
  });
});

const KINDS = ["jcc", "saturday", "swim", "workshop", "petromin", "snd96", "event", "runher", "vlap", "defe5k", "arena", "blood", "yoga", "farm", "ktri", "paint", "wed", "ktbus", "fri", "t100r", "tyouth", "alula", "rm10k", "testride"] as RideKind[];
const NAMES = Object.fromEntries(KINDS.map((k) => [k, `name:${k}`])) as Record<RideKind, string>;
const PRICES: RidePrice[] = [{ type: "Road", price: 75 }, { type: "Hybrid", price: 57.5 }];
const sess = (id: string, date: string, kind: string | null, more: Record<string, unknown> = {}): RideSession => toSession({
  id, session_date: date, status: "open", title: null, ride_kind: kind, event_kind: kind ? "community" : "regular", bike_slots: JSON.stringify({ _time: "21:00 - 23:00" }),
  open_to_all: true, paid_ride: !kind, capacity: 40, needs_approval: false, location: null, meet_url: null, cancelled_at: null, draft: false, opens_at: null, ...more,
}, false, true)!;
const list = (rows: RideSession[]) => buildXpSessions({
  sessions: rows, prices: PRICES, facts: {}, locale: "en", now: "2026-12-01T12:00", nowMs: Date.parse("2026-12-01T09:00:00Z"), viewer: { member: false, petromin: false, vlap: false, held: new Map() }, window: null, satLink: false,
  names: NAMES, enNames: NAMES, venue: { meetingPoint: "Meeting point", venueCircuit: "Jeddah Corniche Circuit", venueJyc: "Jeddah Yacht Club" }, circuitMap: "https://maps.example/jcc",
});
const rides = (rows: RideSession[], weekly: string[] = []) =>
  xpSearchRides({ sessions: list(rows), weekly: new Set(weekly), names: NAMES, also: (k) => `en:${k} ar:${k}`, locale: "en", today: "2026-12-01", words: xpWords("en") });

describe("the rides in the search", () => {
  const ROWS = [sess("j1", "2026-12-06", null), sess("j2", "2026-12-08", null), sess("s1", "2026-12-05", "saturday", { open_to_all: false, location: "Al Balad" }), sess("e1", "2026-12-09", "event", { title: "Night Market Ride", location: "Al Balad", paid_ride: true, price: 130 }),
    ...["farm", "paint", "wed", "ktbus", "rm10k", "alula", "petromin", "tyouth"].map((k, i) => sess(`m${i}`, "2026-12-07", k))];
  it("are the kinds every visitor may see, one entry each, the soonest first, with the next date and the price", () => {
    expect(rides(ROWS).map((x) => [x.title, x.text, x.href])).toEqual([
      ["name:saturday", "Sat 5 Dec · Community members · Free", "/experiences/saturday-ride"],
      ["name:jcc", "Sun 6 Dec · from SAR 57.50 per bike", "/experiences/open-sports-day"],
      ["Night Market Ride", "Wed 9 Dec · SAR 130 per person", "/experiences/events"],
    ]);
  });
  it("are found by their names, their place, their days and what people call them", () => {
    const found = (q: string) => folded(rides(ROWS)).filter((x) => matchScore(askedFor(q), x.t, x.rest) >= 1).map((x) => x.href.split("/")[2]);
    expect(found("night")).toEqual(["open-sports-day", "events"]);
    expect(found("saturday ride")).toEqual(["saturday-ride"]);
    expect(found("corniche circuit")).toEqual(["open-sports-day"]);
    expect(found("tuesday")).toEqual(["open-sports-day"]);
    expect(found("الثلاثاء")).toEqual(["open-sports-day"]);
    expect(found("ar:saturday")).toEqual(["saturday-ride"]);
  });
  it("keep a weekly ride between two dates, without a date, and leave out one that is over", () => {
    expect(rides([], ["saturday", "wed"]).map((x) => [x.title, x.text])).toEqual([["name:saturday", ""]]);
    expect(rides([])).toEqual([]);
  });
  it("say the prices in one line", () => {
    expect(xpSearchPrices({ sessions: list(ROWS), names: NAMES, locale: "en", words: xpWords("en") })).toBe("name:jcc from SAR 57.50 per bike · Night Market Ride SAR 130 per person");
  });
});
