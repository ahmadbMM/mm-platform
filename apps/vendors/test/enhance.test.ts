import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../src/worker/index";
import type { Env } from "../src/worker/app";
import { breakfastIcs, breakfastsOf } from "../src/worker/ics";
import { COOKIE } from "../src/worker/session";
import { crValue, dayStatus, licenceDateOk, licenceDays, limitsOf, overSeats, pausedKey, ridersKey, venueOpen, verdictText, type CalDay, type Me, type Mine } from "../src/client/model";
import { plural } from "../src/client/plurals";
import { STRINGS } from "../src/client/strings";

const mine = (id: number, status: Mine["status"], series_id: number | null = null): Mine =>
  ({ id, status, kind: series_id ? "recurring" : "single", series_id, note: "", staff_note: "" });
/** The file as a calendar reads it: folded lines joined again (RFC 5545). */
const unfold = (ics: string) => ics.replace(/\r\n /g, "");
const day = (d: string, m: Mine | null, ride_time = "06:00 - 06:30"): CalDay =>
  ({ day: d, state: "open", reason: "", mine: m, taken: false, riders: 12, ride_time });

describe("the breakfast calendar file", () => {
  const days = [day("2027-01-02", mine(1, "confirmed", 9)), day("2027-01-09", mine(2, "confirmed", 9)), day("2027-01-16", mine(3, "pending", 9)), day("2027-01-23", mine(4, "confirmed"))];

  it("holds the booking alone, or its whole confirmed series", () => {
    expect(breakfastsOf(days, 1, false).map((e) => e.id)).toEqual([1]);
    expect(breakfastsOf(days, 1, true).map((e) => e.id)).toEqual([1, 2]);
    expect(breakfastsOf(days, 4, true).map((e) => e.id)).toEqual([4]);
    expect(breakfastsOf(days, 3, false)).toEqual([]);
    expect(breakfastsOf(days, 99, true)).toEqual([]);
  });

  it("puts the arrival window in Riyadh time, the number, and reminders two days and one day before", () => {
    const text = breakfastIcs(breakfastsOf(days, 1, false), { lang: "en", venue: "Cafe", map: "", phone: "+966 56 666 8818", url: "https://v.test/#bookings" }, new Date("2026-12-25T00:00:00Z"));
    expect(text).toContain("DTSTART:20270102T050000Z"); // 06:30 start + 90 min = 08:00 Riyadh
    expect(text).toContain("DTEND:20270102T060000Z");
    expect(text).toContain("TRIGGER:-P2D");
    expect(text).toContain("TRIGGER:-P1D");
    expect(unfold(text)).toContain("DESCRIPTION:Riders gather at 6:00 am\\; the ride starts at 6:30 am.\\nExpected at your venue: about 8:00 am to 9:00 am.\\nMicroMobility on the day: +966 56 666 8818\\nhttps://v.test/#bookings");
    expect(text.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });

  it("is a whole day when the ride has no times yet, with its reminders at 9 am and not at midnight", () => {
    const text = breakfastIcs([{ id: 5, day: "2027-01-02", ride_time: null }], { lang: "ar", venue: "مقهى", map: "", phone: "1", url: "u" });
    expect(text).toContain("DTSTART;VALUE=DATE:20270102");
    expect(text).toContain("DTEND;VALUE=DATE:20270103");
    expect(text).toContain("TRIGGER:-P1DT15H");
    expect(text).toContain("TRIGGER:-PT15H");
    expect(text).not.toContain("TRIGGER:-P2D");
    expect(unfold(text)).toContain("SUMMARY:فطور درّاجي مايكروموبيليتي - مقهى"); // in the portal's language
    expect(unfold(text)).not.toMatch(/[٠-٩]/);
  });
});

describe("GET /cal/<id>.ics", () => {
  afterEach(() => vi.unstubAllGlobals());
  const env: Env = { SUPABASE_URL: "https://db.example.test", SUPABASE_ANON_KEY: "anon" };
  const get = (path: string, cookie = true) => new Request(`https://vendors.example.test${path}`, { headers: cookie ? { cookie: `${COOKIE}=7~${"a".repeat(48)}` } : {} });
  const bookings = [302, "https://vendors.example.test/#bookings"];
  const goes = (res: Response) => [res.status, res.headers.get("location")];

  it("serves a confirmed booking's file with the session, never cached", async () => {
    const seen: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      seen.push(String(url));
      const data = String(url).endsWith("vendor_me") ? { today: "2026-12-25", venue: { name: "Cafe" }, tier: { horizon_days: 500 } } : [day("2027-01-02", mine(1, "confirmed"))];
      return new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });
    }));
    const res = await worker.fetch(get("/cal/1.ics"), env);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/calendar");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toContain("UID:breakfast-1@");
    expect(seen.map((u) => u.split("/").pop())).toEqual(["vendor_me", "vendor_calendar", "vendor_calendar"]); // past 400 days, a second call
    // A date that is no longer confirmed: My bookings, which draws it as it now stands.
    expect(goes(await worker.fetch(get("/cal/2.ics?lang=ar"), env))).toEqual(bookings);
  });

  it("goes to the portal when the session has ended or a password is still to be chosen", async () => {
    for (const message of ["BAD_TOKEN", "MUST_CHANGE"]) {
      vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ code: "42501", message }), { status: 403, headers: { "Content-Type": "application/json" } })));
      expect(goes(await worker.fetch(get("/cal/1.ics"), env)), message).toEqual(bookings);
    }
  });

  it("answers a page in the portal's language with the way back when the database cannot be reached or answers an error", async () => {
    const down = [async () => { throw new TypeError("offline"); }, async () => new Response("slow down", { status: 429 })];
    for (const answer of down) {
      vi.stubGlobal("fetch", vi.fn(answer));
      for (const [lang, dir] of [["en", "ltr"], ["ar", "rtl"], ["ms", "ltr"]] as const) {
        const res = await worker.fetch(get(`/cal/1.ics?series=1&lang=${lang}`), env);
        expect([res.status, res.headers.get("content-type"), res.headers.get("cache-control")]).toEqual([502, "text/html; charset=utf-8", "no-store"]);
        const page = await res.text();
        expect(page).toContain(`<html lang="${lang}" dir="${dir}">`);
        expect(page).toContain(STRINGS[lang].errServer);
        expect(page).toContain(`<a class="btn btn-primary" href="/#bookings"><span>${STRINGS[lang].navBookings}</span></a>`);
      }
      // A language the portal does not have reads as English, and nothing of the address is written into the page.
      const odd = await (await worker.fetch(get("/cal/1.ics?lang=%22%3E%3Cb%3Ezz"), env)).text();
      expect(odd).toContain('<html lang="en" dir="ltr">');
      expect(odd).not.toContain("zz");
    }
  });

  it("goes to the sign-in without a session", async () => {
    vi.stubGlobal("fetch", vi.fn());
    expect(goes(await worker.fetch(get("/cal/1.ics", false), env))).toEqual(bookings);
  });
});

