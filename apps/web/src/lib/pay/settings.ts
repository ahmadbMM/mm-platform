import type { SiteContent } from "@/lib/site";

// The payment and store settings staff control (site_content pay.* and store.*, rentals migration
// 20261110150000), read the way the database reads them (_pay_int / _pay_on): out of range or missing reads
// as the default. The database decides with its own copy; the pages only use these to say the same thing.

export type Delivery = { on: boolean; fee: number; days: string | null };
export type PaySettings = {
  enabled: boolean;
  /** Paid rides on the website: paid now (the place held meanwhile), the rider's choice, or at the desk only. */
  bookings: "required" | "optional" | "off";
  holdMinutes: number;
  refundDays: number;
  topup: boolean;
  topupMin: number;
  topupMax: number;
  storeOpen: boolean;
  orderMinutes: number;
  delivery: { pickup: Delivery; jeddah: Delivery; ksa: Delivery; freeOver: number | null };
};

/** The ride kinds never paid online, on the booking's review and on the ticket's Pay now alike: a race (the organiser's
 *  money, by transfer), a Petromin night (the company's bill or the desk), the Tee Painting Workshop, the Wednesday
 *  Community Ride, KAUST Triathlon Transport (a transfer staff confirm), the Friday ride, the T100 race and the AlUla
 *  Trail Race Trip (approved by staff, then a transfer; main's own list in payableOnline since 2026-12-28). One list:
 *  the ticket had its own, shorter one and offered Pay now on a transport seat awaiting its transfer (full review 2026-12-24). */
export const NOT_PAID_ONLINE: readonly string[] = ["vlap", "arena", "petromin", "paint", "wed", "ktbus", "fri", "t100r", "alula"];

const int = (v: unknown, d: number, lo: number, hi: number) => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : d);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const deliv = (v: unknown, fee: number): Delivery => {
  const o = obj(v);
  const f = typeof o.fee === "number" && o.fee >= 0 && o.fee <= 1000 ? o.fee : fee;
  return { on: o.on === true, fee: f, days: typeof o.days === "string" && o.days.trim() ? o.days.trim().slice(0, 20) : null };
};

export function paySettings(c: SiteContent | null | undefined): PaySettings {
  const g = (k: string) => c?.[k];
  const b = g("pay.bookings");
  const d = obj(g("store.delivery"));
  const free = typeof d.freeOver === "number" && d.freeOver > 0 ? d.freeOver : null;
  return {
    enabled: g("pay.enabled") === true,
    bookings: b === "optional" || b === "off" ? b : "required",
    holdMinutes: int(g("pay.holdMinutes"), 15, 5, 60),
    refundDays: int(g("pay.refundDays"), 1, 0, 30),
    topup: g("pay.topup") === true,
    topupMin: int(g("pay.topupMin"), 20, 1, 5000),
    topupMax: int(g("pay.topupMax"), 1000, 1, 10000),
    storeOpen: g("store.open") === true,
    orderMinutes: int(g("store.orderMinutes"), 30, 10, 120),
    // Pickup is offered unless staff switched it off (X01: an explicit false; a store.delivery without it, as seeded
    // before 2026-11-15, keeps it on), always free; its days are when it is ready (F28).
    delivery: { pickup: { ...deliv(d.pickup, 0), on: obj(d.pickup).on !== false, fee: 0 }, jeddah: deliv(d.jeddah, 0), ksa: deliv(d.ksa, 0), freeOver: free },
  };
}

/** The delivery fee the database will charge (_store_delivery_fee): null when that way is off. Pickup is free while it
 *  is on (X01); a gift card alone ("digital") is never delivered and costs nothing. `subtotal` is what the goods cost
 *  after any discount. */
export function deliveryFee(s: PaySettings, fulfil: "pickup" | "jeddah" | "ksa" | "digital", subtotal: number): number | null {
  if (fulfil === "digital") return 0;
  if (fulfil === "pickup") return s.delivery.pickup.on ? 0 : null;
  const d = s.delivery[fulfil];
  if (!d.on) return null;
  if (s.delivery.freeOver != null && subtotal >= s.delivery.freeOver) return 0;
  return d.fee;
}

/** Whether a booking on this ride is cancelled in time for a refund (pay_booking_cancel): at least
 *  refundDays before the ride day, by the date in Riyadh. */
export function refundable(rideDate: string, todayRiyadh: string, refundDays: number): boolean {
  const d = Date.parse(`${rideDate}T00:00:00Z`), t = Date.parse(`${todayRiyadh}T00:00:00Z`);
  if (!Number.isFinite(d) || !Number.isFinite(t)) return false;
  return t + refundDays * 86400000 <= d;
}
