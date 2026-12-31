import { describe, expect, it } from "vitest";
import { ownerOpen, promoDiscount, promoRows, rentalTotal, riderPrices, type BookSession, type Rider } from "../booking";
import { accountFrom, liveSession, ownerLive } from "../booking-server";

// The BBG tag (rentals 20261231220000; the user, 2026-12-31): an owner's account books everything on the house, for every
// rider, and always has a place.
const prices = { Road: 75, Hybrid: 60 };
const riders: Rider[] = [{ name: "", height: "170", type: "Road" }, { name: "Fay Friend", height: "170", type: "Hybrid" }];
const s = { free: false, seat: null };

describe("an owner's account (BBG)", () => {
  const own = accountFrom("Olive Owner", { perks: "bbg", default_pay: "house" }, [], true, []);
  const vv = accountFrom("Vera Vvip", { perks: null, default_pay: "house" }, [], false, []);
  it("is free for every rider it books; a VVIP is for itself alone", () => {
    expect(own.bbg).toBe(true);
    expect(vv.bbg).toBeUndefined();
    expect(rentalTotal(s, riders, prices, own)).toEqual([0, 0]);
    expect(riderPrices({ free: false, seat: 130 }, riders, prices, own).map((x) => x.kind)).toEqual(["house", "house"]);
    expect(rentalTotal(s, riders, prices, vv)).toEqual([60, 60]);
  });
  it("spends no code", () => {
    const p = { code: "TEN", kind: "pct", value: 10, appliesTo: null };
    expect(promoRows(p, s, riders, own)).toEqual([false, false]);
    expect(promoDiscount(p, s, riders, prices, own)).toBe(0);
  });
  it("finds a full, unopened or part-closed session open", () => {
    const x = ownerOpen({ id: "2099-03-01", kind: "jcc", full: true, fbk: true, opens: "Opens Sunday", left: 0, closedTypes: ["Road"], typeLeft: { Road: 0 }, wait: true, wlCap: 0, approval: true } as unknown as BookSession);
    expect(x).toEqual({ id: "2099-03-01", kind: "jcc", full: false, opens: null, left: null, closedTypes: [], satLink: null, wlCap: null, approval: false });
    const live = liveSession({ id: "2099-03-01", session_date: "2099-03-01", status: "full", capacity: 1, closed_types: ["Road"] }, "2026-12-31")!;
    expect(live.full).toBe(true);
    expect(ownerLive(live)).toMatchObject({ full: false, open: true, closedTypes: [], wlCap: null });
  });
});
