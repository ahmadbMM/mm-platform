import { ENTRY_ID } from "./rating";

// KAUST Triathlon Transport (the user, 2026-12-02: "add a new service to be reserved that allows community members to
// book a seat on the bus heading to kaust triathlon, the meeting point is the same as saturday social ride the gathering
// time will be announced later add 2 types of services, one is the bus heading to kaust for 100 sar the second is the van
// taking their bike to kaust for 50 sar, and if both together it costs 135 sar"; rentals migration 20261202160000):
// ride_kind 'ktbus', event_kind 'community', session id '<date>-kb'. The first is on Friday 4 December 2026, the KAUST
// Triathlon's day. A date inside MicroMobility Experiences (the community card), never a card of its own, featured as
// made; for community members alone, and shown to them alone (lib/farm.ts MEMBERS_EYES, as the Tee Painting Workshop), one
// place per account, first come first served, no place limit said and nobody approves it. Each booking takes exactly one
// option (queue_entries.kt_trans): a seat on the bus to KAUST and back (100 SAR), the rider's own bike on the van to KAUST
// and back (50 SAR; the rider travels on their own), or both (120 SAR, the user 2026-12-02: "make both for 120 sar"). The database sets the price from the option
// (customer_set_kt_trans); a row without one is not finished, and its ticket asks again. It meets at the Saturday ride's
// start point (lib/wed.ts WED_MEET_URL when the row names no map) and goes to KAUST Urban Beach; the gathering time is
// announced later (bike_slots._tba, "To be announced" until staff set the time). Paid by bank transfer to MicroMobility's Alinma account
// with the transfer's picture, which staff confirm (the Arena Heros / Victory Lap receipt: customer_vl_ticket,
// vl_receipts); until then no QR code and no number (ktbHold, as Arena's ahHold). No bike rental, promo code, Wallet
// credit, locker or party. It wears the KAUST Triathlon's "Red Sea Dawn" look. Plain logic, so it can be tested.

/** The three options, in the booking app's order. */
export const KTB_OPTS = ["bus", "van", "both"] as const;
export type KtbOpt = (typeof KTB_OPTS)[number];
/** Each option's price in SAR (the database's own, customer_set_kt_trans: never the browser's word). */
export const KTB_PRICE: Record<KtbOpt, number> = { bus: 100, van: 50, both: 120 };
/** The options with a seat on the bus (the bus alone and both): the bus has its seats (the user, 2026-12-02: "15 seats
 *  only"; bike_slots._bus, 15 when unset), the database's to count (kt_bus_full, BUS_FULL). The van has no cap. A rider is
 *  told Full, never how many seats are left. */
export const KTB_ON_BUS: readonly KtbOpt[] = ["bus", "both"];
export const ktbOnBus = (o: KtbOpt | null | undefined): boolean => !!o && KTB_ON_BUS.includes(o);
/** The bus's seats when staff set none (bike_slots._bus). */
export const KTB_BUS_CAP = 15;

/** An option as stored (queue_entries.kt_trans), read safely: one of the three, else null. */
export const ktbOptOf = (v: unknown): KtbOpt | null => (typeof v === "string" && (KTB_OPTS as readonly string[]).includes(v) ? (v as KtbOpt) : null);

/** Where the bus and the van go, and come back from (the KAUST Triathlon's venue, lib/ktri.ts KTRI_VENUE). */
export const KTB_DEST = "KAUST Urban Beach";

/** The gathering time is still to be announced (bike_slots._tba, the booking app's own mark beside _time, which holds a
 *  placeholder until staff untick it in the session editor and set the time): stored as JSON text or an object, true or 1.
 *  Every page then says "To be announced" and no time. */
export function ktbTba(slots: unknown): boolean {
  let o: unknown = slots;
  if (typeof o === "string") { try { o = JSON.parse(o); } catch { return false; } }
  const t = o && typeof o === "object" ? (o as Record<string, unknown>)._tba : null;
  return t === true || t === 1 || t === "1" || t === "true";
}
/** A session's times, held back while the gathering time is to be announced (ktbTba): null then, its own otherwise. */
export const ktbTimes = <T>(kind: string, slots: unknown, times: T): T | null => (kind === "ktbus" && ktbTba(slots) ? null : times);

/** A KAUST Triathlon Transport date, by the session's kind. */
export const isKtbus = (s: { kind?: string | null } | null | undefined): boolean => s?.kind === "ktbus";

/** MicroMobility's own account (the MMC x KAUST merch drop's; the booking app's KTB_BANK): the transfer is
 *  MicroMobility's money, not an organiser's. */
export const KTB_BANK = {
  name: "Altnql Aldqyq Almhdwdt Company",
  nameAr: "شركة التنقل الدقيق المحدودة",
  bank: "Alinma Bank",
  bankAr: "مصرف الإنماء",
  iban: "SA8205000068206200175000",
  acct: "68206200175000",
} as const;

/** A place not paid yet, or with no option yet: no QR code and no number (the booking app's _ktbHold, as Arena's _arHold).
 *  A picture sent is not yet paid: staff confirm it. */
export const ktbHold = (rows: { paid: boolean; price: number; ktTrans?: KtbOpt | null }[]): boolean => rows.some((r) => !r.paid && (r.price > 0 || !r.ktTrans));

/** The reference a rider writes in the transfer's note, as the booking app makes it (_ktbRef) so staff find the same one in
 *  the bank app: KB- and the last six letters and digits of the booking's id, in capitals. */
export const ktbRef = (entryId: string): string => `KB-${entryId.replace(/[^A-Za-z0-9]/g, "").slice(-6).toUpperCase()}`;

/** The option a ticket posts, read safely: {entryId, opt}; else null. */
export function ktbOptBody(body: unknown): { entryId: string; opt: KtbOpt } | null {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (!b || typeof b.entryId !== "string" || !ENTRY_ID.test(b.entryId)) return null;
  const opt = ktbOptOf(b.opt);
  return opt ? { entryId: b.entryId, opt } : null;
}

/** The KAUST Triathlon booking's offer of the transport ("Need a ride to KAUST?"): shown after a KAUST Triathlon booking
 *  and on its ticket while the account holds no live transport booking and a transport date is open to book. */
export const ktbOffer = (ktbusLive: boolean, ktbusOpen: boolean): boolean => !ktbusLive && ktbusOpen;
