import { afterEach, describe, expect, it, vi } from "vitest";
import { resetMemo } from "../memo";
import { feelsLike, riyadhMs, weatherAt, WX_AGENT, wxPoint, wxWanted, xpForecast, xpWeather } from "../xp/weather";

// The weather at a session's start (lib/xp/weather.ts, the owner's pick XF16): MET Norway's free forecast, asked on the
// server with the site's own name, kept an hour, and silent whenever anything is missing or goes wrong.

const NOW = Date.parse("2026-12-01T09:00:00Z"); // noon in Riyadh
const PIN = "21.624565,39.106812";
const date = { date: "2026-12-03", start: "20:00", place: { name: "Jeddah Corniche Circuit", map: null, pin: PIN } };
const row = (time: string, t: number, symbol?: string) => ({ time, data: { instant: { details: { air_temperature: t } }, ...(symbol ? { next_1_hours: { summary: { symbol_code: symbol } } } : {}) } });
const forecast = { properties: { timeseries: [row("2026-12-03T15:00:00Z", 29.2, "fair_day"), row("2026-12-03T17:00:00Z", 26.6, "clearsky_night"), row("2026-12-03T18:00:00Z", 26.2)] } };
const ok = (body: unknown) => vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } }));

afterEach(() => resetMemo("xp-wx:"));

describe("the place and the moment", () => {
  it("asks for a pin rounded to two decimals, and for nothing that is not a pin", () => {
    expect(wxPoint(PIN)).toEqual({ lat: "21.62", lon: "39.11" });
    expect(wxPoint(" 21.5 , 39.2 ")).toEqual({ lat: "21.50", lon: "39.20" });
    for (const bad of ["", null, undefined, "Jeddah", "91,39", "21,181", "21.5"]) expect(wxPoint(bad)).toBeNull();
  });
  it("reads a Riyadh day and time as a moment three hours ahead of UTC", () => {
    expect(riyadhMs("2026-12-03", "20:00")).toBe(Date.parse("2026-12-03T17:00:00Z"));
    expect(riyadhMs("2026-12-03", null)).toBeNaN();
    expect(riyadhMs("soon", "20:00")).toBeNaN();
  });
});

describe("the forecast's hour nearest the start", () => {
  it("is the temperature rounded and the sky's code, within three hours", () => {
    expect(weatherAt(forecast, Date.parse("2026-12-03T17:00:00Z"))).toEqual({ tempC: 27, symbol: "clearsky_night" });
    expect(weatherAt(forecast, Date.parse("2026-12-03T15:20:00Z"))).toEqual({ tempC: 29, symbol: "fair_day" });
    expect(weatherAt(forecast, Date.parse("2026-12-03T18:10:00Z"))).toEqual({ tempC: 26, symbol: "" });
  });
  it("is nothing beyond the forecast's reach, or for an answer that is not a forecast", () => {
    expect(weatherAt(forecast, Date.parse("2026-12-04T00:00:00Z"))).toBeNull();
    for (const bad of [null, {}, { properties: {} }, { properties: { timeseries: "x" } }, { properties: { timeseries: [{ time: "x" }, { time: "2026-12-03T17:00:00Z", data: {} }] } }]) {
      expect(weatherAt(bad, Date.parse("2026-12-03T17:00:00Z"))).toBeNull();
    }
    expect(weatherAt(forecast, NaN)).toBeNull();
  });
});

describe("what it feels like", () => {
  const night = (t: number, rh?: unknown, wind?: unknown) => ({ properties: { timeseries: [{ time: "2026-07-05T18:00:00Z", data: { instant: { details: { air_temperature: t, relative_humidity: rh, wind_speed: wind } } } }] } });
  const at = Date.parse("2026-07-05T18:00:00Z");
  it("comes from the degrees, the humidity and the wind", () => {
    expect(feelsLike(31, 80, 1)).toBeCloseTo(34.1 + 4, 0);
    expect(feelsLike(31, 80, 8)!).toBeLessThan(feelsLike(31, 80, 1)!);
    expect(feelsLike(31, 80, 1)!).toBeGreaterThan(feelsLike(31, 40, 1)!);
  });
  it("is said only from three degrees above the air, as both are read", () => {
    expect(weatherAt(night(31, 80, 1), at)).toEqual({ tempC: 31, symbol: "", feelsC: 38 });
    expect(weatherAt(night(26, 60, 4), at)).not.toHaveProperty("feelsC");
    expect(weatherAt(night(40, 10, 5), at)).not.toHaveProperty("feelsC"); // dry air feels no warmer
  });
  it("is left out when the forecast lacks the humidity or the wind, or gives nonsense", () => {
    for (const [rh, w] of [[undefined, 1], [80, undefined], ["80", 1], [180, 1], [80, -1]]) expect(weatherAt(night(31, rh, w), at)).toEqual({ tempC: 31, symbol: "" });
  });
});

