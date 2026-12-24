import { describe, expect, it } from "vitest";
import { pendingAny } from "../pending-any";

// Which of the five pop-ups could have something waiting, from one read of the account's rows (api/account/pending).
const row = (id: string, sid: string, date: string, o: Record<string, unknown> = {}) =>
  ({ id, session_id: sid, session_date: date, status: "waiting", customer_id: "c1", queue_num: 1, name: "Sara Ali", waiver_version: "ride-v4", share_at: "2026-10-01T00:00:00Z", ...o });

describe("pendingAny", () => {
  it("says nothing waits for an account with no bookings", () => {
    expect(pendingAny([], "2026-10-04", "c1")).toEqual({ waiver: false, share: false, club: false, race: false, rating: false });
  });
  it("says a waiver could wait for a coming ride with none agreed, and not for one that is another account's", () => {
    expect(pendingAny([row("a", "j1", "2099-03-01", { waiver_version: null })], "2026-10-04", "c1").waiver).toBe(true);
    expect(pendingAny([row("a", "j1", "2099-03-01", { waiver_version: null, customer_id: "other" })], "2026-10-04", "c1").waiver).toBe(false);
    expect(pendingAny([row("a", "j1", "2099-03-01")], "2026-10-04", "c1").waiver).toBe(false);
  });
  it("says a rating could wait for a finished ride that has none", () => {
    expect(pendingAny([row("p1", "s-2026-10-04", "2026-10-04", { status: "done", rating: null })], "2026-10-08", "c1").rating).toBe(true);
    expect(pendingAny([row("p1", "s-2026-10-04", "2099-10-04")], "2026-10-08", "c1").rating).toBe(false);
  });
});
