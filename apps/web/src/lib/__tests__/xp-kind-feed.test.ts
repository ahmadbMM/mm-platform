import { beforeEach, describe, expect, it, vi } from "vitest";
import { toSession, type RideKind, type RideSession } from "../rides";
import type { TicketRow } from "../tickets";
import { xpFeed } from "../xp/kind-feed";
import { XP_KINDS } from "../xp/kinds";
import { buildXpSessions, type XpSession, type XpViewer } from "../xp/session";
import { FACTS, free, xs } from "./xp-kind-fixtures";

// The rides anyone can book, as data for a booking partner (lib/xp/kind-feed.ts, GET /api/xp/feed): public kinds and
// dates alone, each with its name, a price anyone may pay and its own address.
const loadXp = vi.fn();
vi.mock("@/lib/xp/load", () => ({ loadXp: (locale: string) => loadXp(locale) }));
const { GET } = await import("@/app/api/xp/feed/route");

const names = Object.fromEntries(XP_KINDS.map((k) => [k.kind, `Kind ${k.kind}`])) as Record<RideKind, string>;
const facts = Object.fromEntries(XP_KINDS.map((k) => [k.kind, FACTS])) as Record<RideKind, typeof FACTS>;
const feed = (sessions: XpSession[], locale = "en") => xpFeed({ sessions, names, facts, locale });
const jcc = xs({ id: "a", date: "2026-12-26" });

