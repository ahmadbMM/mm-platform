// The server's half of changing a booking on the website (lib/booking-manage.ts has the shared rules): what the
// ticket's dialogs need to know, and every change, made through the booking app's own token-checked functions with the
// id and token from the account cookie only (customer_booking_update, customer_create_booking, customer_addon_stock,
// customer_locker_reserve / _change / _cancel). Each refusal keeps the database's code, message and detail
// (lib/booking-server.ts rpcCall) and is answered as one of lib/booking-manage.ts ManageError, which the dialogs say in
// the booking app's words.
import { ACCOUNT_COOKIE, decodeSession, sameOrigin, type Session } from "./account-core";
import { cookieValue } from "./live";
import { withinLimit } from "./rate-limit";
import { maxRiders, needsBike, partyRide, refusalOf, typeOptions, waitPlan, type BookSession, type Refusal, type Rider } from "./booking";
import { bookingEntries, liveSession, rpcCall, typesLeft, waitlistRefused, waiverVersionFor, type LiveSession, type RpcAnswer } from "./booking-server";
import { bizOf, loadFares } from "./biz";
import { siteBookingWindow, notOpenYet } from "./booking-window";
import { mfHeld } from "./members-first";
import { bookStopDetail } from "./book-stop";
import { loadRides, placesTaken, taggedRides, withTagged, sessionRows, slotTimes, timesText, typeCounts, typeLeftOf, upcoming, waitingByType, SESSION_COLS_CLOSED, SESSION_COLS_GENDER, SESSION_COLS_OUT, SESSION_COLS_PUBLIC_AT, SESSION_COLS_SVC, type RideSession } from "./rides";
import { genderOk, sessionGender } from "./session-gender";
import { loadSiteContent } from "./site";
import { cancelledGroups, fmtClock, fmtDayDate } from "./tickets";
import { NOT_BACK } from "./ticket-plus";
import { riyadhClock } from "./workshop-days";
import { vlCat, vlEntry } from "./vlap";
import { isArenaId } from "./arena";
import {
  activeCount, addonStep, CANT_COME, cancelPatch, cancelReasons, capNumber, changeFacts, checkEdit, editPlan, holderOf, ID, liveRows, lkBoard, lkOffer, lkRefusal, lkRentals,
  manageRow, moveRefusal, paidOver, rawAddons, rsTarget, sessionEnded, sizeFor, stockBack, stockChunks, LOCKER_LINE,
  type Agreed, type ChangeFacts, type EditError, type EditRider, type EditType, type LkBoard, type LkOffer, type LkRental, type LockerBody, type ManageError, type ManageRow, type MoveRefusal, type RawAddon, type Reason,
} from "./booking-manage";
import { jsonBody } from "./capped-body";
import { builtCall } from "./rpc-types";
import { publicKeyHeaders } from "./public-key";

type Row = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v : "");
const N = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);
type Fail = { ok: false; error: ManageError; detail?: string; field?: string; i?: number; moved?: number; of?: number;
  /** With "confirm": what the change would do, for the dialog to ask (who would wait, how much more it costs). */
  facts?: ChangeFacts };
const fail = (error: ManageError, more: Omit<Fail, "ok" | "error"> = {}): Fail => ({ ok: false, error, ...more });
const nowRiyadh = () => riyadhClock(new Date());
const args = (a: Session) => ({ p_id: a.id, p_token: a.token });

/** The session row the dialogs read, for the account (list_sessions with its token: a private ride it holds a booking on
 *  comes back too), with every optional column the database has. Null when it cannot be read. */
const SESS_COLS = "id,session_date,day,status,title,ride_kind,event_kind,bike_slots,open_to_all,paid_ride,capacity,needs_approval,spots,price";
async function sessionRow(acct: Session, id: string, f: typeof fetch): Promise<Row | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || !ID.test(id)) return null;
  try {
    const rows = await sessionRows(f, url, key, `id=eq.${id}`, SESS_COLS, Date.now(), { optional: [SESSION_COLS_GENDER, SESSION_COLS_CLOSED, SESSION_COLS_PUBLIC_AT, SESSION_COLS_OUT, SESSION_COLS_SVC, "addons"], account: acct });
    return Array.isArray(rows) && rows[0] && typeof rows[0] === "object" ? (rows[0] as Row) : null;
  } catch { return null; }
}
const closedOf = (r: Row) => (Array.isArray(r.closed_types) ? r.closed_types.filter((x): x is string => typeof x === "string") : []);
/** The account's rows (my_bookings), or null when they could not be read. */
async function myRows(acct: Session, f: typeof fetch): Promise<Row[] | null> {
  const r = await rpcCall<Row[]>("my_bookings", args(acct), f);
  return Array.isArray(r.data) ? r.data : null;
}
/** The account's profile (customer_profile), or null for a token it no longer takes. */
async function profileOf(acct: Session, f: typeof fetch): Promise<Row | null | "down"> {
  const r = await rpcCall<Row[]>("customer_profile", args(acct), f);
  if (r.status === 0 || r.status >= 500) return "down";
  return Array.isArray(r.data) && r.data[0] && typeof r.data[0] === "object" ? r.data[0] : null;
}
/** An answer from customer_booking_update: true when the row was written. */
const wrote = (r: { data: unknown; error: unknown }) => !r.error && r.data === true;
/** A database refusal that means the sign-in ended. */
const ended = (r: { status: number; error: { code?: string; message?: string } | null }) =>
  r.status === 401 || r.status === 403 || /STALE_SESSION|NOT_AUTHORIZED|42501/.test(`${r.error?.code ?? ""} ${r.error?.message ?? ""}`);
/** The stock a change moves (customer_addon_stock): negative takes, positive gives back. A failure moves nothing. */
async function moveStock(acct: Session, items: { id: string; delta: number }[], f: typeof fetch) {
  // one net move per item, in entries of at most 20, and calls of at most 20 entries (the function refuses a longer list)
  const list = stockChunks(items.filter((x) => x.id !== LOCKER_LINE && x.delta !== 0 && ID.test(x.id)));
  for (let i = 0; i < list.length && i < 100; i += 20) await rpcCall<boolean>("customer_addon_stock", { ...args(acct), p_items: list.slice(i, i + 20) }, f);
}

// ── A change said first (2026-12-30) ───────────────────────────────────────────────────────────────

/** customer_booking_change's answer (20261230200000): kept (`applied`), to be asked about first ("confirm", nothing kept),
 *  or refused (`error`, with the row it was about and the database's own refusal when it made one). */
type ChangeAnswer = { applied: boolean; error: string; id: string; db: { code?: string; message?: string; details?: string } | null; facts: ChangeFacts };
/** A move or an edit as one write, all of it or none, kept only when nothing in it goes past what the rider said yes to.
 *  null on a database without the function (the calls one by one, as before); "down" when no answer came. */
