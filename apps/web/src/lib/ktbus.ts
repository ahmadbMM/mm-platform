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
/** Where a rider books their KAUST gate access when they have none (the user, 2026-12-02: the booking's last step asks
 *  whether they have it, from the race's registration or a KAUST hotel booking; if not, "give them this link"). One
 *  constant, opened in a new tab. */
export const KTB_GATE_URL = "https://vms.kaust.edu.sa/Public/EventVisitors/VisitorsInformation?UniqueKey=hbEjIKUn1AcTFvUXKuUMevPkFJE767s1A";
// ── Two sessions (the user, 2026-12-02 evening: "the bus can hold 15 and van can hold 15, add them as sessions in the staff
// panel"): the bus and the bike van are each a ktbus session, told apart by bike_slots._veh ('bus' | 'van'; '<date>-kb' the
// bus, '<date>-kv' the van), each with its own places (capacity 15). Riders still see ONE entry (the bus's, or the van's
// alone when there is no bus date: ktbOneEntry), pick bus / van / both there, and book in one call
// (customer_book_kt_trans): bus one row on the bus, van one row on the van, both a bus row priced 120 and a van row at 0
// linked by queue_entries.kt_pair, shown as ONE ticket (ktbPairHidden leaves the van row out). Full per vehicle
// (kt_trans_full: {bus, van}, never a count). No change of option after booking: cancel and book again.
export type KtbVeh = "bus" | "van";
/** A transport session's vehicle (bike_slots._veh, JSON text or an object): 'van' only when it says so, else the bus. */
export function ktbVehOf(slots: unknown): KtbVeh {
  let o: unknown = slots;
  if (typeof o === "string") { try { o = JSON.parse(o); } catch { return "bus"; } }
  return o && typeof o === "object" && (o as Record<string, unknown>)._veh === "van" ? "van" : "bus";
}
/** The one transport entry riders are listed: every van session is left out while a bus session is there to book them
 *  both on (the van is booked from the bus's entry). */
export function ktbOneEntry<T extends { kind: string; veh?: KtbVeh }>(sessions: readonly T[]): T[] {
  const bus = sessions.some((s) => s.kind === "ktbus" && s.veh !== "van");
  return bus ? sessions.filter((s) => !(s.kind === "ktbus" && s.veh === "van")) : [...sessions];
}
/** The van row of a 'both' booking (the 0-price row on the van session, kt_pair set): the bus row's ticket says it, so it is
 *  no ticket of its own. */
export const ktbPairHidden = (r: { ktTrans?: KtbOpt | null; ktPair?: string | null; sessionId: string; price: number }): boolean =>
  // never the bus row, which staff may put on the house (price 0): it carries the booking's ticket
  r.ktTrans === "both" && !!r.ktPair && (/^\d{4}-\d\d-\d\d-kv(?:-|$)/.test(r.sessionId) || (!/^\d{4}-\d\d-\d\d-kb(?:-|$)/.test(r.sessionId) && r.price === 0));
/** Which vehicles are full (kt_trans_full's {bus, van}), read safely: anything else reads as not full. */
export const ktbFullOf = (v: unknown): { bus: boolean; van: boolean } => {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  return { bus: o.bus === true, van: o.van === true };
};
/** Whether an option can still be picked: the bus and both need a bus seat, the van and both a place on the van. */
export const ktbOptShut = (o: KtbOpt, full: { bus: boolean; van: boolean }): boolean =>
  (full.bus && (o === "bus" || o === "both")) || (full.van && (o === "van" || o === "both"));

/** Whose bike goes on the van (the user, 2026-12-02 evening: "when choosing the van make sure to ask the customer if he owns
 *  a bike or was it rented from micromobility"): queue_entries.kt_bike 'own' | 'rented', asked when the option is the van or
 *  both (ktbBikeAsk), never on the bus alone. */
export type KtbBike = "own" | "rented";
export const ktbBikeOf = (v: unknown): KtbBike | null => (v === "own" || v === "rented" ? v : null);
export const ktbBikeAsk = (o: KtbOpt | null | undefined): boolean => o === "van" || o === "both";

