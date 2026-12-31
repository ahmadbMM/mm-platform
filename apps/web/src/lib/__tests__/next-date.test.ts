import { describe, expect, it } from "vitest";
import { CIRCUIT_ROUTE, nextOnRoute, openDates } from "../next-date";
import type { RideSession } from "../rides";
import { XP_V2_KEY } from "../xp/switch";

const s = (o: Partial<RideSession>): RideSession => ({ id: `${o.date}-${o.kind}`, date: "2027-01-09", full: false, title: null, kind: "saturday", members: true, free: true, times: ["06:00", "06:30"], gather: true, noCarbon: true,
  description: null, price: null, seats: null, routeSlug: null, collect: null, ...o }) as RideSession;
const at = new Date("2027-01-05T09:00:00Z"), on = { [XP_V2_KEY]: true };

describe("openDates", () => {
  const rides = { prices: [], sessions: [
    s({ date: "2027-01-16", routeSlug: "obhur-loop" }), s({ date: "2027-01-09", routeSlug: "obhur-loop", full: true }), s({ date: "2027-01-23", routeSlug: "obhur-loop" }),
    s({ date: "2027-01-06", kind: "jcc", times: ["21:00", "23:00"], gather: false }), s({ date: "2027-01-07", kind: "petromin", routeSlug: "obhur-loop" }), s({ date: "2027-01-08", kind: "wed", routeSlug: "obhur-loop" }),
  ] };
  it("gives each route its soonest date with places, of a kind every visitor sees", () => {
    const d = openDates(rides, on, at);
    expect(nextOnRoute(d, "obhur-loop")).toMatchObject({ date: "2027-01-16", href: "/experiences/saturday-ride/2027-01-16" });
    expect(nextOnRoute(d, CIRCUIT_ROUTE)?.href).toBe("/experiences/open-sports-day/2027-01-06");
    expect(nextOnRoute(d, "south-corniche")).toBeNull();
    expect(nextOnRoute(d, "")).toBeNull();
  });
  it("gives none before booking opens for it, or while the dates have no pages", () => {
    expect(openDates(rides, { ...on, "booking.window": { days: 2 } }, at).map((x) => x.date)).toEqual(["2027-01-06"]);
    expect(openDates(rides, null, at)).toEqual([]);
    expect(openDates(null, on, at)).toEqual([]);
  });
});