async function changeCall(acct: Session, change: Row, f: typeof fetch): Promise<ChangeAnswer | null | "down"> {
  const r = await rpcCall<Row>("customer_booking_change", { ...args(acct), p_change: change }, f);
  if (r.error && (r.error.code === "PGRST202" || r.status === 404)) return null;
  const d = r.data;
  if (r.error || !d || typeof d !== "object" || typeof d.ok !== "boolean") return "down";
  const db = d.db && typeof d.db === "object" ? (d.db as Row) : null;
  return { applied: d.ok === true && d.applied === true, error: S(d.error), id: S(d.id),
    db: db ? { code: S(db.code), message: S(db.message), details: S(db.details) } : null, facts: changeFacts(d) };
}

// ── What the dialogs read ──────────────────────────────────────────────────────────────────────────

/** An add-on as the dialog sells it: the inventory's item (its name, brand, an https photo, today's price and stock). */
export type SoldItem = { id: string; name: string; brand: string; photo: string; price: number; qty: number; category: string; sold: boolean };
/** Everything the ticket's dialogs need, for one booking (the account's live rows on one session). */
export type ManageCtx = {
  ok: true;
  session: { id: string; date: string; kind: string; free: boolean; approval: boolean; community: boolean; bike: boolean; ended: boolean; open: boolean; seat: number | null };
  name: string;
  rows: ManageRow[];
  cap: number;
  party: boolean;
  types: EditType[];
  addons: SoldItem[];
  /** The lockers the session offers (customer_locker_offer; none on a free ride) and the account's rentals on the booking. */
  lockers: { kind: "jcc" | "pm" | ""; offer: LkOffer | null; rentals: LkRental[] };
  reasons: Reason[];
  /** The riders one account books on a circuit night (Settings > Business jcc_account_cap): the stepper's note. */
  acctCap: number;
  holder: string | null;
};

async function inventory(ids: string[], f: typeof fetch): Promise<Map<string, Row>> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const clean = [...new Set(ids)].filter((x) => ID.test(x) && x !== LOCKER_LINE).slice(0, 60);
  if (!url || !key || !clean.length) return new Map();
  try {
    const res = await f(`${url}/rest/v1/inventory?select=id,name,brand,photo,price,qty,category&id=in.(${clean.join(",")})`, {
      headers: { ...publicKeyHeaders(key), Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(4000),
    });
    const rows = res.ok ? ((await res.json()) as Row[]) : [];
    return new Map((Array.isArray(rows) ? rows : []).filter((r) => r && typeof r.id === "string").map((r) => [r.id as string, r]));
  } catch { return new Map(); }
}
const soldItem = (r: Row, sold: boolean): SoldItem => ({
  id: S(r.id), name: S(r.name).trim() || S(r.id), brand: S(r.brand).trim(), photo: /^https:\/\//.test(S(r.photo)) ? S(r.photo) : "",
  price: N(r.price) ?? 0, qty: Math.floor(N(r.qty) ?? 0), category: S(r.category) || "Other", sold,
});

/** The session as the edit reads it: the booking's own shape (lib/booking-server.ts liveSession), its closed types, and
 *  whether it is over or still takes changes (open or full, not over: the booking app's _sessLive). */
function sessOf(r: Row, today: string, now: string): (LiveSession & { closed: string[]; ended: boolean; live: boolean; publicAt: string | null }) | null {
  const s = liveSession(r, "0000-00-00"); // a past date still reads: whether it is over is said below
  if (!s) return null;
  const done = sessionEnded(s.date, slotTimes(r.bike_slots), now, s.kind);
  return { ...s, closed: closedOf(r), ended: done, live: (r.status === "open" || r.status === "full") && !done && s.date >= today, publicAt: S(r.public_at) || null };
}

export async function manageContext(acct: Session, sessionId: string, f: typeof fetch = fetch): Promise<ManageCtx | Fail> {
  const now = nowRiyadh(), today = now.slice(0, 10);
  const [prof, rowsAll, sr, content] = await Promise.all([profileOf(acct, f), myRows(acct, f), sessionRow(acct, sessionId, f), loadSiteContent()]);
  if (prof === "down") return fail("generic");
  if (!prof) return fail("signin");
  if (!rowsAll) return fail("generic");
  const rows = liveRows(rowsAll, sessionId);
  if (!rows.length) return fail("gone");
  const s = sr ? sessOf(sr, today, now) : null;
  if (!s) return fail("generic");
  const biz = bizOf(content);
  const name = S(prof.name);
  const bike = needsBike(s);
  const shape = { community: s.community, kind: s.kind } as Pick<BookSession, "community" | "kind">;
  const cap = Math.max(maxRiders(shape, activeCount(rowsAll, sessionId), biz.jccAccountCap, biz.eventSeatMax, biz.groupRideMax), rows.length);
  // the party's size changes on a ride that takes one (a Petromin night, an event, the Farm House Night) or one nobody
  // approves outside the community rides; a community ride is one place per member (changeRegQty)
  const party = !(s.community && !partyRide(shape));
  const hidden = S(prof.hidden_types).split(",").map((x) => x.trim()).filter(Boolean);
  let types: EditType[] = [];
  if (bike) {
    const fares = await loadFares(f);
    const offered: string[] = typeOptions({ community: s.community, kind: s.kind, closedTypes: [] }, hidden);
    const every: string[] = typeOptions({ community: s.community, kind: s.kind, closedTypes: [] }, []);
    // a type staff hid from the account stays for the row that holds it (_regTyKept)
    for (const r of rows) if (every.includes(r.type) && !offered.includes(r.type)) offered.push(r.type);
    // the places each counted type has left: a rider added waits for a full one, a rider kept cannot change to it (2026-12-15)
    const left = s.typePlaces ? await typesLeft(s, f) : {};
    types = offered.map((t) => ({ type: t, closed: s.closed.includes(t), price: s.free || s.seat != null || t === "Own" ? null : fares.price[t] ?? null, ...(left[t] != null ? { left: left[t] } : {}) }));
  }
  // the add-ons the session sells (none on a free ride or one staff approve), and what the rows hold that it no longer does
  const sells = !s.free && !s.approval ? s.addons : [];
  const held = [...new Set(rows.flatMap((r) => r.addons.map((a) => a.id)))].filter((x) => x !== LOCKER_LINE && !sells.includes(x));
  const [inv, offerRaw] = await Promise.all([
    inventory([...sells, ...held], f),
    rpcCall<unknown>("customer_locker_offer", { p_session: sessionId }, f),
  ]);
  const addons = [...sells.map((id) => inv.get(id)).filter((x): x is Row => !!x).map((r) => soldItem(r, true))
    .sort((a, b) => (a.qty > 0 ? 0 : 1) - (b.qty > 0 ? 0 : 1)), ...held.map((id) => inv.get(id)).filter((x): x is Row => !!x).map((r) => soldItem(r, false))];
  const offer = lkOffer(offerRaw.data);
  let rentals: LkRental[] = [];
  const ids = new Set(rowsAll.filter((r) => (S(r.session_id) || S(r.session_date).slice(0, 10)) === sessionId).map((r) => S(r.id)));
  if (offer || rows.some((r) => r.addons.some((a) => a.id === LOCKER_LINE))) {
    const lk = await rpcCall<unknown>("customer_lockers", args(acct), f);
    rentals = lkRentals(lk.data).filter((x) => x.bookingId && ids.has(x.bookingId));
  }
  return {
    ok: true,
    session: { id: s.id, date: s.date, kind: s.kind, free: s.free, approval: s.approval, community: s.community, bike, ended: s.ended, open: s.live, seat: s.seat },
    name, rows, cap, party, types, addons,
    lockers: { kind: offer && !s.free ? offer.kind : "", offer: s.free ? null : offer, rentals },
    reasons: cancelReasons(biz.cancelOff, biz.cancelCustom),
    acctCap: biz.jccAccountCap,
    holder: s.kind === "farm" ? holderOf(rows, name) : null,
  };
}

