import { describe, expect, it } from "vitest";
import { EVENT_CARDS, EVENT_OF, rentsBikes } from "../event-info";
import { MEMBERS_EYES } from "../farm";
import { rideKind, toSession, type RideKind } from "../rides";
import { XP_KINDS, XP_SLUGS, xpKindFor, xpKindOf, xpKindsOfCard, xpSeenBy, xpSlug, XP_HOLD, xpHeld } from "../xp/kinds";

// The kind registry of the rebuilt Experiences (lib/xp/kinds.ts): every kind the booking system makes has exactly one
// slug, and what each entry says is today's rule.

const KINDS: RideKind[] = ["jcc", "saturday", "swim", "workshop", "petromin", "snd96", "event", "runher", "vlap", "defe5k", "rm10k", "arena", "blood", "yoga", "farm", "ktri", "paint", "wed", "ktbus", "fri", "t100r", "tyouth", "alula"];

describe("the kinds", () => {
  it("are the owner's slugs, each once, one for every ride kind and one ride kind for each", () => {
    expect([...XP_SLUGS]).toEqual(["open-sports-day", "saturday-ride", "wednesday-ride", "pool", "yoga", "tee-painting", "farm-night", "kaust-triathlon", "kaust-transport", "defe-run", "build-up-race", "alula-trip",
      "petromin", "run-for-her", "victory-lap", "arena-heros", "blood-donation", "t100", "national-day", "events", "friday-ride", "saudi-arabia-t100", "triathlon-youth"]);
    expect(new Set(XP_SLUGS).size).toBe(XP_SLUGS.length);
    expect(XP_KINDS.map((k) => k.slug)).toEqual([...XP_SLUGS]);
    expect(new Set(XP_KINDS.map((k) => k.kind)).size).toBe(XP_KINDS.length);
    expect(XP_KINDS.map((k) => k.kind).sort()).toEqual([...KINDS].sort());
    for (const k of KINDS) {
      expect(xpKindOf(xpSlug(k))?.kind, k).toBe(k);
      expect(XP_KINDS.filter((x) => x.kind === k).length, k).toBe(1);
    }
    for (const slug of XP_SLUGS) expect(slug, slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    // never the fixed page beside them
    expect(xpKindOf("learn")).toBeNull();
  });
  it("name the circuit evening, the rides, the pool and the rest as the owner listed them", () => {
    expect(xpSlug("jcc")).toBe("open-sports-day");
    expect(xpSlug("saturday")).toBe("saturday-ride");
    expect(xpSlug("wed")).toBe("wednesday-ride");
    expect(xpSlug("swim")).toBe("pool");
    expect(xpSlug("paint")).toBe("tee-painting");
    expect(xpSlug("farm")).toBe("farm-night");
    expect(xpSlug("ktri")).toBe("kaust-triathlon");
    expect(xpSlug("defe5k")).toBe("defe-run");
    expect(xpSlug("runher")).toBe("run-for-her");
    expect(xpSlug("vlap")).toBe("victory-lap");
    expect(xpSlug("arena")).toBe("arena-heros");
    expect(xpSlug("blood")).toBe("blood-donation");
    expect(xpSlug("workshop")).toBe("t100");
    expect(xpSlug("snd96")).toBe("national-day");
    expect(xpSlug("event")).toBe("events");
  });
  it("resolve every session the booking system can make to exactly one slug, an unknown kind as the Saturday ride", () => {
    const row = (ride_kind: unknown, event_kind = "community") => ({ id: "x", session_date: "2099-01-01", status: "open", ride_kind, event_kind, bike_slots: "{}" });
    for (const k of KINDS.filter((x) => x !== "jcc")) expect(xpSlug(toSession(row(k))?.kind ?? toSession(row(k), true)!.kind), k).toBe(xpSlug(k));
    expect(xpSlug(rideKind(row(null, "regular")))).toBe("open-sports-day");
    expect(xpSlug(rideKind(row("something-new")))).toBe("saturday-ride");
    expect(xpKindFor("something-new").slug).toBe("saturday-ride");
    for (const bad of ["", "Yoga", "yoga/", "open sports day", "jcc", "community", null, undefined]) expect(xpKindOf(bad), String(bad)).toBeNull();
  });
  it("map each to the event card it is listed under today, every card to at least one kind", () => {
    for (const k of XP_KINDS) expect(k.card, k.kind).toBe(k.kind === "petromin" ? "petromin" : EVENT_OF[k.kind]);
    for (const c of EVENT_CARDS) expect(xpKindsOfCard(c.key).length, c.key).toBeGreaterThan(0);
    expect(xpKindsOfCard("jcc").map((k) => k.slug)).toEqual(["open-sports-day"]);
    expect(xpKindsOfCard("petromin").map((k) => k.slug)).toEqual(["petromin"]);
    expect(xpKindsOfCard("community").map((k) => k.kind).sort()).toEqual(["alula", "defe5k", "farm", "fri", "ktbus", "ktri", "paint", "rm10k", "saturday", "swim", "t100r", "tyouth", "wed", "yoga"]);
    expect(xpKindsOfCard("nothing")).toEqual([]);
    expect(xpKindsOfCard(null)).toEqual([]);
  });
  it("say the price per bike where bikes are rented, per person where the session carries its own price, else nothing", () => {
    for (const k of XP_KINDS) {
      if (rentsBikes(k.kind)) expect(k.unit, k.kind).toBe("bike");
      else expect(k.unit, k.kind).toBe(["event", "vlap", "arena", "paint", "alula"].includes(k.kind) ? "person" : null);
    }
    expect(XP_KINDS.filter((k) => k.unit === "bike").map((k) => k.kind).sort()).toEqual(["jcc", "petromin", "saturday", "snd96", "tyouth", "wed"]); // not the Friday Ride: own bikes (2026-12-10)
  });
  it("go straight to the review where there is nothing to choose (XL08-C)", () => {
    // the DEFE 5KM Run is not one of them: its runner step asks the runner's details, as the booking app's does (XB02-A)
    expect(XP_KINDS.filter((k) => !k.riders).map((k) => k.kind).sort()).toEqual(["paint", "swim", "workshop", "yoga"]); // not the Friday Ride since 2026-12-20: its Ride group is chosen
  });
  it("hold a kind back to the booking app until its day: the KAUST Triathlon through its registration week", () => {
    expect(XP_HOLD).toEqual({ ktri: "2026-12-05" });
    expect(xpHeld("ktri", "2026-12-01")).toBe(true);
    expect(xpHeld("ktri", "2026-12-04")).toBe(true);
    expect(xpHeld("ktri", "2026-12-05")).toBe(false);
    expect(xpHeld("defe5k", "2026-12-01")).toBe(false);
  });
  it("book on the website every kind the old page booked, and each kind XB02-A has brought here", () => {
    expect(XP_KINDS.filter((k) => k.here).map((k) => k.kind).sort()).toEqual(["defe5k", "event", "farm", "fri", "jcc", "ktbus", "ktri", "paint", "petromin", "runher", "saturday", "snd96", "swim", "t100r", "tyouth", "vlap", "wed", "workshop", "yoga"]);
  });
  it("hide the members' kinds and the Petromin nights as today's page does, and keep them out of anything public", () => {
    for (const k of XP_KINDS) {
      expect(k.seen, k.kind).toBe(k.kind === "petromin" ? "petromin" : k.kind === "tyouth" ? "tag" : MEMBERS_EYES.has(k.kind) ? "members" : "all");
      expect(k.public, k.kind).toBe(k.seen === "all");
    }
    expect(XP_KINDS.filter((k) => k.seen === "members").map((k) => k.kind).sort()).toEqual(["alula", "farm", "ktbus", "paint", "rm10k", "wed"]); // the Riyadh Marathon Build Up Race since 2026-12-24, the AlUla Trail Race Trip since 2026-12-28
    const nobody = { member: false, petromin: false }, member = { member: true, petromin: false }, holder = { member: false, petromin: true };
    expect(xpSeenBy(xpKindFor("farm"), nobody)).toBe(false);
    expect(xpSeenBy(xpKindFor("farm"), member)).toBe(true);
    expect(xpSeenBy(xpKindFor("farm"), holder)).toBe(false);
    expect(xpSeenBy(xpKindFor("petromin"), member)).toBe(false);
    expect(xpSeenBy(xpKindFor("petromin"), holder)).toBe(true);
    expect(xpSeenBy(xpKindFor("yoga"), nobody)).toBe(true);
    // the Friday Ride: seen by everyone since 2026-12-10, booked by its tag's holders alone (lib/fri.ts)
    expect(xpKindFor("fri").seen).toBe("all");
    expect(xpSeenBy(xpKindFor("fri"), nobody)).toBe(true);
    expect(xpSeenBy(xpKindFor("fri"), holder)).toBe(true);
    expect(xpKindFor("fri").riders).toBe(true); // its Ride group (2026-12-20)
  });
  it("take their names from Experiences' own fields, but for the four whose names are the server's", () => {
    expect(XP_KINDS.filter((k) => k.nameKey === null).map((k) => k.kind).sort()).toEqual(["blood", "farm", "fri", "petromin", "t100r", "tyouth"]);
    expect(new Set(XP_KINDS.map((k) => k.nameKey).filter(Boolean)).size).toBe(17); // buName, the Riyadh Marathon Build Up Race's (2026-12-24); alName, the AlUla Trail Race Trip's (2026-12-28)
    for (const k of XP_KINDS) expect(k.color, k.kind).toMatch(/^#[0-9a-f]{6}$/);
  });
});
