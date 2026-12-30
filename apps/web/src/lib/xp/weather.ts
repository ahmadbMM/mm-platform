import { memo } from "@/lib/memo";
import type { XpSession, XpWeather } from "./session";

// The weather at a session's start (the owner's pick XF16, 2026-12-01): "27°C at 6:30 AM" on a date's own page, for a
// date within the days staff set (Experiences: session facts > All sessions, 5 unless they change it; 0 is off) whose
// kind has a pin on the map. The forecast is MET Norway's (api.met.no, locationforecast 2.0 compact): free, with no key
// and no account, open to commercial use with credit (CC BY 4.0: the chip names it). As its terms ask, every request
// says who is asking (a User-Agent with the site's own address), carries no more than the place rounded to two decimals
// (about a kilometre, never anything of the visitor), and is made on the server at most once an hour for a place,
// whoever is looking: the copy is kept for the hour (lib/memo.ts), a failed read for the hour too. Open-Meteo's free
// plan is for non-commercial use only, so it is not used. Anything that goes wrong - no answer in time, an answer that
// is not a forecast, a start beyond what it reaches - reads as no weather, and the chip is left out without a word.

/** Who is asking, as MET Norway's terms of service require of every client. */
export const WX_AGENT = "micromobility.sa/1.0 (+https://micromobility.sa)";
/** How long a place's forecast is kept before it is asked for again. */
export const WX_TTL_MS = 3_600_000;
/** How far a forecast's hour may be from the start and still be said. */
const NEAR_MS = 3 * 3_600_000;

/** A pin ("lat,lng") as the forecast is asked for it: two decimals each; null for anything that is not a pin. */
export function wxPoint(pin: string | null | undefined): { lat: string; lon: string } | null {
  const m = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec((pin ?? "").replace(/\s+/g, ""));
  if (!m) return null;
  const lat = Number(m[1]), lon = Number(m[2]);
  if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return null;
  return { lat: lat.toFixed(2), lon: lon.toFixed(2) };
}

/** A Riyadh day and time as a moment (Riyadh keeps no daylight saving: UTC+3 all year); NaN for anything else. */
export const riyadhMs = (date: string, hhmm: string | null | undefined): number =>
  (/^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(hhmm ?? "") ? Date.parse(`${date}T${hhmm}:00+03:00`) : NaN);

/** What the air feels like: Steadman's apparent temperature (the Australian Bureau of Meteorology's), from the degrees, the
 *  relative humidity (%) and the wind (m/s), as MET Norway gives them; null when one is missing. */
export function feelsLike(t: unknown, rh: unknown, wind: unknown): number | null {
  if (![t, rh, wind].every((v) => typeof v === "number" && Number.isFinite(v))) return null;
  const [c, h, w] = [t as number, rh as number, wind as number];
  if (h < 0 || h > 100 || w < 0) return null;
  return c + 0.33 * (h / 100) * 6.105 * Math.exp((17.27 * c) / (237.7 + c)) - 0.7 * w - 4;
}
/** How many degrees above the air it must feel before that is said (the owner's pick 20-A, 2026-12-30). */
const FEELS_MIN = 3;

/** The air temperature, what it feels like when that is well above it, and the sky the forecast gives nearest a moment, within
 *  three hours of it; null when the forecast does not reach it or is not one. */
export function weatherAt(forecast: unknown, at: number): XpWeather | null {
  const ts = (forecast as { properties?: { timeseries?: unknown } } | null)?.properties?.timeseries;
  if (!Array.isArray(ts) || !Number.isFinite(at)) return null;
  let best: { d: number; t: number; f: number | null; symbol: string } | null = null;
  for (const e of ts) {
    const row = e as { time?: unknown; data?: { instant?: { details?: { air_temperature?: unknown; relative_humidity?: unknown; wind_speed?: unknown } }; next_1_hours?: { summary?: { symbol_code?: unknown } }; next_6_hours?: { summary?: { symbol_code?: unknown } } } } | null;
    const time = Date.parse(String(row?.time ?? ""));
    const at0 = row?.data?.instant?.details, t = at0?.air_temperature;
    if (!Number.isFinite(time) || typeof t !== "number" || !Number.isFinite(t)) continue;
    const d = Math.abs(time - at);
    if (d > NEAR_MS || (best && d >= best.d)) continue;
    const code = row?.data?.next_1_hours?.summary?.symbol_code ?? row?.data?.next_6_hours?.summary?.symbol_code;
    best = { d, t, f: feelsLike(t, at0?.relative_humidity, at0?.wind_speed), symbol: typeof code === "string" && /^[a-z_]{1,40}$/.test(code) ? code : "" };
  }
  if (!best) return null;
  const tempC = Math.round(best.t), feelsC = best.f === null ? tempC : Math.round(best.f); // the two degrees as they are read
  return { tempC, symbol: best.symbol, ...(feelsC - tempC >= FEELS_MIN ? { feelsC } : {}) };
}

/** MET Norway's forecast for a pin, kept an hour for everyone; null when there is no such pin or it cannot be read. */
export async function xpForecast(pin: string | null | undefined, fetchImpl: typeof fetch = fetch, now?: number): Promise<unknown> {
  const at = wxPoint(pin);
  if (!at) return null;
  return memo<unknown>(`xp-wx:${at.lat},${at.lon}`, {
    ttl: WX_TTL_MS,
    ...(now === undefined ? {} : { now }),
    read: async (prev) => {
      try {
        const r = await fetchImpl(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${at.lat}&lon=${at.lon}`, {
          headers: { "User-Agent": WX_AGENT, Accept: "application/json" }, signal: AbortSignal.timeout(2500),
        });
        if (!r.ok) return prev;
        const body: unknown = await r.json();
        return Array.isArray((body as { properties?: { timeseries?: unknown } } | null)?.properties?.timeseries) ? body : prev;
      } catch {
        return prev;
      }
    },
  });
}

/** Whether a date's weather is asked for at all: staff have it on, the date has a start still ahead and within their
 *  days, and it is at its kind's pin (a date that names a place of its own has none, lib/xp/session.ts). */
export function wxWanted(s: Pick<XpSession, "date" | "start" | "place">, days: number, nowMs: number): boolean {
  if (!(days > 0) || !wxPoint(s.place?.pin)) return false;
  const at = riyadhMs(s.date, s.start);
  return Number.isFinite(at) && at > nowMs && at - nowMs <= days * 86_400_000;
}

/** The weather at a date's start (XpSession.weather), or null: see the head of this file. Never throws. */
export async function xpWeather(s: Pick<XpSession, "date" | "start" | "place">, days: number, nowMs: number, fetchImpl: typeof fetch = fetch): Promise<XpWeather | null> {
  if (!wxWanted(s, days, nowMs)) return null;
  try {
    return weatherAt(await xpForecast(s.place?.pin, fetchImpl, nowMs), riyadhMs(s.date, s.start));
  } catch {
    return null;
  }
}