// ── Cancel ─────────────────────────────────────────────────────────────────────────────────────────

/** Cancels the whole booking (cancelBooking): every live row of the account on the session of `booking`, each with the
 *  reason and Other's words, then the add-ons of the rows that held their place go back to stock. A paid ride that is
 *  over is refused before anything is sent. */
/** Which ticket of its session a row is (lib/tickets.ts groupKey): a Victory Lap Singles ("s") and Doubles ("d") place on
 *  one session are two tickets; every other row is the session's one ticket (""). */
export function ticketPart(r: Row | undefined): string {
  if (!r || isArenaId(S(r.session_id))) return "";
  const e = vlEntry(r.vl);
  return e ? vlCat(e) : "";
}

export async function cancelBooking(acct: Session, body: { booking: string; reason: string; note: string | null; ids?: string[] }, f: typeof fetch = fetch): Promise<{ ok: true; cancelled: number } | Fail> {
  const now = nowRiyadh();
  const [rowsAll, content] = await Promise.all([myRows(acct, f), loadSiteContent()]);
  if (!rowsAll) return fail("generic");
  const one = rowsAll.map(manageRow).find((r) => r?.id === body.booking);
  if (!one) return (await profileOf(acct, f)) ? fail("gone") : fail("signin");
  // the ticket's own rows: a Victory Lap Singles cancel leaves the Doubles place on the session (bug hunt 2026-12-09)
  const raw = new Map(rowsAll.map((r) => [S(r.id), r]));
  const part = ticketPart(raw.get(one.id));
  const ticket = liveRows(rowsAll, one.sessionId).filter((r) => ticketPart(raw.get(r.id)) === part);
  // one of a party who cannot come (2026-12-25): those rows alone, all of them this ticket's
  const group = body.ids ? ticket.filter((r) => body.ids?.includes(r.id)) : ticket;
  if (body.ids && group.length < body.ids.length) return fail("gone");
  const biz = bizOf(content);
  if (body.reason !== CANT_COME && !cancelReasons(biz.cancelOff, biz.cancelCustom).some((r) => r.code === body.reason)) return fail("invalid");
  if (group.some((r) => r.paid || r.walletPaid > 0)) {
    const sr = await sessionRow(acct, one.sessionId, f);
    const over = sessionEnded(sr ? S(sr.session_date) : one.date, sr ? slotTimes(sr.bike_slots) : null, now, S(sr?.ride_kind));
    if (paidOver(group, over)) return fail("over");
  }
  const patch = cancelPatch(body.reason, body.note);
  const res = await Promise.all(group.map((r) => rpcCall<boolean>("customer_booking_update", { ...args(acct), p_entry_id: r.id, p_patch: patch }, f)));
  const done = group.filter((_, i) => wrote(res[i]));
  await moveStock(acct, stockBack(done), f);
  if (done.length < group.length) {
    const bad = res.find((r) => !wrote(r));
    return fail(bad && ended(bad) ? "signin" : "generic", { moved: done.length, of: group.length });
  }
  return { ok: true, cancelled: done.length };
}

// ── Edit ───────────────────────────────────────────────────────────────────────────────────────────

/** A booking refusal (lib/booking.ts refusalOf) as the edit says it. */
function editRefusal(r: Refusal): ManageError {
  const m: Partial<Record<Refusal, ManageError>> = {
    signin: "signin", closed: "closed", waiver: "waiver", waiver_outdated: "waiver_outdated", fix_first: "fix_first", waitlist_full: "waitlist_full",
    type_closed: "type_closed", type_full: "type_full", members_first: "members_first", group_cap: "cap", cap: "cap", not_open: "not_open",
    members: "members", place_gone: "type_full", book_stopped: "book_stopped",
  };
  return m[r] ?? "generic";
}
const fieldError = (e: EditError, cap: number): Fail =>
  e.field === "paid" ? fail("paid_type", { i: e.i }) : e.field === "waiver" ? fail("waiver") : e.field === "cap" ? fail("cap", { detail: String(cap) }) : e.field === "closed" ? fail("type_closed", { i: e.i }) : fail("invalid", { field: e.field, i: e.i });

/** Saves the edit (submitModifyBooking): the rows kept get their new height, size and type, the rows past the new count
 *  are cancelled, the riders added are booked (customer_create_booking, under the session's waiver), and the removed
 *  rows that held their place give their add-ons back. A booking that changed since the form was filled is refused
 *  (changed), before anything is sent. */