describe("riders against seats, and the licence", () => {
  it("says so far until the codes close and final after, only on a date still ahead", () => {
    const today = "2026-12-25";
    expect(ridersKey({ day: "2027-01-02" }, today)).toBe("ridersSoFar");
    expect(ridersKey({ day: "2027-01-02", riders_final: false }, today)).toBe("ridersSoFar");
    expect(ridersKey({ day: "2027-01-02", riders_final: true }, today)).toBe("ridersFinal");
    // The day itself, where the closing is not known, and any past date: the plain count.
    expect(ridersKey({ day: today }, today)).toBe("ridersBooked");
    expect(ridersKey({ day: today, riders_final: true }, today)).toBe("ridersFinal");
    expect(ridersKey({ day: "2026-12-19", riders_final: true }, today)).toBe("ridersBooked");
    expect(plural("en", "ridersSoFar", 3)).toBe("3 riders booked so far");
    expect(plural("ar", "ridersFinal", 2)).toBe("العدد النهائي: درّاجان");
  });

  it("marks more riders than seats only when both are known", () => {
    expect(overSeats(41, 40)).toBe(true);
    expect(overSeats(40, 40)).toBe(false);
    expect(overSeats(41, null)).toBe(false);
    expect(overSeats(null, 40)).toBe(false);
  });

  it("counts days to the licence's expiry and reads a 10-digit CR number", () => {
    expect(licenceDays("2027-01-24", "2026-12-25")).toBe(30);
    expect(licenceDays("2026-12-24", "2026-12-25")).toBe(-1);
    expect(licenceDays(null, "2026-12-25")).toBeNull();
    expect(crValue("1010 123456")).toBe("1010123456");
    expect(crValue("١٠١٠١٢٣٤٥٦")).toBe("1010123456");
    expect(crValue("")).toBe("");
    expect(crValue("12345")).toBeNull();
  });

  it("saves a licence date only with a year a licence can have: 27 typed for the year reads as 0027", () => {
    const today = "2026-12-25";
    for (const ok of ["", "2020-01-01", "2026-12-24", "2027-12-31", "2036-12-31"]) expect(licenceDateOk(ok, today), ok).toBe(true);
    for (const bad of ["0027-12-31", "2019-12-31", "2037-01-01", "20277-12-31", "2027-02-30", "31/12/27"]) expect(licenceDateOk(bad, today), bad).toBe(false);
  });

  it("an expired licence closes every free date, and says why; a venue without one kept is not touched", () => {
    const tier = { min_lead_days: 0, horizon_days: 90, max_per_month: null, active: true } as Me["tier"];
    const me = (venue: Partial<Me["venue"]>) => ({ venue: { status: "active", ...venue } as Me["venue"], tier, today: "2026-12-25" });
    const free = day("2027-01-02", null);
    for (const v of [{}, { licence_expires: null }, { licence_expires: "2026-12-25" }]) {
      expect(venueOpen(me(v))).toBe(true); // its last day still counts
      expect(dayStatus(free.day, free, "2026-12-25", tier, limitsOf(me(v), []))).toBe("available");
    }
    const over = me({ licence_expires: "2026-12-24" });
    expect(venueOpen(over)).toBe(false);
    expect(dayStatus(free.day, free, "2026-12-25", tier, limitsOf(over, []))).toBe("paused");
    expect(pausedKey(over)).toBe("licenceExpired");
    // Paused by MicroMobility too: renewing the licence would not open it, so that is what is said.
    expect(pausedKey(me({ status: "paused", licence_expires: "2026-12-24" }))).toBe("venuePaused");
    expect(verdictText("en", { day: free.day, verdict: "not_allowed", reason: "licence" }, tier)).toBe("Food licence expired");
    expect(verdictText("en", { day: free.day, verdict: "not_allowed", reason: "" }, tier)).toBe("Not in your plan");
  });
});
