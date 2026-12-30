/** How riders arrive at a breakfast, as its venue gave it and staff approved it (vendor_arrival.live, rentals migration
 *  20261231171900). */
export const ARRIVAL_TICKS = ["toilets", "prayer", "shade"] as const;
export type ArrivalTick = (typeof ARRIVAL_TICKS)[number];
export type Arrival = { photo: string | null; bikesEn: string; bikesAr: string; ticks: ArrivalTick[] };

/** The database's answer, or null when it holds nothing to show. The photo is shown only as the small JPEG the portal makes. */
export function arrivalOf(raw: unknown): Arrival | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 200) : "");
  const photo = typeof r.photo === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(r.photo) ? r.photo : null;
  const asked = Array.isArray(r.ticks) ? r.ticks : [];
  const a = { photo, bikesEn: text(r.bikes_en), bikesAr: text(r.bikes_ar), ticks: ARRIVAL_TICKS.filter((k) => asked.includes(k)) };
  return a.photo || a.bikesEn || a.bikesAr || a.ticks.length ? a : null;
}
/** Where the bikes go: Arabic on the Arabic page, English on every other, each standing in for the other when it is missing. */
export const arrivalBikes = (a: Arrival, locale: string): string => (locale === "ar" ? a.bikesAr || a.bikesEn : a.bikesEn || a.bikesAr);