export async function editBooking(acct: Session, body: { session: string; key: string[]; riders: EditRider[]; waiver: boolean; agreed?: Agreed }, f: typeof fetch = fetch): Promise<{ ok: true; added: number; waitlisted: boolean } | Fail> {
  const now = nowRiyadh(), today = now.slice(0, 10);
  const [prof, rowsAll, sr, content] = await Promise.all([profileOf(acct, f), myRows(acct, f), sessionRow(acct, body.session, f), loadSiteContent()]);
  if (prof === "down" || !rowsAll) return fail("generic");
  if (!prof) return fail("signin");
  const existing = liveRows(rowsAll, body.session);
  if (!existing.length) return fail("gone");
  if (existing.map((r) => r.id).join(",") !== body.key.join(",")) return fail("changed");
  const s = sr ? sessOf(sr, today, now) : null;
  if (!s) return fail("generic");
  if (!s.live) return fail("closed");
  // a run, a race, the donor and a ride staff approve are never edited (their tickets offer no Edit)
  if (s.approval || ["runher", "defe5k", "rm10k", "vlap", "arena", "blood", "farm"].includes(s.kind)) return fail("invalid");
  const biz = bizOf(content);
  const bike = needsBike(s);
  const shape = { community: s.community, kind: s.kind } as Pick<BookSession, "community" | "kind">;
  const cap = Math.max(maxRiders(shape, activeCount(rowsAll, body.session), biz.jccAccountCap, biz.eventSeatMax, biz.groupRideMax), existing.length);
  const party = !(s.community && !partyRide(shape)); // a community ride is one place per member (changeRegQty)
  if (!party && body.riders.length !== existing.length) return fail("cap");
  const hidden = S(prof.hidden_types).split(",").map((x) => x.trim()).filter(Boolean);
  const fares = bike ? await loadFares(f) : null;
  const offered: string[] = bike ? typeOptions({ community: s.community, kind: s.kind, closedTypes: [] }, hidden) : [];
  const types: EditType[] = offered.map((t) => ({ type: t, closed: s.closed.includes(t), price: null }));
  const fare = (t: string) => (s.free ? 0 : s.seat != null ? s.seat : t === "Own" ? 0 : fares?.price[t] ?? null);
  // a booked rider may take a type with no place left and wait for it: the database decides, and asks first (below)
  const bad = checkEdit({ existing, riders: body.riders, bike, cap, types, fare, waiver: body.waiver, wait: true });
  if (bad) return fieldError(bad, cap);
  const plan = editPlan(existing, body.riders, bike);
  // Said first (2026-12-30): the whole edit as one write, kept only when nobody would wait and nothing would cost more past
  // what the rider said yes to; otherwise "confirm" with the facts and nothing kept. The add-on stock follows inside it.
  if (plan.patches.length || plan.removed.length || plan.added.length) {
    const riders: Rider[] = plan.added.map((r) => ({ name: r.name, height: r.height, type: (bike ? r.type : "") as Rider["type"] }));
    const entries = plan.added.length
      ? bookingEntries({ sessionId: s.id, riders, group: null, addons: [], promo: null, waiver: true, payNow: false, wallet: false, seatOnly: false }, riders, s, { name: S(prof.name), house: null }, waiverVersionFor(s))
        .map((e, i) => ({ ...e, id: plan.added[i].id ?? crypto.randomUUID().replace(/-/g, ""), status: "waiting" }))
      : [];
    const c = await changeCall(acct, {
      session: s.id, expected: existing.map((r) => r.id), rows: plan.patches.map((x) => ({ id: x.id, patch: x.patch })), remove: plan.removed.map((r) => r.id), add: entries,
      apply: true, ...(body.agreed ? { agreed: body.agreed } : {}),
    }, f);
    if (c === "down") return fail("generic");
    if (c) {
      if (c.applied) {
        const added = c.facts.rows.filter((r) => r.added && r.now);
        return { ok: true, added: added.length, waitlisted: c.facts.rows.some((r) => r.now?.status === "waitlist" && (r.added || r.was?.status === "waiting")) };
      }
      const i = existing.findIndex((r) => r.id === c.id);
      if (c.error === "confirm") return fail("confirm", { facts: c.facts });
      if (c.error === "signin") return fail("signin");
      if (c.error === "changed" || c.error === "gone") return fail("changed");
      if (c.error === "paid_type") return fail("paid_type", i >= 0 ? { i } : {});
      if (c.db) {
        const why = editRefusal(refusalOf(c.db));
        return fail(why, { ...(i >= 0 ? { i } : {}), detail: (why === "cap" ? capNumber(c.db) : why === "book_stopped" ? bookStopDetail(c.db) : S(c.db.details)) || undefined });
      }
      return fail(c.error === "refused" && i >= 0 ? "type_full" : "generic", i >= 0 ? { i } : {});
    }
    // a database without that function: the calls one by one, as before (it refuses a booked rider a full type itself)
  }
  // riders added meet the waitlist cap as a first booking's do: on a full night they land on the waitlist, and a capped
  // one without room for all of them refuses rather than seating riders past the cap
  if (plan.added.length && s.wlCap != null) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const seats = bike ? plan.added.filter((r) => r.type !== "Own").length : plan.added.length;
    if (url && key && seats > 0) {
      const own = s.kind === "petromin";
      const [all, wl, ty] = await Promise.all([placesTaken(f, url, key, s.id, own), waitlistCount(s.id, f), s.typePlaces && bike ? typeCounts(f, url, key, s.id, own) : null]);
      // the riders added who wait for a full type, and the ones already waiting so, ask for no place on the ride (2026-12-15)
      const waits = ty && !s.full ? waitPlan({ kind: s.kind, typeLeft: typeLeftOf(s, ty) }, plan.added.map((r) => ({ type: r.type as Rider["type"] }))).tw.filter(Boolean).length : 0;
      if (waitlistRefused(s, seats, ty ? ty.taken - waitingByType(s, ty) : all, wl, waits)) return fail("waitlist_full");
    }
  }
  // the writes, as the app sends them: the rows kept, the rows removed, then the riders added (one call for the set). A row
  // kept whose change is refused stops the edit there, before any row is cancelled or rider booked (bug hunt 2026-12-09:
  // the refusal was said after the riders added were booked and the rows removed cancelled)
  // One row after another, stopping at the first refusal: sent all at once, the other rows' changes were saved and the
  // edit still said refused. The rows already saved are said (`moved`), so the form reads the booking again.
  const pRes: RpcAnswer<boolean>[] = [];
  for (const p of plan.patches) {
    const r = await rpcCall<boolean>("customer_booking_update", { ...args(acct), p_entry_id: p.id, p_patch: p.patch }, f);
    pRes.push(r);
    if (!wrote(r)) break;
  }
  const saved = pRes.filter(wrote).length;
  const partial = saved > 0 ? { moved: saved, of: plan.patches.length } : {};
  const pBad = pRes.findIndex((r) => !wrote(r));
  if (pBad >= 0) {
    const r = pRes[pBad], p = plan.patches[pBad];
    if (r.error) return fail(ended(r) ? "signin" : editRefusal(refusalOf(r.error)), partial);
    // a bare refusal: an own bike switched to ours with none left for it, a paid row onto a dearer bike, a type with no working bike
    return fail(p.ownSwitch ? "own_full" : p.paidSwitch ? "paid_type" : p.typeSwitch ? "type_full" : "generic", { i: existing.findIndex((x) => x.id === p.id), ...partial });
  }
  const rRes = await Promise.all(plan.removed.map((r) => rpcCall<boolean>("customer_booking_update", { ...args(acct), p_entry_id: r.id, p_patch: { status: "cancelled", assigned_bike_id: null } }, f)));
  let made: { status: number; data: { id: string; status: string }[] | null; error: { code?: string; message?: string; details?: string } | null } | null = null;
  if (plan.added.length) {
    const riders: Rider[] = plan.added.map((r) => ({ name: r.name, height: r.height, type: (bike ? r.type : "") as Rider["type"] }));
    const entries = bookingEntries({ sessionId: s.id, riders, group: null, addons: [], promo: null, waiver: true, payNow: false, wallet: false, seatOnly: false }, riders, s, { name: S(prof.name), house: null }, waiverVersionFor(s));
    // the key check made again inside the database, under a lock on the account's rows (bug hunt 2026-12-09, web-lib3-3:
    // two tabs saving at once both passed the check above and booked the riders added twice). An edit that adds riders
    // removes none, so the rows live now are the ones the form was filled from. A database without the checked door yet
    // (PGRST202 / 404) books through the plain one, as before.
    const expected = existing.filter((r) => !plan.removed.some((x) => x.id === r.id)).map((r) => r.id);
    made = await rpcCall<{ id: string; status: string }[]>("customer_create_booking_checked", { ...args(acct), p_entries: entries, p_expected: expected }, f);
    if (made.error && (made.error.code === "PGRST202" || made.status === 404))
      made = await rpcCall<{ id: string; status: string }[]>("customer_create_booking", { ...args(acct), p_entries: entries }, f);
    else if (made.error && /STALE_EDIT/.test(`${made.error.message ?? ""} ${made.error.details ?? ""}`)) return fail("changed"); // the form reads the booking again on this answer already
  }
  // the removed rows whose cancel landed and that held their place give their add-ons back
  await moveStock(acct, stockBack(plan.removed.filter((_, i) => wrote(rRes[i]))), f);
  // a cancel refused after changes were saved, or after another rider's landed, says how many did (the form reads the booking again)
  const rBad = rRes.find((r) => !wrote(r)), kept = saved + rRes.filter(wrote).length;
  if (rBad) return fail(ended(rBad) ? "signin" : "generic", kept > 0 ? { moved: kept, of: plan.patches.length + plan.removed.length } : {});
  if (made && made.error) {
    const why = made.status === 0 ? "generic" : editRefusal(refusalOf(made.error));
    // the cap's number is in its message (its details are the word GROUP_CAP), as a move reads it below
    return fail(why, { detail: (why === "cap" ? capNumber(made.error) : why === "book_stopped" ? bookStopDetail(made.error) : S(made.error.details)) || undefined, ...partial });
  }
  const added = Array.isArray(made?.data) ? made.data : [];
  return { ok: true, added: added.length, waitlisted: added.some((x) => x && x.status === "waitlist") };
}
async function waitlistCount(sessionId: string, f: typeof fetch): Promise<number | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  try {
    const res = await f(`${url}/rest/v1/queue_public?select=id&session_id=eq.${sessionId}&status=eq.waitlist`, {
      method: "HEAD", headers: { ...publicKeyHeaders(key), Prefer: "count=exact" }, cache: "no-store", signal: AbortSignal.timeout(3000),
    });
    const m = /\/(\d+)$/.exec(res.headers.get("content-range") ?? "");
    return res.ok && m ? Number(m[1]) : null;
  } catch { return null; }
}