/** The driver's and the bus's documents a bus rider is shown (the user, 2026-12-02 night; customer_kt_bus_docs): read safely,
 *  each a label and a JPEG, PNG or WebP picture as a data: URL of 3 MB at most; anything else is left out. The pictures live
 *  in the database alone (never in this repository: it is public). */
export type KtbDoc = { label: string; img: string };
export function ktbDocsOf(v: unknown): KtbDoc[] {
  let a: unknown = v;
  if (typeof a === "string") { try { a = JSON.parse(a); } catch { return []; } }
  if (!Array.isArray(a)) return [];
  return a.flatMap((x) => {
    const o = x && typeof x === "object" ? (x as Record<string, unknown>) : null;
    const img = typeof o?.img === "string" ? o.img : "";
    if (!img || img.length > 3_000_000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(img)) return [];
    return [{ label: typeof o?.label === "string" ? o.label.trim().slice(0, 80) : "", img }];
  }).slice(0, 8);
}
/** A ticket that shows them: a live place with a seat on the bus (the bus or both) on the bus session. */
export const ktbDocsShown = (r: { ktTrans?: KtbOpt | null }, s: { veh?: KtbVeh } | undefined): boolean =>
  (r.ktTrans === "bus" || r.ktTrans === "both") && (s?.veh ?? "bus") === "bus";

/** The gate answer as stored (queue_entries.kt_gate): true, false, or null before one is given. */
export const ktbGateOf = (v: unknown): boolean | null => (v === true || v === "true" ? true : v === false || v === "false" ? false : null);
/** The ticket's gate box (KtbusGate): while the answer is No or none, on a database that has the column (`undefined` reads
 *  as a database without it, which asks nothing). */
export const ktbGateAsk = (g: boolean | null | undefined): boolean => g !== undefined && g !== true;
/** The answer a ticket posts ("I have it now"), read safely: {entryId, yes}; else null. */
export function ktbGateBody(body: unknown): { entryId: string; yes: boolean } | null {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (!b || typeof b.entryId !== "string" || !ENTRY_ID.test(b.entryId) || typeof b.yes !== "boolean") return null;
  return { entryId: b.entryId, yes: b.yes };
}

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
 *  the bank app: KB and the last six letters and digits of the booking's id, in capitals. No hyphen: a bank's transfer note
 *  refuses one (the user, 2026-12-03). */
export const ktbRef = (entryId: string): string => `KB${entryId.replace(/[^A-Za-z0-9]/g, "").slice(-6).toUpperCase()}`;


/** When the bus leaves (epoch ms): its date at its time in Riyadh (17:00 on Thursday 3 December 2026, the user: "put that the
 *  bus moves at 5 p.m. thursday 3 december"), or the end of its day while the time is to be announced. */
export function ktbLeavesAt(date: string, time: string | null | undefined): number {
  const m = time ? /^(\d{1,2}):(\d{2})$/.exec(time) : null;
  const day = Date.parse(`${date}T00:00:00+03:00`);
  return m ? day + (Number(m[1]) * 60 + Number(m[2])) * 6e4 : day + 24 * 3600e3;
}
/** The transport date "Need a ride to KAUST?" offers (the user, 2026-12-02: "the bus and van is only for community members"):
 *  to a Community member alone, the soonest transport date found by its kind (never by the race's date) that is open to book,
 *  not held by the account already, and whose bus has not left yet; null for anyone else, or when there is none. */
export function ktbOfferDate<T extends { kind: string; date: string; start?: string | null; bookable?: boolean; held?: unknown; status?: string }>(
  sessions: readonly T[], v: { member: boolean; holds?: boolean }, now: number,
): T | null {
  if (!v.member || v.holds) return null;
  return [...sessions].filter((x) => x.kind === "ktbus" && x.bookable !== false && !x.held && (x.status === undefined || x.status === "open" || x.status === "few") && now < ktbLeavesAt(x.date, x.start))
    .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
}

/** The KAUST Triathlon booking's offer of the transport ("Need a ride to KAUST?"): shown after a KAUST Triathlon booking
 *  and on its ticket while the account holds no live transport booking and a transport date is open to book. */
export const ktbOffer = (ktbusLive: boolean, ktbusOpen: boolean): boolean => !ktbusLive && ktbusOpen;
