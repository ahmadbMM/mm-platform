import { afterEach, describe, expect, it, vi } from "vitest";
import { upcoming } from "../src/client/home";
import { canRate, codeOver, isAhead, isDone, isToday } from "../src/client/shift";
import { noteErr, route, S, sessionEnded, type Me, type Mine } from "../src/client/state";

const shift = (o: Partial<Mine>): Mine => ({
  id: "s1", title: "Night", ride_kind: "event", date: "2026-11-20", time: null, location: null, status: "accepted", role: null,
  clock_in: null, clock_out: null, opens_at: null, closes_at: "2026-11-20T19:00:00Z", briefing: null, can_work: false, ...o,
} as Mine);

afterEach(() => { vi.useRealTimers(); S.me = null; });

describe("a shift that runs past midnight (21:00 to 01:00, cut-off 01:00 Riyadh)", () => {
  // 01:00 on the 21st in Riyadh is 22:00 UTC on the 20th
  const night = shift({ clock_in: "2026-11-20T18:00:00Z", can_work: true, closes_at: "2026-11-20T22:00:00Z" });

  it("is still today's and under way at 00:10, not worked yet", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-20T21:10:00Z")); // 00:10 on the 21st in Riyadh
    expect(isDone(night)).toBe(false);
    expect(isAhead(night)).toBe(true);
    expect(isToday(night)).toBe(true);
    expect(canRate(night)).toBe(false);
  });

  it("is worked once its cut-off has passed", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-20T22:05:00Z")); // 01:05
    expect(isDone(night)).toBe(true);
    expect(isAhead(night)).toBe(false);
  });

  it("a day shift is worked from the next day, as before", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-21T06:00:00Z"));
    const day = shift({ clock_in: "2026-11-20T06:00:00Z", closes_at: "2026-11-20T12:00:00Z" });
    expect(isDone(day)).toBe(true);
    expect(isAhead(day)).toBe(false);
  });
});

describe("two shifts on one day", () => {
  it("come in the order they start, whatever order volunteer_me sends them", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-19T06:00:00Z"));
    const evening = shift({ id: "a", starts_at: "2026-11-20T14:00:00Z", closes_at: "2026-11-20T20:00:00Z" });
    const morning = shift({ id: "b", starts_at: "2026-11-20T03:00:00Z", closes_at: "2026-11-20T08:00:00Z" });
    const later = shift({ id: "c", date: "2026-11-21", starts_at: "2026-11-21T03:00:00Z", closes_at: "2026-11-21T08:00:00Z" });
    S.me = { id: "v1", name: "Sara", hours: 0, account: null, status: "active", agreed: true, mine: [later, evening, morning] } as unknown as Me;
    expect(upcoming().map((x) => x.id)).toEqual(["b", "a", "c"]);
  });
});

describe("a free-ride code past its last day", () => {
  it("is over from the day after, in Riyadh, and never without a date", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-24T21:30:00Z")); // 00:30 on the 25th in Riyadh
    expect(codeOver("2026-12-24")).toBe(true);
    expect(codeOver("2026-12-25")).toBe(false); // good through its last day
    expect(codeOver("2026-12-23T21:00:00+00:00")).toBe(true);
    expect(codeOver(null)).toBe(false);
    expect(codeOver("")).toBe(false);
  });
});

describe("an address cut mid-escape", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it("is read as it stands instead of throwing", () => {
    vi.stubGlobal("location", { hash: "#o/abc%" });
    expect(route()).toEqual({ name: "o", id: "abc%" });
    vi.stubGlobal("location", { hash: "#check/MM%2D1" });
    expect(route()).toEqual({ name: "check", id: "MM-1" });
  });
});

describe("a session ended on the server", () => {
  it("signs the page out on VOL_TOKEN, and on nothing else", () => {
    S.me = { id: "c1", mine: [] } as unknown as Me;
    expect(sessionEnded({ code: "VOL_CLOSED" })).toBe(false);
    expect(S.me).not.toBeNull();
    noteErr({ code: "VOL_TOKEN" });
    expect(S.me).toBeNull();
    expect(S.prof).toBeNull();
    expect(S.opps).toBeNull();
  });
});