/** The Farm House Night's Edit (_fhDrop): one family member off the booking, never the holder alone (Cancel takes the
 *  whole booking). It works on a night closed in the app, as there. */
export async function dropFamily(acct: Session, body: { session: string; drop: string }, f: typeof fetch = fetch): Promise<{ ok: true; name: string } | Fail> {
  const [prof, rowsAll] = await Promise.all([profileOf(acct, f), myRows(acct, f)]);
  if (prof === "down" || !rowsAll) return fail("generic");
  if (!prof) return fail("signin");
  const rows = liveRows(rowsAll, body.session);
  const row = rows.find((r) => r.id === body.drop);
  if (!row || rows.length < 2) return fail("gone");
  if (row.id === holderOf(rows, S(prof.name))) return fail("invalid");
  const r = await rpcCall<boolean>("customer_booking_update", { ...args(acct), p_entry_id: row.id, p_patch: { status: "cancelled", assigned_bike_id: null } }, f);
  if (!wrote(r)) return fail(ended(r) ? "signin" : "generic");
  await moveStock(acct, stockBack([row]), f);
  return { ok: true, name: row.name };
}

// ── Add-ons ────────────────────────────────────────────────────────────────────────────────────────

/** One step of a row's add-ons (_entryAddonMutate): the whole list written through customer_booking_update, then the
 *  stock moved by one (a waitlisted row holds none). */
export async function addonChange(acct: Session, body: { booking: string; item: string; delta: 1 | -1 }, f: typeof fetch = fetch): Promise<{ ok: true; lines: RawAddon[] } | Fail> {
  const rowsAll = await myRows(acct, f);
  if (!rowsAll) return fail("generic");
  const raw = rowsAll.find((r) => S(r.id) === body.booking);
  const status = S(raw?.status);
  if (!raw || !["waiting", "waitlist", "active"].includes(status)) return (await profileOf(acct, f)) ? fail("gone") : fail("signin");
  const sid = S(raw.session_id) || S(raw.session_date).slice(0, 10);
  const [sr, inv] = await Promise.all([sessionRow(acct, sid, f), inventory([body.item], f)]);
  if (!sr) return fail("generic");
  const now = nowRiyadh();
  const s = sessOf(sr, now.slice(0, 10), now);
  if (!s || s.free || s.approval) return fail("off");
  // nothing more is sold on a ride that is over (a row still 'waiting' on it took stock and grew its bill); a line may
  // still come off
  if (body.delta > 0 && s.ended) return fail("closed");
  const it = inv.get(body.item);
  const row = { paid: raw.paid === true, payMethod: S(raw.pay_method) || null, price: N(raw.price) ?? 0, promo: S(raw.promo_code) || null };
  const step = addonStep(rawAddons(raw.addons), body.item, body.delta, {
    item: it ? { price: N(it.price) ?? 0, qty: Math.floor(N(it.qty) ?? 0) } : null, sold: s.addons.includes(body.item), row, active: status === "active",
  });
  if ("error" in step) return fail(step.error);
  const w = await rpcCall<boolean>("customer_booking_update", { ...args(acct), p_entry_id: body.booking, p_patch: { addons: JSON.stringify(step.lines) } }, f);
  if (!wrote(w)) return fail(ended(w) ? "signin" : w.error ? "generic" : body.delta > 0 ? "paid" : "generic");
  // a waitlisted row holds no stock: its add-ons are taken when it gets a place. A unit taken off gives its stock back
  // whatever the inventory read said (the server works it out from the row; a read that failed kept it short)
  if ((it || body.delta < 0) && status !== "waitlist") await moveStock(acct, [{ id: body.item, delta: -body.delta }], f);
  return { ok: true, lines: step.lines };
}

