import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Home's Riyadh Marathon Build Up Race card (lib/rm10k-server.ts): what is asked for it, and for whom. Home waits for it, so a
// read that fails or is slow must leave the card out and never hold the page.
const db = vi.hoisted(() => ({ asked: [] as string[], rides: async (): Promise<unknown> => null, xp: async (): Promise<unknown> => null }));
vi.mock("../rides", async (real) => ({ ...(await real<typeof import("../rides")>()), loadRides: () => { db.asked.push("rides"); return db.rides(); } }));
vi.mock("../xp/load", () => ({ loadXp: () => { db.asked.push("xp"); return db.xp(); } }));

import { toSession } from "../rides";
import { buildUpHome } from "../rm10k-server";

const ACCT = { id: "c-test", token: "a1b2c3d4e5f6a7b8c9d0" };
const row = (slots: Record<string, unknown> = {}) => toSession({
  id: "2026-12-26-rm", session_date: "2026-12-26", status: "open", event_kind: "community", ride_kind: "rm10k", open_to_all: false, paid_ride: false, needs_approval: false,
  capacity: 200, spots: 200, bike_slots: JSON.stringify({ _time: "05:30 - 06:00", ...slots }), reveal_at: "infinity",
})!;
const RACE = { id: "2026-12-26-rm", kind: "rm10k", featured: true };
const xp = (member: boolean) => ({ sessions: member ? [{ id: "2026-12-25-fri", kind: "fri", featured: true }, RACE] : [], viewer: { member }, today: "2026-12-24" });

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse("2026-12-24T21:00:00+03:00") });
  db.asked = [];
  db.rides = async () => ({ sessions: [row()], prices: [] });
  db.xp = async () => xp(true);
});
afterEach(() => { vi.useRealTimers(); });

describe("Home's Build Up Race card", () => {
  it("a community member's: the race's date as Experiences lists it to them", async () => {
    expect(await buildUpHome(ACCT, "en")).toEqual({ s: RACE, today: "2026-12-24" });
    expect(vi.getTimerCount()).toBe(0); // nothing left running behind the page
  });
  it("nobody else's, and nothing is asked for a visitor who is not signed in", async () => {
    expect(await buildUpHome(null, "en")).toBeNull();
    expect(db.asked).toEqual([]);
    db.xp = async () => xp(false);
    expect(await buildUpHome(ACCT, "en")).toBeNull();
  });
  it("asks nothing of the account while no featured date of it is still ahead", async () => {
    db.rides = async () => ({ sessions: [row({ _feat: 0 })], prices: [] }); // Featured off
    expect(await buildUpHome(ACCT, "en")).toBeNull();
    db.rides = async () => ({ sessions: [row()], prices: [] });
    vi.setSystemTime(Date.parse("2026-12-26T06:00:00+03:00")); // the first wave has gone: the row is still on the books all day
    expect(await buildUpHome(ACCT, "en")).toBeNull();
    db.rides = async () => null; // the sessions could not be read
    expect(await buildUpHome(ACCT, "en")).toBeNull();
    expect(db.asked).toEqual(["rides", "rides", "rides"]);
  });
  it("still up on the morning, until the first wave", async () => {
    vi.setSystemTime(Date.parse("2026-12-26T05:59:00+03:00"));
    expect(await buildUpHome(ACCT, "en")).toMatchObject({ s: RACE });
  });
  it("a read that fails leaves the card out, never Home", async () => {
    db.xp = async () => { throw new Error("no answer"); };
    expect(await buildUpHome(ACCT, "en")).toBeNull();
    db.rides = async () => { throw new Error("no answer"); };
    expect(await buildUpHome(ACCT, "en")).toBeNull();
  });
  it("a slow read is waited for 4 seconds and no more", async () => {
    let done: unknown = "waiting";
    db.xp = () => new Promise(() => {});
    void buildUpHome(ACCT, "en").then((v) => { done = v; });
    await vi.advanceTimersByTimeAsync(3999);
    expect(done).toBe("waiting");
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBeNull();
  });
});