describe("when the weather is asked for at all", () => {
  it("only for a date still ahead, within staff's days, at its kind's pin", () => {
    expect(wxWanted(date, 5, NOW)).toBe(true);
    expect(wxWanted(date, 0, NOW)).toBe(false); // staff turned it off
    expect(wxWanted(date, 2, NOW)).toBe(false); // two days and eight hours ahead
    expect(wxWanted({ ...date, date: "2026-12-20" }, 5, NOW)).toBe(false);
    expect(wxWanted({ ...date, date: "2026-11-30" }, 5, NOW)).toBe(false); // gone by
    expect(wxWanted({ ...date, place: { name: "Somewhere", map: null, pin: null } }, 5, NOW)).toBe(false);
    expect(wxWanted({ ...date, place: undefined }, 5, NOW)).toBe(false);
    expect(wxWanted({ ...date, start: null }, 5, NOW)).toBe(false);
  });
});

describe("the read", () => {
  it("asks MET Norway once, naming the site and sending the place alone, and keeps the answer an hour", async () => {
    const f = ok(forecast);
    expect(await xpWeather(date, 5, NOW, f as unknown as typeof fetch)).toEqual({ tempC: 27, symbol: "clearsky_night" });
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe("https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=21.62&lon=39.11");
    const headers = (init as RequestInit).headers as Record<string, string>;
    expect(headers["User-Agent"]).toBe(WX_AGENT);
    expect(WX_AGENT).toContain("micromobility.sa");
    expect(Object.keys(headers).sort()).toEqual(["Accept", "User-Agent"]); // nothing of the visitor: no cookie, no address
    expect((init as RequestInit).signal).toBeInstanceOf(AbortSignal);
    // the same place within the hour: the kept copy, no second request
    expect(await xpWeather({ ...date, start: "18:00" }, 5, NOW + 30 * 60_000, f as unknown as typeof fetch)).toEqual({ tempC: 29, symbol: "fair_day" });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("asks nothing for a date beyond the days, with no pin, or with weather off", async () => {
    const f = ok(forecast);
    expect(await xpWeather({ ...date, date: "2026-12-20" }, 5, NOW, f as unknown as typeof fetch)).toBeNull();
    expect(await xpWeather({ ...date, place: { name: "x", map: null, pin: null } }, 5, NOW, f as unknown as typeof fetch)).toBeNull();
    expect(await xpWeather(date, 0, NOW, f as unknown as typeof fetch)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
  it("is silent when the service fails, answers something else, or throws", async () => {
    const down = vi.fn(async () => new Response("no", { status: 503 }));
    expect(await xpWeather(date, 5, NOW, down as unknown as typeof fetch)).toBeNull();
    resetMemo("xp-wx:");
    expect(await xpWeather(date, 5, NOW, ok({ hello: 1 }) as unknown as typeof fetch)).toBeNull();
    resetMemo("xp-wx:");
    const broken = vi.fn(async () => { throw new Error("offline"); });
    expect(await xpWeather(date, 5, NOW, broken as unknown as typeof fetch)).toBeNull();
    resetMemo("xp-wx:");
    expect(await xpForecast("nowhere", ok(forecast) as unknown as typeof fetch)).toBeNull();
  });
  it("after a failure does not ask again within the hour", async () => {
    const down = vi.fn(async () => new Response("no", { status: 503 }));
    expect(await xpWeather(date, 5, NOW, down as unknown as typeof fetch)).toBeNull();
    expect(await xpWeather(date, 5, NOW + 10 * 60_000, down as unknown as typeof fetch)).toBeNull();
    expect(down).toHaveBeenCalledTimes(1);
  });
});