// ── Reschedule ─────────────────────────────────────────────────────────────────────────────────────

/** A session the booking may move to, as the dialog lists it: its day and time in the page's language, and whether it
 *  has room for every rider (the same yardstick as booking: spotsLeft). */
export type MoveTarget = { id: string; day: string; time: string; full: boolean };

async function moveContext(acct: Session, from: string, f: typeof fetch, ids?: string[]) {
  const [prof, rowsAll] = await Promise.all([profileOf(acct, f), myRows(acct, f)]);
  if (prof === "down" || !rowsAll) return fail("generic");
  if (!prof) return fail("signin");
  // the riders ticked in "Who can't come?" alone, when it names them (2026-12-25)
  const moving = liveRows(rowsAll, from).filter((r) => !ids || ids.includes(r.id));
  if (!moving.length || (ids && moving.length < ids.length)) return fail("gone");
  return { prof, rowsAll, moving };
}

/** The places the moving riders take on a target (customer_booking_update's count): a rider on their own bike takes
 *  none, except on the Petromin night. */
const needPlaces = (moving: readonly { type: string }[], kind: string) => moving.filter((r) => r.type !== "Own" || kind === "petromin").length;

/** Whether a bike type the moving riders hold has fewer places left on a target than riders on it, each rider of it
 *  counted (rescheduleBooking's _capLeft check; the database's _type_full_guard refuses such a rider alone: TYPE_FULL).
 *  A type the target does not count, and an own bike, are never short. */
export function typeShort(moving: readonly { type: string }[], left: Record<string, number>): boolean {
  const n: Record<string, number> = {};
  return moving.some((r) => r.type !== "Own" && left[r.type] != null && (n[r.type] = (n[r.type] ?? 0) + 1) > left[r.type]);
}

/** The sessions the booking may move to (showRescheduleModal), soonest first. */
export async function moveTargets(acct: Session, from: string, locale: string, words: { gather: string; start: string }, f: typeof fetch = fetch, ids?: string[]): Promise<{ ok: true; targets: MoveTarget[] } | Fail> {
  const c = await moveContext(acct, from, f, ids);
  if ("ok" in c) return c;
  const now = nowRiyadh(), nowMs = Date.now();
  // the account's own tag-gated dates too (the Triathlon Youth Session, lib/tyouth.ts): a holder's booking moves between them
  const [fromRow, pub, tagged, content] = await Promise.all([sessionRow(acct, from, f), loadRides(f), taggedRides(acct, f), loadSiteContent()]);
  const rides = withTagged(pub, tagged);
  if (!fromRow) return fail("generic");
  const fs = liveSession(fromRow, "0000-00-00");
  // the National Day ride is never moved, in or out; nor a ride staff approve
  // a booking without a bike (the pool, the workshop, an event) is never offered a bike night: its rows hold no bike type
  if (!fs || fs.kind === "snd96" || fs.approval || !needsBike(fs)) return { ok: true, targets: [] };
  const w = siteBookingWindow(content);
  const gender = sessionGender(c.prof.gender);
  const list = upcoming(rides?.sessions ?? [], now);
  const anyMf = list.some((s) => s.publicAt && Date.parse(s.publicAt) > nowMs);
  const member = anyMf ? (await rpcCall<boolean>("community_member", args(acct), f)).data === true : false;
  // a night staff marked Full is listed too: the rider is asked before they would be on its waitlist (2026-12-30)
  const targets = list.filter((s: RideSession) => rsTarget({ ...s, approval: !!s.approval }, from, {
    ended: sessionEnded(s.date, s.times, now), notOpen: notOpenYet(s.date, w, now, s.kind), mfHeld: mfHeld(s, member, nowMs),
    genderOk: genderOk(s, gender), community: s.kind !== "jcc", wait: true,
  }));
  // a date where a rider's bike type has no place left is full for this booking too (moveBooking refuses it: type_full)
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const tyFull = new Set<string>();
  if (url && key) await Promise.all(targets.filter((s) => s.typePlaces && !(s.left != null && s.left < needPlaces(c.moving, s.kind))).map(async (s) => {
    const ty = await typeCounts(f, url, key, s.id, s.kind === "petromin");
    if (ty && typeShort(c.moving, typeLeftOf(s, ty))) tyFull.add(s.id);
  }));
  return {
    ok: true,
    targets: targets.map((s) => ({
      id: s.id, day: fmtDayDate(s.date, locale), time: timesText(s.times, s.gather, (x) => fmtClock(x, locale), words),
      full: s.full || (s.left != null && s.left < needPlaces(c.moving, s.kind)) || tyFull.has(s.id),
    })),
  };
}

/** Moves the whole booking (rescheduleBooking): the checks the app makes before anything moves (the place, a type closed
 *  there, room for every rider, a paid booking onto another fare), then each rider through customer_booking_update, then
 *  the add-on stock follows where each rider landed (a rider who came off the waitlist takes theirs, one who went onto it
 *  gives theirs back). The server refuses rider by rider: the riders who moved are said ("only {0} of {1} moved"). */
