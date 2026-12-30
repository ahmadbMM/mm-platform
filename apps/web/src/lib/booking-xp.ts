// The booking steps at /experiences/<kind>/<date>/book (the owner's picks of 2026-12-01: XK01-B one set of steps, XK02-B
// the sign-up inside them, XK03-B saved riders, XB04-C the bar, XA01-B the booked screen): the plain rules, kept apart
// from the screens so they can be tested. Everything that books, prices or refuses is lib/booking.ts's and the
// database's, unchanged; nothing here can make a booking cheaper or let one through.
import {
  hasDetailsStep, heightOk, isRiderType, kidsHeight, maxRiders, needsBike, typeOptions, type BikeType, type BookSession, type PartyRider,
} from "./booking";
import type { RideSession } from "./rides";

// ── The date as the steps read it ───────────────────────────────────────────────────────────────
/** The session the address names, as the booking steps read one (lib/booking.ts BookSession), made exactly as the old
 *  page makes its own (app/[locale]/experiences/page.tsx toBook), less what only its date step used: it is bookable
 *  here and now, so it never opens later, is never handed elsewhere and is never closed as fully booked. `said` is how
 *  the page says it: its name, its day without the year, its times. */
export function bookSessionOf(s: RideSession, said: { name: string; day: string; time: string; typeLeft?: Record<string, number>; struckFree?: string; newRoute?: BookSession["newRoute"] }): BookSession {
  const community = s.kind !== "jcc" && s.kind !== "snd96";
  return {
    // the Saudi Arabia T100 is anyone's to register for, whatever its row says (lib/event-info.ts membersOnlyDate)
    id: s.id, date: s.date, kind: s.kind, name: said.name, full: s.full, community, members: s.members && s.kind !== "t100r", free: s.free, approval: !!s.approval,
    // an event's seat, and the Tee Painting Workshop's place, at the session's own price
    seat: s.kind === "event" || s.kind === "paint" ? s.price ?? 0 : null,
    capacity: (s.approval ? s.spots || s.capacity : s.capacity) || 12, left: s.left ?? null, wlCap: s.wlCap ?? null,
    // the Saturday ride's groups' distances, and the Friday Ride's two options' (2026-12-20); a one-ride Friday date has none (2026-12-21)
    km: { ...(s.groupKm ?? { beg: 20, int: 40 }), ...s.friGroupKm }, ...(s.lvl ? { lvl: s.lvl } : {}), ...(s.one ? { one: true as const } : {}), addons: s.addons ?? [], meetUrl: s.meetUrl ?? null, location: s.location ?? null, routeSlug: s.routeSlug,
    day: said.day, near: null, time: said.time, collect: null, opens: null,
    ...(s.few ? { few: true as const } : {}),
    description: s.kind === "event" ? s.description ?? null : null,
    gender: s.gender ?? null, closedTypes: s.closedTypes ?? [], fbk: false,
    ...(s.askShirt ? { askShirt: true as const } : {}),
    ...(s.newRoute ? { newRoute: said.newRoute ?? true } : {}),
    ...(said.typeLeft && Object.keys(said.typeLeft).length ? { typeLeft: said.typeLeft } : {}),
    ...(s.wait ? { wait: true as const } : {}),
    ...(s.kind === "vlap" ? { vl: s.vl ?? null } : {}),
    // the Triathlon Youth Session's fares said crossed out, free (lib/tyouth.ts)
    ...(s.kind === "tyouth" && said.struckFree ? { struckFree: said.struckFree } : {}),
  };
}

// ── The steps (XK01-B) ──────────────────────────────────────────────────────────────────────────
/** The date is the address', so there is no date step and no summary: Your details for a visitor who is not signed in,
 *  Riders where the kind asks who is coming, then the Review. */
export type XpStep = "details" | "riders" | "review";
export function xpSteps(s: Pick<BookSession, "kind" | "one">, signedOut: boolean): XpStep[] {
  return [...(signedOut ? (["details"] as const) : []), ...(hasDetailsStep(s) ? (["riders"] as const) : []), "review"];
}

// ── The bar (XB04-C) ────────────────────────────────────────────────────────────────────────────
/** Whether a step has something to continue, which is the only time its bar is fixed to a phone's bottom: the riders
 *  once every answer is in, and the Review. Never Your details (its form has its own button), never a step still being
 *  filled, never the booked screen. */
export function barFixed(step: XpStep | "booked" | "blocked" | "wait", ridersComplete: boolean): boolean {
  return step === "review" || (step === "riders" && ridersComplete);
}
/** The phone's keyboard is up: the visual viewport is shorter than the layout viewport by more than a toolbar's worth,
 *  with a field holding the focus (a pinch zoom shrinks the visual viewport too). Staging's rule (its lib/sx-b6.ts). */
export function keyboardUp(layoutH: number, visualH: number, focusedField: boolean): boolean {
  return focusedField && layoutH > 0 && visualH > 0 && layoutH - visualH > 140;
}

// ── Saved riders (XK03-B) ───────────────────────────────────────────────────────────────────────
/** A rider the account keeps (customer_riders): a name, a height and a usual bike type. Never a frame size. */
export type SavedRider = { id: string; name: string; heightCm: number | null; bikeType: BikeType | null };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const riderIdOk = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** customer_riders_list's answer as the steps read it; null for anything that is not its array (a database without the
 *  function, a refusal), which the steps take as "no saved riders here" and fall back to typed rows. */
