// What a booking and its session carry since the enhancements of 2026-12-25 (rentals 20261227140000, 20261227145000,
// 20261227160000, 20261227220000), read safely into the ticket's own shape (lib/tickets.ts). Each part is set only by a read
// that carries its column: a database without one leaves it out, and the ticket is drawn as before. The rules that read them
// are lib/ticket-plus.ts; this file knows no ticket, so that lib/tickets.ts may read it.
import { isOneRide, slotsOf } from "./more";

type Row = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v : "");
const str = (v: unknown, n: number) => S(v).replace(/\s+/g, " ").trim().slice(0, n);
const obj = (v: unknown): Row | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : null);

/** The bike types a waiting rider may say they would also take, in the booking app's order. */
export const ALSO_TYPES = ["Hybrid", "Road", "Mountain", "Gravel"] as const;
/** The bikes staff may send a rider to, by the booking's collect_area. */
export type Area = "road" | "hm";
/** A request for another bike (queue_entries.bike_problem): when, what is wrong, the type the rider was on; `done` once the
 *  crew handed another. */
export type BikeProblem = { at: string; fault: string; type: string; done: boolean };

export type RowPlus = {
  /** When the waitlist gave the row its place, and when the rider answered "You have a place". */
  promotedAt?: string | null; wlToldAt?: string | null;
  /** The other bike types a waiting rider would take, with the size each. */
  wlAlso?: Record<string, string>;
  /** "I'm here", said by a rider still on the waitlist. */
  hereAt?: string | null;
  /** When the rider said they will come ("20:30"). */
  comeTime?: string | null;
  bikeProblem?: BikeProblem | null;
  registeredAt?: string;
  /** A bike set aside before the ride, and the number typed for one that is not in the fleet. */
  reserved?: true; reservedNo?: string;
  area?: Area;
};

const when = (r: Row, k: string): string | null => S(r[k]) || null;
export function problemOf(v: unknown): BikeProblem | null {
  const o = obj(v), at = S(o?.at);
  return o && Number.isFinite(Date.parse(at)) ? { at, fault: str(o.fault, 24), type: str(o.type, 24), done: !!o.swap_done_at || o.done === true } : null;
}
export function alsoOf(v: unknown): Record<string, string> {
  const o = obj(v), out: Record<string, string> = {};
  if (o) for (const t of ALSO_TYPES) if (Object.hasOwn(o, t)) out[t] = /^(XS|S|M|L|XL)$/.test(S(o[t])) ? S(o[t]) : "";
  return out;
}
export function rowPlus(r: Row): RowPlus {
  const no = str(r.reserved_bike_no, 12);
  return {
    ...("promoted_at" in r ? { promotedAt: when(r, "promoted_at") } : {}),
    ...("wl_told_at" in r ? { wlToldAt: when(r, "wl_told_at") } : {}),
    ...("wl_also" in r ? { wlAlso: alsoOf(r.wl_also) } : {}),
    ...("here_at" in r ? { hereAt: when(r, "here_at") } : {}),
    ...("come_time" in r ? { comeTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(S(r.come_time)) ? S(r.come_time) : null } : {}),
    ...("bike_problem" in r ? { bikeProblem: problemOf(r.bike_problem) } : {}),
    ...(S(r.registered_at) ? { registeredAt: S(r.registered_at) } : {}),
    ...(r.reserved === true ? { reserved: true as const } : {}),
    ...(r.reserved === true && /^[A-Za-z0-9 -]+$/.test(no) ? { reservedNo: no } : {}),
    ...(r.collect_area === "road" || r.collect_area === "hm" ? { area: r.collect_area } : {}),
  };
}

/** What to bring, as staff tick it (the booking app's BR_KEYS), in its order; lights and a tube are a rider's own bike's. */
export const BRING = ["water", "snack", "shoes", "sun", "towel", "swimwear", "goggles", "mat", "id", "lights", "tube", "pay"] as const;
export type BringKey = (typeof BRING)[number];
export const bringKeys = (v: unknown): BringKey[] | null => (Array.isArray(v) ? BRING.filter((k) => v.includes(k)) : null);
/** The same from a session's settings (bike_slots._more.br); null where the date says nothing of its own. */
export const bringOf = (slots: unknown): BringKey[] | null => bringKeys(obj(slotsOf(slots)._more)?.br);
/** What staff say of one date of a men's or women's session (bike_slots._pt). */
export type Privacy = { coach?: true; nophoto?: true; closed?: true };
/** A group's own gathering place and average pace (bike_slots._lvl). */
export type GroupPlus = { p: number; en: string; ar: string };
export const OFF_REASONS = ["wind", "dust", "rain", "heat", "venue"] as const;
export type OffReason = (typeof OFF_REASONS)[number];