export async function moveBooking(acct: Session, body: { from: string; to: string; ids?: string[]; agreed?: Agreed }, f: typeof fetch = fetch): Promise<{ ok: true; waitlisted: boolean } | Fail> {
  const c = await moveContext(acct, body.from, f, body.ids);
  if ("ok" in c) return c;
  const now = nowRiyadh(), nowMs = Date.now();
  const [fromRow, toRow, content] = await Promise.all([sessionRow(acct, body.from, f), sessionRow(acct, body.to, f), loadSiteContent()]);
  if (!fromRow) return fail("generic");
  const fs = liveSession(fromRow, "0000-00-00");
  const ts = toRow ? liveSession(toRow, "0000-00-00") : null;
  if (!fs || fs.kind === "snd96" || fs.approval || !needsBike(fs)) return fail("invalid");
  if (paidOver(c.moving, sessionEnded(fs.date, slotTimes(fromRow.bike_slots), now))) return fail("over");
  if (!ts || !toRow) return fail("closed");
  const w = siteBookingWindow(content);
  const pub = S(toRow.public_at);
  const member = pub && Date.parse(pub) > nowMs ? (await rpcCall<boolean>("community_member", args(acct), f)).data === true : false;
  if (notOpenYet(ts.date, w, now, ts.kind)) return fail("not_open");
  if (mfHeld({ publicAt: pub || null }, member, nowMs)) return fail("members_first", { detail: pub });
  // open, or Full with its waitlist (a move onto that one is asked about first); any other state takes no move
  if (toRow.status !== "open" && toRow.status !== "full") return fail("closed");
  const target = (wait: boolean) => rsTarget({ id: ts.id, kind: ts.kind, full: ts.full || toRow.status === "full", approval: ts.approval, date: ts.date }, body.from, {
    ended: sessionEnded(ts.date, slotTimes(toRow.bike_slots), now), notOpen: false, mfHeld: false, genderOk: genderOk(ts, sessionGender(c.prof.gender)), community: ts.community, wait,
  });
  if (!target(true)) return fail("closed");
  // a type closed on that date is said before anything moves: the server refuses only the rider on it, which would leave
  // a party split across two dates
  const closed = closedOf(toRow);
  if (c.moving.some((r) => closed.includes(r.type))) return fail("type_closed");
  // Said first (2026-12-30): the whole party in one write or nobody, kept only when no rider would wait, pay more or lose a
  // locker past what was said yes to; otherwise "confirm" with the facts. The add-on stock follows inside it.
  {
    const x = await changeCall(acct, { session: body.from, to: ts.id, ids: c.moving.map((r) => r.id), apply: true, ...(body.agreed ? { agreed: body.agreed } : {}) }, f);
    if (x === "down") return fail("generic");
    if (x) {
      if (x.applied) return { ok: true, waitlisted: x.facts.rows.some((r) => r.now?.status === "waitlist") };
      if (x.error === "confirm") return fail("confirm", { facts: x.facts });
      if (x.error === "signin") return fail("signin");
      if (x.error === "gone" || x.error === "changed") return fail("gone");
      if (x.error === "closed") return fail("closed");
      if (x.db) { const why = moveRefusal(x.db); return fail(why, why === "cap" ? { detail: capNumber(x.db) } : why === "members_first" ? { detail: pub } : {}); }
      return fail("generic");
    }
  }
  // a database without that function: a full night takes no move, and each rider goes through the door one by one, as before
  if (!target(false)) return fail("closed");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // ... and so is a type whose own places there are all taken, each rider of it counted (the app's rescheduleBooking):
  // the server refuses TYPE_FULL rider by rider, after the riders before were moved
  if (url && key && ts.typePlaces && !ts.full) {
    const ty = await typeCounts(f, url, key, ts.id, ts.kind === "petromin");
    if (ty && typeShort(c.moving, typeLeftOf(ts, ty))) return fail("type_full");
  }
  // room for every rider, as a booking counts it (an own bike takes no place)
  const taken = url && key ? await placesTaken(f, url, key, ts.id, ts.kind === "petromin") : null;
  if (taken != null && (Number(toRow.capacity) || 12) - taken < needPlaces(c.moving, ts.kind)) return fail("no_room");
  // a paid booking keeps what it paid: onto a ride with another fare for its type it is the desk's (PAID_MOVE)
  const fares = await loadFares(f);
  const fareOn = (s: LiveSession, type: string) => (s.free ? 0 : s.seat != null ? s.seat : type === "Own" ? 0 : fares.price[type] ?? fares.price.Any ?? 0);
  if (c.moving.some((r) => r.paid && (r.price > 0 || !!r.promo) && fareOn(fs, r.type) !== fareOn(ts, r.type))) return fail("paid_move");
  // one rider after another, in their order, so the numbers there follow the booking's
  const res: RpcAnswer<boolean>[] = [];
  for (const r of c.moving) res.push(await rpcCall<boolean>("customer_booking_update", { ...args(acct), p_entry_id: r.id, p_patch: { session_id: ts.id, session_day: ts.day, session_date: ts.date, status: "waiting" } }, f));
  const after = await myRows(acct, f);
  const now2 = new Map((after ?? []).map((r) => [S(r.id), r]));
  const items: { id: string; delta: number }[] = [];
  let anyWl = false;
  for (const [i, m] of c.moving.entries()) {
    if (!wrote(res[i])) continue;
    const st = S(now2.get(m.id)?.status);
    if (st === "waitlist") anyWl = true;
    const sign = m.status === "waitlist" && st === "waiting" ? -1 : m.status === "waiting" && st === "waitlist" ? 1 : 0;
    if (sign) for (const a of m.addons) items.push({ id: a.id, delta: sign * a.qty });
  }
  await moveStock(acct, items, f);
  const bad = res.findIndex((r) => !wrote(r));
  if (bad >= 0) {
    const r = res[bad];
    const moved = res.filter(wrote).length;
    const why: MoveRefusal = r.error ? moveRefusal(r.error) : "generic";
    return fail(r.error && ended(r) ? "signin" : why === "no_room" ? "no_room" : why, { moved, of: c.moving.length, ...(why === "cap" ? { detail: capNumber(r.error) } : {}) });
  }
  return { ok: true, waitlisted: anyWl };
}

// ── The waitlist, and a booking back (2026-12-25) ──────────────────────────────────────────────────

/** A waiting rider takes another bike type that has a place (the booking app's _wtTakeGo): the row's type, its size by the
 *  chart and its fare are written, which gives it the place; the database's own word on where it stands is read after. Still
 *  on the waitlist: somebody was quicker, and the row goes back to the bike it waits for and the others it would take. */
export async function takeType(acct: Session, body: { booking: string; type: string }, f: typeof fetch = fetch): Promise<{ ok: true } | Fail> {
  const rowsAll = await myRows(acct, f);
  if (!rowsAll) return fail("generic");
  const raw = rowsAll.find((r) => S(r.id) === body.booking), row = raw ? manageRow(raw) : null;
  if (!raw || !row) return (await profileOf(acct, f)) ? fail("gone") : fail("signin");
  if (row.status !== "waitlist") return fail("gone");
  const now = nowRiyadh(), sr = await sessionRow(acct, row.sessionId, f), s = sr ? sessOf(sr, now.slice(0, 10), now) : null;
  if (!s) return fail("generic");
  if (!s.live) return fail("closed");
  if (s.closed.includes(body.type)) return fail("type_full");
  const fares = await loadFares(f), price = s.free ? 0 : s.seat != null ? s.seat : fares.price[body.type];
  if (price == null) return fail("generic");
  const write = (patch: Row) => rpcCall<boolean>("customer_booking_update", { ...args(acct), p_entry_id: row.id, p_patch: patch }, f);
  const w = await write({ type_preference: body.type, size: row.height ? sizeFor(row.height, body.type) : "", price });
  if (!wrote(w)) {
    if (w.error) return fail(ended(w) ? "signin" : editRefusal(refusalOf(w.error)));
    return fail(row.paid ? "paid_type" : "generic");
  }
  const after = await myRows(acct, f), st = S(after?.find((r) => S(r.id) === row.id)?.status);
  if (!after) return fail("generic");
  if (st === "waitlist") {
    const back = await write({ type_preference: row.type, size: row.size, price: row.price });
    const also = raw.wl_also;
    if (wrote(back) && also && typeof also === "object") await rpcCall<unknown>("booking_wl_also", { ...args(acct), p_entry_id: row.id, p_also: also }, f);
    return fail("type_full");
  }
  if (st === "waiting") {
    await moveStock(acct, row.addons.map((a) => ({ id: a.id, delta: -a.qty })), f);
    await rpcCall<unknown>("customer_wl_told", { ...args(acct), p_entry_ids: [row.id], p_coming: true }, f); // taken by the rider: not asked about again
  }
  return { ok: true };
}