describe("the feed", () => {
  it("lists each kind with its dates: name, times, place, price and the date's own address", () => {
    const yoga = free({ id: "y", date: "2026-12-27", kind: "yoga", start: "17:00", end: null, place: { name: "SILKDEER", map: null, pin: null } });
    expect(feed([jcc, yoga, xs({ id: "b", date: "2026-12-29", from: false, status: "few" })])).toEqual([
      { id: "open-sports-day", name: "Kind jcc", text: null, image: "https://micromobility.sa/share/xp/open-sports-day.jpg", url: "https://micromobility.sa/experiences/open-sports-day?lang=en", dates: [
        { name: "name:jcc", date: "2026-12-26", start: "20:00", end: "22:00", place: "Jeddah Corniche Circuit", price: 57.5, from: true, per: "bike", url: "https://micromobility.sa/experiences/open-sports-day/2026-12-26?lang=en" },
        { name: "name:jcc", date: "2026-12-29", start: "20:00", end: "22:00", place: "Jeddah Corniche Circuit", price: 57.5, from: false, per: "bike", url: "https://micromobility.sa/experiences/open-sports-day/2026-12-29?lang=en" },
      ] },
      { id: "yoga", name: "Kind yoga", text: null, image: "https://micromobility.sa/share/xp/yoga.jpg", url: "https://micromobility.sa/experiences/yoga?lang=en", dates: [
        { name: "name:yoga", date: "2026-12-27", start: "17:00", end: null, place: "SILKDEER", price: 0, from: false, per: null, url: "https://micromobility.sa/experiences/yoga/2026-12-27?lang=en" },
      ] },
    ]);
  });
  it("speaks the language asked for, with staff's own line and photo of the kind", () => {
    const own = { ...facts, jcc: { ...FACTS, pitch: "أمسية على الحلبة", photos: [{ src: "/media/circuit.jpg", alt: "" }] } };
    expect(xpFeed({ sessions: [jcc], names, facts: own, locale: "ar" })[0]).toMatchObject({ text: "أمسية على الحلبة", image: "https://micromobility.sa/media/circuit.jpg", url: "https://micromobility.sa/experiences/open-sports-day?lang=ar", dates: [{ url: "https://micromobility.sa/experiences/open-sports-day/2026-12-26?lang=ar" }] });
  });
  it("leaves out every date that not everyone can book here, now, at a price that is said", () => {
    const untold = xs({ id: "n", date: "2026-12-26" });
    delete untold.priceFrom;
    const out: Record<string, XpSession> = {
      "a members' date": { ...jcc, members: true },
      "one members book first, as a visitor sees it": { ...jcc, status: "membersFirst", bookable: false },
      "one members book first, as a member sees it": { ...jcc, early: true },
      "men only": { ...jcc, gender: "male" }, "women only": { ...jcc, gender: "female" },
      "a full one": { ...jcc, status: "full", bookable: false }, "a waitlist": { ...jcc, status: "waitlist" }, "one not open yet": { ...jcc, status: "notOpen", bookable: false },
      "one where staff approve each rider": { ...jcc, approval: true },
      "one taken by ride code": free({ id: "s", date: "2026-12-26", kind: "saturday", byCode: true }),
      "one booked on another site": { ...jcc, out: "https://race.example" },
      "one with no price said": untold, "one with no time": { ...jcc, start: null, end: null },
      "Victory Lap, whose price its own riders alone are told": xs({ id: "v", date: "2026-12-26", kind: "vlap" }),
    };
    for (const [why, s] of Object.entries(out)) expect(feed([s]), why).toEqual([]);
    // nor any kind that is not everyone's, whatever its date says
    for (const k of XP_KINDS.filter((x) => !x.public || !x.nameKey)) expect(feed([free({ id: k.slug, date: "2026-12-26", kind: k.kind })]), k.slug).toEqual([]);
    expect(feed([{ ...jcc, gender: "mixed" }])).toHaveLength(1);
  });
  it("is the same for a member with every tag and a booking as for a stranger: what they alone see or may book is never in it", () => {
    const row = (id: string, kind: string | null, more: Record<string, unknown> = {}): RideSession => toSession({
      id, session_date: "2026-12-26", status: "open", title: null, ride_kind: kind, event_kind: kind ? "community" : "regular", bike_slots: JSON.stringify({ _time: "20:00 - 22:00" }),
      open_to_all: true, paid_ride: !kind, capacity: 40, needs_approval: false, location: null, meet_url: null, cancelled_at: null, draft: false, opens_at: null, ...more,
    }, false, true)!;
    const sessions = [row("open", null), row("yoga", "yoga"), row("first", "swim", { public_at: "2026-12-25T09:00:00Z" }), row("sat", "saturday", { open_to_all: false }), row("farm", "farm"),
      row("t100", "workshop", { needs_approval: true }), row("petro", "petromin"), row("vl", "vlap", { price: 150, paid_ride: true }), row("fri", "fri")];
    const seenBy = (v: Omit<XpViewer, "held">, held: XpViewer["held"] = new Map()) => buildXpSessions({
      sessions, prices: [{ type: "Road", price: 75 }], facts: {}, locale: "en", now: "2026-12-24T12:00", nowMs: Date.parse("2026-12-24T09:00:00Z"), viewer: { ...v, held }, window: null, satLink: false,
      names, enNames: names, venue: { meetingPoint: "Meeting point", venueCircuit: "Jeddah Corniche Circuit", venueJyc: "Jeddah Yacht Club" }, circuitMap: "",
    });
    const stranger = seenBy({ member: false, petromin: false, vlap: false });
    const member = seenBy({ member: true, petromin: true, vlap: true }, new Map([["open", [{ status: "waiting", approval: null, partner: null, sessionId: "open" } as TicketRow]]]));
    expect(member.length).toBeGreaterThan(stranger.length);
    expect(feed(stranger).map((k) => k.id)).toEqual(["open-sports-day", "yoga"]);
    expect(feed(member)).toEqual(feed(stranger));
  });
  it("never holds a number of places or people, nor what the visitor who asks holds", () => {
    expect(JSON.stringify(feed([{ ...jcc, held: "booked", status: "few" }]))).not.toMatch(/capacity|places?_|left|seats?|spots?|held|booked|status|few/i);
  });
});

describe("GET /api/xp/feed", () => {
  const xp = { closed: false, names, facts: { kinds: facts }, sessions: [jcc] };
  beforeEach(() => loadXp.mockReset());
  const get = (q = "") => GET(new Request(`https://micromobility.sa/api/xp/feed${q}`));
  it("answers in the language asked for, English for none or an unknown one", async () => {
    loadXp.mockResolvedValue(xp);
    const res = await get("?lang=ar");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    const body = await res.json();
    expect(body).toMatchObject({ lang: "ar", currency: "SAR", timeZone: "Asia/Riyadh" });
    expect(body.kinds).toEqual(JSON.parse(JSON.stringify(feed([jcc], "ar"))));
    for (const q of ["", "?lang=xx"]) expect((await (await get(q)).json()).lang).toBe("en");
    expect(loadXp.mock.calls.map(([l]) => l)).toEqual(["ar", "en", "en"]);
  });
  it("is not found while the rebuilt Experiences are off, or closed to visitors", async () => {
    for (const off of [null, { ...xp, closed: true }]) {
      loadXp.mockResolvedValue(off);
      const res = await get();
      expect(res.status).toBe(404);
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
  });
});