export type SessPlus = {
  /** Staff closed the waitlist: nobody else gets a place from it. */
  wlClosed?: true;
  /** "On as planned", said by staff on a doubtful day (ride_status 'on'), or the start moved, or the ride shortened. */
  said?: "on" | "moved" | "shortened";
  /** Its place among the ones staff wrote up (session_places). */
  place?: string;
  privacy?: Privacy;
  /** What staff ticked for this date; an empty list is this date's own answer: nothing. */
  bring?: BringKey[];
  /** Staff's own words: what to bring, what is important, the meeting point's note, in English and Arabic. */
  notes?: { be: string; ba: string; ie: string; ia: string; me: string; ma: string };
  /** The ride's groups that have a place to gather or a pace, and each one's distance where the date has its own. */
  groups?: Record<string, GroupPlus>; kms?: Record<string, number>;
  /** A Friday Ride date that is one ride. */
  one?: true;
  /** Open to every visitor: no tag asked for, nor members alone. Only a read that says both has it. */
  open?: true;
  /** Why staff called it off (sessions.off_reason), when they gave one a rider is told. */
  offReason?: OffReason;
  /** The bike types staff closed on it (sessions.closed_types), when there are any. */
  closedTypes?: string[];
};

export function privacyOf(slots: unknown, gendered: boolean): Privacy | null {
  const p = gendered ? obj(slotsOf(slots)._pt) : null;
  const v: Privacy = { ...(p?.coach ? { coach: true as const } : {}), ...(p?.nophoto ? { nophoto: true as const } : {}), ...(p?.closed ? { closed: true as const } : {}) };
  return Object.keys(v).length ? v : null;
}
/** The place staff wrote up, by its id. */
export const placeIdOf = (slots: unknown): string => { const v = slotsOf(slots)._pl; const id = typeof v === "number" ? String(v) : S(v); return /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : ""; };

/** A session row's own part of all this. `kind` and `gendered` are the reader's (lib/tickets.ts ticketSession). */
export function sessPlus(r: Row, kind: string, gendered: boolean): SessPlus {
  const sl = slotsOf(r.bike_slots), m = obj(sl._more), lvl = obj(sl._lvl), km = obj(sl._km);
  const notes = m ? { be: str(m.be, 200), ba: str(m.ba, 200), ie: str(m.ie, 200), ia: str(m.ia, 200), me: str(m.me, 120), ma: str(m.ma, 120) } : null;
  const groups: Record<string, GroupPlus> = {}, kms: Record<string, number> = {};
  if (kind === "saturday" || kind === "fri") {
    for (const g of ["beg", "int", "f60", "f80", "all"]) {
      const L = obj(lvl?.[g]), p = Number(L?.p), k = Number(km?.[g]);
      const x = { p: p >= 3 && p <= 80 ? Math.round(p * 10) / 10 : 0, en: str(L?.gather, 200), ar: str(L?.gather_ar, 200) };
      if (x.p || x.en || x.ar) groups[g] = x;
      if (k > 0 && k <= 500) kms[g] = k;
    }
  }
  const why = OFF_REASONS.find((x) => x === r.off_reason), shut = Array.isArray(r.closed_types) ? r.closed_types.filter((x): x is string => typeof x === "string" && !!x) : [];
  const place = placeIdOf(sl), privacy = privacyOf(sl, gendered), bring = bringKeys(m?.br);
  return {
    ...(S(r.wl_closed_at) ? { wlClosed: true as const } : {}),
    ...(r.ride_status === "on" || r.ride_status === "moved" || r.ride_status === "shortened" ? { said: r.ride_status } : {}),
    ...(place ? { place } : {}), ...(privacy ? { privacy } : {}), ...(bring ? { bring } : {}),
    ...(notes && Object.values(notes).some(Boolean) ? { notes } : {}),
    ...(Object.keys(groups).length ? { groups } : {}), ...(Object.keys(kms).length ? { kms } : {}),
    ...("required_tag_id" in r && !r.required_tag_id && (r.event_kind !== "community" || r.open_to_all === true) ? { open: true as const } : {}),
    ...(isOneRide(kind, sl) ? { one: true as const } : {}),
    ...(why ? { offReason: why } : {}), ...(shut.length ? { closedTypes: shut } : {}),
  };
}