/** Book again on a booking the rider cancelled (the booking app's _cxCan, _cxBack): the rows of that cancel, one after the
 *  other, since the database counts the places. Each comes back with a place or on the waitlist, as it has room. */
export async function restoreBooking(acct: Session, body: { ids: string[] }, f: typeof fetch = fetch): Promise<{ ok: true; waitlisted: boolean } | Fail> {
  const now = nowRiyadh(), [rowsAll, content] = await Promise.all([myRows(acct, f), loadSiteContent()]);
  if (!rowsAll) return fail("generic");
  const g = cancelledGroups(rowsAll, now.slice(0, 10)).find((x) => body.ids.every((id) => x.back?.includes(id)));
  if (!g) return rowsAll.length || (await profileOf(acct, f)) ? fail("gone") : fail("signin");
  const sr = await sessionRow(acct, g.sessionId, f), s = sr ? sessOf(sr, now.slice(0, 10), now) : null;
  if (!s) return fail("generic");
  if (!s.live || NOT_BACK.has(s.kind)) return fail("closed");
  if (notOpenYet(s.date, siteBookingWindow(content), now, s.kind)) return fail("not_open");
  const res: RpcAnswer<boolean>[] = [];
  for (const id of body.ids) res.push(await rpcCall<boolean>("customer_booking_update", { ...args(acct), p_entry_id: id, p_patch: { status: "waiting" } }, f));
  const after = new Map(((await myRows(acct, f)) ?? []).map((r) => [S(r.id), r]));
  const back = body.ids.filter((_, i) => wrote(res[i]));
  // the add-ons of the rows that hold a place again are taken from stock, as a first booking's are
  await moveStock(acct, back.flatMap((id) => (S(after.get(id)?.status) === "waiting" ? rawAddons(after.get(id)?.addons).map((a) => ({ id: a.id, delta: -a.qty })) : [])), f);
  const bad = res.find((r) => !wrote(r));
  if (bad) return fail(ended(bad) ? "signin" : bad.error ? editRefusal(refusalOf(bad.error)) : "generic", back.length ? { moved: back.length, of: body.ids.length } : {});
  return { ok: true, waitlisted: back.some((id) => S(after.get(id)?.status) === "waitlist") };
}

// ── Lockers ────────────────────────────────────────────────────────────────────────────────────────

const lkFail = (e: { status: number; error: { code?: string; message?: string } | null }): Fail => {
  if (ended(e)) return fail("signin");
  const r = lkRefusal(e.error);
  return fail(r === "full" ? "lk_full" : r === "taken" ? "lk_taken" : r === "ended" ? "lk_ended" : r === "not_open" ? "lk_not_open" : "generic");
};

/** The locker actions (the booking app's review cabinet, _lkAfterBook, the ticket's Change and Remove): the evening's
 *  cabinet and what the session offers; a reservation on bookings (a door someone took in the last moments is reserved
 *  again with none picked, and the database holds a free one: `swap`); a change of a rental's time or door; a removal. */
export async function lockerAction(acct: Session, b: LockerBody, f: typeof fetch = fetch): Promise<Row & { ok: boolean }> {
  if (b.action === "board") {
    const [o, bd] = await Promise.all([rpcCall<unknown>("customer_locker_offer", { p_session: b.session }, f), rpcCall<unknown>("locker_board", { p_day: b.day }, f)]);
    if (o.status === 0 && bd.status === 0) return fail("generic");
    const offer: LkOffer | null = lkOffer(o.data), board: LkBoard | null = lkBoard(bd.data);
    return { ok: true, offer, board };
  }
  if (b.action === "reserve") {
    const call = (codes: string[] | null) => rpcCall<Row>(...builtCall("customer_locker_reserve", { ...args(acct), p_booking_ids: b.ids, p_period: b.period, ...(codes ? { p_codes: codes } : {}) }), f);
    let r = await call(b.codes);
    let swap = false;
    if (r.error && b.codes && /LOCKER_TAKEN|LOCKER_OUT/.test(`${r.error.message ?? ""}`)) { swap = true; r = await call(null); }
    if (r.error || !r.data) return lkFail(r);
    const got = Array.isArray(r.data.lockers) ? (r.data.lockers as Row[]).map((x) => ({ bookingId: S(x?.booking_id), code: S(x?.code) })).filter((x) => x.bookingId) : [];
    return { ok: true, swap, lockers: got };
  }
  if (b.action === "change") {
    const r = await rpcCall<Row>("customer_locker_change", { ...args(acct), p_rental: b.rental, p_period: b.period, p_code: b.code }, f);
    if (r.error || !r.data) return lkFail(r);
    return { ok: true, code: S(r.data.code), period: S(r.data.period) };
  }
  const r = await rpcCall<Row>("customer_locker_cancel", { ...args(acct), p_booking_ids: b.ids }, f);
  if (r.error || !r.data) return lkFail(r);
  return { ok: true };
}

// ── The routes' door ───────────────────────────────────────────────────────────────────────────────

/** The answer's HTTP status: a sign-in that ended 401, another site 403, a body it cannot read 400, too many calls 429,
 *  no answer 502, and every refusal of the booking's own 409. */
const STATUS: Partial<Record<ManageError, number>> = { signin: 401, origin: 403, invalid: 400, busy: 429, generic: 502 };
export const manageJson = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });
export const manageAnswer = (r: { ok: boolean; error?: ManageError } & Row) => manageJson(r, r.ok ? 200 : STATUS[r.error as ManageError] ?? 409);
/** Only this site's own pages, with the account cookie (never an id or token from the body), at most the account saves'
 *  pace (lib/rate-limit.ts): the signed-in session, or the answer that refuses the call. And the body, read once. */
export async function manageGate(req: Request): Promise<{ acct: Session; body: unknown } | Response> {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return manageJson({ ok: false, error: "origin" }, 403);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return manageJson({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "account-save", undefined, acct.id))) return manageJson({ ok: false, error: "busy" }, 429);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  return { acct, body };
}