export function savedRidersOf(data: unknown): SavedRider[] | null {
  if (!Array.isArray(data)) return null;
  const out: SavedRider[] = [];
  for (const x of data) {
    if (!x || typeof x !== "object") continue;
    const r = x as Record<string, unknown>;
    const name = typeof r.name === "string" ? r.name.trim().slice(0, 60) : "";
    if (!riderIdOk(r.id) || !name) continue;
    const h = Number(r.height_cm);
    out.push({ id: r.id, name, heightCm: r.height_cm != null && heightOk(h) ? h : null, bikeType: isRiderType(r.bike_type) ? r.bike_type : null });
  }
  return out.slice(0, 12);
}

/** A rider of this booking: the account holder ("You"), one of the account's saved riders, or one added in place. */
export type XpPartyRider = PartyRider & { you?: true; sid?: string; fresh?: true };

/** Whether the riders are ticked from a list: a ride with bikes that takes several riders on one account (a circuit
 *  night, the National Day ride). A members' ride takes one rider and shows no list; an event's seats and the Farm House
 *  Night's family keep their count and names. */
export function ticksRiders(s: Pick<BookSession, "kind" | "community">, jccCap?: number, seatMax?: number): boolean {
  return needsBike(s) && maxRiders(s, 0, jccCap, seatMax) > 1;
}

/** The bike type a rider starts on for this date: Kids for a height of 144 cm or under where the ride has it (the
 *  owner's chart, as the height field picks it), else their usual type when the date offers it and its places are not
 *  taken, else none, and the rider chooses. Never Kids for a taller rider. */
export function startType(s: Pick<BookSession, "community" | "kind" | "closedTypes" | "typeLeft">, hidden: string[], height: string, usual: string | null): BikeType | "" {
  const opts = typeOptions(s, hidden);
  const open = (t: string): t is BikeType => (opts as string[]).includes(t) && (s.typeLeft?.[t] ?? 1) > 0;
  if (kidsHeight(height) && open("Kids")) return "Kids";
  if (usual && open(usual) && (usual !== "Kids" || kidsHeight(height))) return usual;
  return "";
}

/** A saved rider as a rider of this booking. */
export function riderOfSaved(r: SavedRider, s: Pick<BookSession, "community" | "kind" | "closedTypes" | "typeLeft">, hidden: string[]): XpPartyRider {
  const height = r.heightCm ? String(r.heightCm) : "";
  return { name: r.name, height, type: startType(s, hidden, height, r.bikeType), sid: r.id };
}

/** The riders in the order the list shows them: the account holder, the saved riders in the list's order, then the ones
 *  added in place, in the order they were added. */
export function orderRiders(riders: XpPartyRider[], saved: readonly SavedRider[]): XpPartyRider[] {
  const at = (r: XpPartyRider) => (r.you ? -1 : r.sid ? saved.findIndex((x) => x.id === r.sid) : saved.length);
  return riders.map((r, i) => ({ r, i })).sort((a, b) => at(a.r) - at(b.r) || a.i - b.i).map((x) => x.r);
}

/** The riders to keep on the account once the booking is made: the ones added in place, as customer_rider_save takes
 *  them. A rider on their own bike keeps no usual type that is a rental. */
export function ridersToSave(riders: XpPartyRider[]): { name: string; height_cm: number | null; bike_type: string | null }[] {
  return riders.filter((r) => r.fresh && r.name.trim().length >= 2)
    .map((r) => ({ name: r.name.trim().slice(0, 60), height_cm: heightOk(r.height) ? parseInt(r.height, 10) : null, bike_type: r.type || null }));
}
/** The same list as a request carries it, cleaned again on the server: at most three, each a name of 2 to 60 characters. */
export function saveRidersOf(v: unknown): { name: string; height_cm: number | null; bike_type: string | null }[] {
  if (!Array.isArray(v)) return [];
  const out: { name: string; height_cm: number | null; bike_type: string | null }[] = [];
  for (const x of v.slice(0, 3)) {
    if (!x || typeof x !== "object") continue;
    const r = x as Record<string, unknown>;
    const name = typeof r.name === "string" ? r.name.replace(/\s+/g, " ").trim().slice(0, 60) : "";
    if (name.length < 2) continue;
    const h = Number(r.height_cm);
    out.push({ name, height_cm: r.height_cm != null && heightOk(h) ? h : null, bike_type: isRiderType(r.bike_type) ? r.bike_type : null });
  }
  return out;
}

// ── The note for the booth ──────────────────────────────────────────────────────────────────────
export const NOTE_MAX = 200;
/** Where the booking keeps, for the payment page it leaves for, what did not save with the booking (sessionStorage,
 *  this key and the payment's id; a list of sentences already in the rider's language). */
export const PAY_SAID = "mm-pay-said:";
/** The rider's note as booking_note_set stores it: one line, trimmed, 200 characters at most; "" for none. */
export const noteOf = (v: unknown): string => (typeof v === "string" ? v.replace(/[\s\x00-\x1f]+/g, " ").trim().slice(0, NOTE_MAX) : "");

// ── The booked screen (XA01-B) ──────────────────────────────────────────────────────────────────
/** What is paid at the booth for a booking just made, for its Pay row: the database's own price of each place that is
 *  held (never a waitlisted one, which holds nothing yet), the add-ons that were saved and the locker that was reserved.
 *  Null when there is nothing to say: a free date, a booking on the waitlist, a place on the house or on the rider's
 *  own bike, or a price the database did not give. */
export function payDue(o: { free: boolean; booked: { status: string; price: number | null }[]; addons: number; locker: number }): number | null {
  if (o.free) return null;
  const held = o.booked.filter((b) => b.status !== "waitlist");
  if (!held.length || held.some((b) => typeof b.price !== "number" || !Number.isFinite(b.price))) return null;
  const n = Math.round((held.reduce((sum, b) => sum + (b.price as number), 0) + o.addons + o.locker) * 100) / 100;
  return n > 0 ? n : null;
}
