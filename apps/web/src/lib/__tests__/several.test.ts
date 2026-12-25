import { afterEach, describe, expect, it, vi } from "vitest";
import { severalDates } from "../pay/several";

// Several circuit nights in one booking (the pick's "Several dates", POST /api/booking `more`): not while each must be paid
// online, because a payment is made and held for one booking.
describe("severalDates", () => {
  const keys = { MOYASAR_PUBLISHABLE_KEY: "pk_test_x", MOYASAR_SECRET_KEY: "sk_test_x", MOYASAR_WEBHOOK_SECRET: "whsec-token", PAY_SERVER_KEY: "k".repeat(40) };
  const set = (o: Record<string, string>) => { for (const [k, v] of Object.entries(o)) vi.stubEnv(k, v); };
  afterEach(() => { vi.unstubAllEnvs(); });

  it("is off only while online payment is on, required and has its keys", () => {
    set(keys);
    expect(severalDates({ "pay.enabled": true })).toBe(false); // required unless staff say otherwise
    expect(severalDates({ "pay.enabled": true, "pay.bookings": "required" })).toBe(false);
    expect(severalDates({ "pay.enabled": true, "pay.bookings": "optional" })).toBe(true);
    expect(severalDates({ "pay.enabled": true, "pay.bookings": "off" })).toBe(true);
    expect(severalDates({ "pay.enabled": false })).toBe(true);
    expect(severalDates(null)).toBe(true);
    set({ ...keys, MOYASAR_SECRET_KEY: "" });
    expect(severalDates({ "pay.enabled": true })).toBe(true); // nothing can be paid online: booked as on the main site
  });
});
