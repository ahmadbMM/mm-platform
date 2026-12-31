// A stand-in for the database the booking steps on /experiences talk to (tests-booking/, playwright.booking.config.ts), in
// memory: the sessions ahead (a circuit night that sells add-ons, a Saturday Social Ride for members, a men-only pool session,
// yoga, a Farm House Night, a ticketed event on two dates, the first closed as fully booked), the bike prices, two add-ons, and one signed-in rider, "Sara Khalid" (id
// c-test, any token), with no booking yet. customer_create_booking keeps what it is given and answers as the database does:
// a place on an open session, the waitlist on a full one, or the refusal the scene asks for (POST /__scene {refuse:
// "TYPE_FULL"}), and a bike type's own places all taken (POST /__scene {fullTypes: ["Road"]}; on some dates alone with {fullOn: [ids]}). The browser's own calls (promo_lookup, reserve_funnel_add) are answered too, with CORS. Test-only routes
// (POST /__reset, POST /__scene, GET /__state) set and read the scene; they are not part of any real API. Nothing here
// reaches a real database.
// For the rebuilt booking steps (tests-booking/xp-book.spec.ts): the riders an account keeps - customer_riders_list,
// customer_rider_save and customer_rider_remove, as the database answers them (a list, one object, a boolean; a scene
// may seed them with {riders: [...]} or take the three functions away with {ridersOff: true}, as on a database that
// does not have them yet); the note for the booth (booking_note_set); and an account made or signed in from inside the
// steps - customer_exists, customer_signup (the stub's one rider becomes the new account: no booking, not a member),
// customer_consents, customer_set_emergency(2), and customer_login (any identifier with the password "ride-safe-2026").
// A scene may add sessions of its own ({extra: [{id, n, ...columns}]}, n days from today, on the circuit night's columns): one
// today for the booked screen, a past one for the last booking's riders. booking_wl_also keeps the other bikes a waiting rider
// would take; {alsoOff: true} is a database without it. {plus: true} is a database with the ticket's enhancements of 2026-12-25
// (tests-booking/xp-ticket.spec.ts): the columns my_bookings gained and the functions behind them, with {offers: {id: token}},
// {news: [...]} and one place written up ("p1"); without it each of them is absent, as before the migrations.
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const PORT = Number(process.env.STUB_PORT || 8796);
const pad = (n) => String(n).padStart(2, "0");
const ksa = () => new Date(Date.now() + 3 * 3600e3);
const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const day = (n) => { const d = ksa(); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const wd = (s) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(`${s}T12:00:00Z`).getUTCDay()];

const base = { required_tag_id: null, title: null, meet_url: null, location: null, breakfast_name: null, breakfast_name_ar: null, reveal_at: null, vl: null, gender_only: null, closed_types: [], title_ar: null,
  out_bikes: null, hide_queue: true, cancelled_at: null, draft: false, opens_at: null, spots: null, public_at: null, description: null, price: null, route_slug: null, addons: "[]" };
const SESSIONS = () => [
  { ...base, id: "t-jcc", session_date: day(3), day: wd(day(3)), status: "open", ride_kind: null, event_kind: "regular", bike_slots: JSON.stringify({ _time: "20:00-22:00", Road: 10, Hybrid: 12, Mountain: 8, Kids: 4, "Road Carbon": 2 }), open_to_all: true, paid_ride: true, capacity: 40, needs_approval: false, addons: JSON.stringify(["inv-gel", "inv-water"]) },
  { ...base, id: "t-sat", session_date: day(2), day: wd(day(2)), status: "open", ride_kind: "saturday", event_kind: "community", bike_slots: JSON.stringify({ _time: "06:00-06:30" }), open_to_all: false, paid_ride: false, capacity: 200, needs_approval: true, hide_queue: false },
  { ...base, id: "t-swim", session_date: day(4), day: wd(day(4)), status: "open", ride_kind: "swim", event_kind: "community", bike_slots: JSON.stringify({ _time: "19:00-20:00", _pt: { coach: 1, nophoto: 1 } }), open_to_all: true, paid_ride: false, capacity: 20, needs_approval: true, gender_only: "male" },
  { ...base, id: "t-yg", session_date: day(5), day: wd(day(5)), status: "open", ride_kind: "yoga", event_kind: "community", bike_slots: JSON.stringify({ _time: "17:00-18:00", _pl: "p1", _more: { br: ["water", "mat"] } }), open_to_all: true, paid_ride: false, capacity: 15, needs_approval: false },
  { ...base, id: "t-fh", session_date: day(6), day: wd(day(6)), status: "open", ride_kind: "farm", event_kind: "community", bike_slots: JSON.stringify({ _time: "18:00-19:00" }), open_to_all: false, paid_ride: false, capacity: 130, needs_approval: true },
  // a ticketed event twice (the rebuilt Experiences' list, tests-booking/xp-list.spec.ts): the first closed as fully booked,
  // the next with places, paid per person and featured by staff's switch
  { ...base, id: "t-ev1", session_date: day(8), day: wd(day(8)), status: "closed", ride_kind: "event", event_kind: "community", title: "Community Supper", title_ar: "عشاء المجتمع", bike_slots: JSON.stringify({ _time: "19:00-21:00", _fbk: 1 }), open_to_all: true, paid_ride: true, price: 130, capacity: 30, needs_approval: false },
  // the kinds with questions of their own (tests-booking/xp-kinds.spec.ts), each on its own day after every date above so
  // the lists the other specs read keep their order, and none featured (_feat 0): a Petromin night (its tag holders'
  // alone, so listed to nobody else), the DEFE 5KM Run and Run for Her (members, free), the KAUST Triathlon (members; a
  // place in the group is free), Victory Lap (150 an athlete) and Arena Heros (140 an athlete, open to everyone). The Blood
  // Donation event has no date here: with none, its kind is not found, which xp-foundation.spec.ts checks
  { ...base, id: "t-pm", session_date: day(10), day: wd(day(10)), status: "open", ride_kind: "petromin", event_kind: "community", bike_slots: JSON.stringify({ _time: "20:00-22:00", _feat: 0, Road: 10, Hybrid: 10, "Road Carbon": 2, _inv: "https://stubdb.supabase.co/storage/v1/object/public/photos/p/pminv-test.jpg" }), open_to_all: false, paid_ride: true, capacity: 40, needs_approval: false },
  { ...base, id: "t-df", session_date: day(11), day: wd(day(11)), status: "open", ride_kind: "defe5k", event_kind: "community", bike_slots: JSON.stringify({ _time: "19:00-20:00", _feat: 0 }), open_to_all: false, paid_ride: false, capacity: 100, needs_approval: false },
  { ...base, id: "t-rh", session_date: day(12), day: wd(day(12)), status: "open", ride_kind: "runher", event_kind: "community", bike_slots: JSON.stringify({ _time: "06:00-06:30", _feat: 0 }), open_to_all: false, paid_ride: false, capacity: 80, needs_approval: false, location: "JYC" },
  { ...base, id: "t-kt", session_date: day(13), day: wd(day(13)), status: "open", ride_kind: "ktri", event_kind: "community", bike_slots: JSON.stringify({ _time: "06:00-10:00", _feat: 0 }), open_to_all: false, paid_ride: false, capacity: 50, needs_approval: false },
  { ...base, id: "t-vl", session_date: day(14), day: wd(day(14)), status: "open", ride_kind: "vlap", event_kind: "community", bike_slots: JSON.stringify({ _time: "16:00-22:00", _feat: 0 }), open_to_all: false, paid_ride: true, price: 150, capacity: 500, needs_approval: false },
  { ...base, id: `${day(15)}-ah`, session_date: day(15), day: wd(day(15)), status: "open", ride_kind: "arena", event_kind: "community", bike_slots: JSON.stringify({ _time: "06:00-20:00", _feat: 0 }), open_to_all: true, paid_ride: true, price: 140, capacity: 200, needs_approval: false, location: "Gymnation, Tahlia Street", vl: { pair: false } },
  // the Riyadh Marathon Build Up Race (tests-booking/buildup-home.spec.ts): community members' eyes alone, featured as made, its
  // breakfast stop held (reveal_at infinity) so the place comes blank; its own card on Home and on the Experiences home, whose
  // lists leave it out (a member's ?view=list and calendar have it)
  { ...base, id: `${day(16)}-rm`, session_date: day(16), day: wd(day(16)), status: "open", ride_kind: "rm10k", event_kind: "community", bike_slots: JSON.stringify({ _time: "05:30 - 06:00" }), open_to_all: false, paid_ride: false, capacity: 200, needs_approval: false, meet_url: "https://maps.app.goo.gl/csxRZ45CaBJQ7X1a9", reveal_at: "infinity" },
  { ...base, id: "t-ev2", session_date: day(9), day: wd(day(9)), status: "open", ride_kind: "event", event_kind: "community", title: "Community Supper", title_ar: "عشاء المجتمع", bike_slots: JSON.stringify({ _time: "19:00-21:00", _feat: 1 }), open_to_all: true, paid_ride: true, price: 130, capacity: 30, needs_approval: false },
];
const PRICES = [{ type: "Road", price: 75 }, { type: "Hybrid", price: 57.5 }, { type: "Mountain", price: 57.5 }, { type: "Kids", price: 57.5 }, { type: "Any", price: 57.5 }, { type: "Road Carbon", price: 250 }];
const INVENTORY = [
  { id: "inv-gel", name: "Energy Gel", brand: "MicroMobility", photo: null, price: 8, qty: 30, category: "EnergyGels", nutrition: true, flavour: null, volume_ml: null },
  { id: "inv-water", name: "Water", brand: "", photo: null, price: 3, qty: 50, category: "Drinks", nutrition: false, flavour: null, volume_ml: 500 },
];

function fresh() {
  return {
    profile: { id: "c-test", name: "Sara Khalid", email: "sara@example.com", phone: "+966500000001", height: 168, type_preference: "Hybrid", birth_date: "1994-03-02",
      country: "Saudi Arabia", city: "Jeddah", nationality: "Saudi Arabia", gender: "female", hidden_types: null, default_pay: null },
    member: true, petromin: false, fix: [], refuse: null, full: [], fullTypes: [], fullOn: [], lockers: [],
    survey: null, // "new", "partial" or "done": the featured survey's card, for every visitor (survey_public, customer_survey_mine)
    riders: [], ridersOff: false, emergency: null, consents: null,
    // KAUST Triathlon relay teams of the date, by code: { race, taken: "swim,run", n, mates: [{ first, legs }] }
    teams: {},
    bookings: [], extra: [], alsoOff: false, plus: false, offers: {}, news: [], links: {},
    writes: [],
    seq: 1,
  };
}
let st = fresh();
/** Whether the scene says a bike type's places are all taken on a date. */
const fullAt = (id, ty) => st.fullTypes.includes(ty) && (!st.fullOn.length || st.fullOn.includes(id));
/** A date as it was before the enhancements: no place written up, no ticks. */
const bare = (s) => { const b = JSON.parse(s.bike_slots || "{}"); if (!b._pl && !b._pt && !b._more?.br) return s; delete b._pl; delete b._pt; delete b._more; return { ...s, bike_slots: JSON.stringify(b) }; };
const sessions = () => [...SESSIONS(), ...st.extra.map(({ n, ...x }) => ({ ...SESSIONS()[0], session_date: day(n), day: wd(day(n)), ...x }))].map((s) => (st.full.includes(s.id) ? { ...s, status: "full" } : s)).map((s) => (st.plus ? s : bare(s)));

const PLUS_ROW = { promoted_at: null, wl_told_at: null, here_at: null, here_ok: null, come_time: null, bike_problem: null, coming_at: null };
const READS = {
  customer_profile: () => [st.profile],
  customer_pwd_state: () => false,
  customer_token_ok: () => true,
  customer_seen: () => null,
  my_bookings: () => (st.alsoOff ? st.bookings : st.bookings.map((b) => ({ wl_also: null, ...(st.plus ? PLUS_ROW : {}), ...b }))),
  community_member: () => st.member,
  petromin_member: () => st.petromin,
  vlap_member: () => false,
  saturday_link_only: () => false,
  customer_fix_fields: () => st.fix,
  customer_emergency: () => [st.emergency
    ? { emergency_name: st.emergency.name, emergency_phone: st.emergency.phone, emergency_relation: st.emergency.relation }
    : { emergency_name: "Ali Saleh", emergency_phone: "+966500000002", emergency_relation: "sibling" }],
  customer_about: () => [{ profession: null, workplace: null, heard_from: null, sign_in: "password" }],
  customer_sport: () => [{ competes: false, federations: [], other: null, asked: true }],
  customer_vl_teams: () => [],
  // a relay racer's teams (rentals 20261201170000): the code, their legs, and each teammate's first name and legs
  customer_tri_teams: () => st.bookings.filter((b) => b.tri_team).map((b) => ({ entry_id: b.id, team: b.tri_team, legs: b.tri_legs, mates: st.teams[b.tri_team]?.mates ?? [] })),
  customer_blood_rewards: () => [],
  // one featured survey, while the scene says how far this account is in it (POST /__scene {survey: "new"})
  survey_public: () => (st.survey ? { id: 7, title: { en: "Rider survey 2026", ar: "استبيان الدرّاجين 2026" }, card: null, pop: null, est_min: 3, est_member: 3, est_other: 3, n_member: 9, n_other: 9,
    closes_at: null, audience: "all", split: false, popup: false, pop_again_days: 0, pop_when: "home", signed_out: true, card_after: true, accent: null } : null),
  customer_survey_mine: () => (st.survey ? { ok: true, id: 7, state: st.survey, eligible: true, version: "other", allow_edit: false, closed: false, pop_n: 0, pop_at: null } : { ok: true, id: null }),
  // lockers on the circuit night (the review's picker, components/booking/LockerPick.tsx): 6-8 PM, 9-11 PM or both
  customer_locker_offer: (a) => (a.p_session === "t-jcc"
    ? { kind: "jcc", one: 10, both: 15, left: { early: 16, late: 15, both: 15, pm: 15 }, ended: { early: false, late: false, both: false, pm: false } } : { kind: "" }),
  locker_board: () => ({
    day: day(3), kind: "jcc", one: 10, both: 15,
    units: Array.from({ length: 18 }, (_, i) => ({ code: String(i + 1), out: i === 8 })).filter((u) => u.code !== "14"),
    taken: { e: ["3"], l: ["3"] },
  }),
  customer_lockers: () => st.lockers,
  customer_exists: () => false,
  customer_login: (a) => (a.p_pwd === "ride-safe-2026" ? [{ id: st.profile.id, name: st.profile.name, email: st.profile.email, session_token: "a1b2c3d4e5f6a7b8c9d0" }] : []),
  promo_lookup: (a) => (String(a.p_code).toUpperCase() === "SAVE10" ? { ok: true, code: "SAVE10", kind: "pct", value: 10, applies_to: null } : { ok: false, reason: "invalid" }),
  reserve_funnel_add: () => null,
  list_sessions: (_a, q) => {
    const s = decodeURIComponent(q);
    const ids = /id=in\.\(([^)]*)\)/.exec(s)?.[1]?.split(",") ?? (/id=eq\.([A-Za-z0-9_-]+)/.exec(s)?.[1] ? [/id=eq\.([A-Za-z0-9_-]+)/.exec(s)[1]] : null);
    const from = /session_date=gte\.([\d-]+)/.exec(s)?.[1] ?? "", to = /session_date=lt\.([\d-]+)/.exec(s)?.[1] ?? "~";
    return sessions().filter((x) => (!ids || ids.includes(x.id)) && x.session_date >= from && x.session_date < to);
  },
};
const refusal = (code) => ({
  TYPE_FULL: { code: "P0001", message: "TYPE_FULL: Road is full on this ride", details: "Road" },
  MEMBERS_FIRST: { code: "P0001", message: "MEMBERS_FIRST", details: new Date(Date.now() + 2 * 86400e3).toISOString() },
  WAITLIST_FULL: { code: "P0001", message: "WAITLIST_FULL", details: "" },
  PLACE_GONE: { code: "P0001", message: "PLACE_GONE", details: "" },
  GROUP_CAP: { code: "P0001", message: "Up to 2 riders per booking on this ride.", details: "GROUP_CAP" },
}[code] ?? { code: "P0001", message: code, details: "" });
// The rules the database's own triggers hold for the kinds with questions of their own, as their migrations write them
// (rentals 20261018150000 _defe_run_guard, 20261005230000 _run_entry_guard): the refusal, or null.
const P0001 = (message, details) => ({ code: "P0001", message, details });
const words = (v) => String(v ?? "").trim().split(/\s+/).filter(Boolean).length;
function guard(s, e) {
  if (!s) return null;
  const live = st.bookings.filter((b) => b.session_id === s.id && !["cancelled", "removed", "noshow"].includes(b.status));
  // members only, but a Petromin night is its tag holders' too (_community_booking_gate, rentals 20261012180000)
  if (s.event_kind === "community" && s.open_to_all === false && !st.member && !(s.ride_kind === "petromin" && st.petromin)) return P0001("This session is for community members only.", "MEMBERS_ONLY");
  // a Petromin night's party: the account and one guest (_group_ride_cap)
  if (s.ride_kind === "petromin" && live.length >= 2) return P0001("Up to 2 riders per booking on this ride.", "GROUP_CAP");
  if (s.ride_kind === "defe5k") {
    const p = st.profile, em = READS.customer_emergency()[0];
    if (words(p.name) < 2 || !String(p.email ?? "").trim() || !em.emergency_name || !em.emergency_phone || !em.emergency_relation) return P0001("Runner details are missing.", "RUN_DETAILS");
    if (live.length) return P0001("One place per person on this session.", "ONE_PER_SESSION");
  }
  // Run for Her (rentals 20261005230000 _run_entry_guard, 20261006180000): a distance, 18 or over on the day, the
  // details, the agreement to share them, one place
  if (s.ride_kind === "runher") {
    const p = st.profile, em = READS.customer_emergency()[0];
    if (e.run_km !== 3 && e.run_km !== 5) return P0001("Pick 3 km or 5 km.", "RUN_KM");
    const b = /^\d{4}-\d{2}-\d{2}$/.test(String(p.birth_date ?? "")) ? p.birth_date : null;
    if (!b || `${Number(b.slice(0, 4)) + 18}${b.slice(4)}` > s.session_date) return P0001("Runners must be 18 or over.", "RUN_AGE");
    if (words(p.name) < 2 || !String(p.email ?? "").trim() || !em.emergency_name || !em.emergency_phone || !em.emergency_relation) return P0001("Runner details are missing.", "RUN_DETAILS");
    if (e.share_ok !== true) return P0001("Agree to share your details for the race.", "RUN_SHARE");
    if (live.length) return P0001("One place per person on this session.", "ONE_PER_SESSION");
  }
  // the KAUST Triathlon (rentals 20261201170000 _ktri_entry_guard): a visitor is a member, with no bike; one place
  if (s.ride_kind === "ktri") {
    if (e.tri_race === "visitor" && !st.member) return P0001("Visitor places are for community members.", "NOT_MEMBER");
    if (e.tri_race === "visitor" && e.type_preference !== "Own") return P0001("A visitor books no bike.", "VISITOR_NO_BIKE");
    if (live.length) return P0001("One place per person on this session.", "ONE_PER_SESSION");
  }
  return null;
}
/** The columns the database sets or keeps on a kind's row: a DEFE run is 5 km whoever writes it, and its race question
 *  starts unanswered; a Run for Her row is stamped when its runner agreed to share their details. */
function kindCols(s, e) {
  if (s && s.ride_kind === "defe5k") return { run_km: 5, race_reg: null, session_date: s.session_date };
  // a KAUST Triathlon row keeps its race; a team is never set with the booking, and the race question starts unanswered
  if (s && s.ride_kind === "ktri") return { tri_race: e.tri_race ?? null, tri_team: null, tri_legs: null, race_reg: null };
  if (s && s.ride_kind === "runher") return { data_share_at: e.share_ok === true ? new Date().toISOString() : null };
  return {};
}
const WRITES = {
  customer_create_booking: (a) => {
    if (st.refuse) return { status: 400, body: refusal(st.refuse) };
    const out = [];
    for (const e of a.p_entries ?? []) {
      const s = sessions().find((x) => x.id === e.session_id);
      const no = guard(s, e);
      if (no) return { status: 400, body: no };
      const id = `b-${st.seq++}`;
      // a full bike type is its own waitlist (rentals 20261215150000), asked rider by rider: one who asked for a place is refused
      const status = (s && s.status === "full") || fullAt(e.session_id, e.type_preference) ? "waitlist" : "waiting";
      if (status === "waitlist" && e.seat_only === true) return { status: 400, body: refusal("PLACE_GONE") };
      const price = s && s.event_kind === "community" && !s.paid_ride ? 0 : e.type_preference === "Road" ? 75 : e.type_preference === "Road Carbon" ? 250 : e.type_preference === "Own" ? 0 : 57.5;
      const row = { ...e, ...kindCols(s, e), id, customer_id: "c-test", status, queue_num: status === "waitlist" ? 0 : 10 + st.seq, waitlist_num: status === "waitlist" ? st.seq : null, price, paid: false };
      st.bookings.push(row);
      out.push({ id, queue_num: row.queue_num, status, waitlist_num: row.waitlist_num, price });
    }
    return { status: 200, body: out };
  },
  customer_booking_update: (a) => {
    const b = st.bookings.find((x) => x.id === a.p_entry_id);
    if (!b) return { status: 200, body: false };
    const ty = (a.p_patch ?? {}).type_preference;
    Object.assign(b, a.p_patch ?? {});
    // the database gives a waitlisted rider who changes to a type with a place that place at once
    if (b.status === "waitlist" && ty && !st.fullTypes.includes(ty)) Object.assign(b, { status: "waiting", queue_num: 21, promoted_at: new Date().toISOString() });
    return { status: 200, body: true };
  },
  customer_addon_stock: () => ({ status: 200, body: true }),
  customer_locker_reserve: (a) => {
    const codes = a.p_codes || a.p_booking_ids.map((_, i) => String(12 + i));
    const lockers = a.p_booking_ids.map((id, i) => {
      const b = st.bookings.find((x) => x.id === id);
      st.lockers.push({ id: `lk-${st.seq++}`, booking_id: id, day: b ? b.session_date : day(3), period: a.p_period, code: codes[i], name: b ? b.name : "", status: "reserved", price: a.p_period === "both" ? 15 : 10, on_bill: true, pay: null, paid: false });
      return { booking_id: id, code: codes[i] };
    });
    return { status: 200, body: { ok: true, lockers, rows: [] } };
  },
  // the riders an account keeps (rentals xp2-db): one object back, a rider of the same name changed rather than added twice
  customer_rider_save: (a) => {
    if (st.ridersOff) return GONE("customer_rider_save");
    const r = a.p_rider ?? {};
    const name = String(r.name ?? "").replace(/-/g, " ").replace(/\s+/g, " ").trim();
    if (name.length < 2 || name.length > 60) return { status: 400, body: { code: "22023", message: "BAD_INPUT", details: "name" } };
    const h = r.height_cm == null || r.height_cm === "" ? null : Number(r.height_cm);
    if (h !== null && !(Number.isInteger(h) && h >= 100 && h <= 250)) return { status: 400, body: { code: "22023", message: "BAD_INPUT", details: "height" } };
    const same = st.riders.find((x) => (r.id ? x.id === r.id : x.name.toLowerCase() === name.toLowerCase()));
    if (r.id && !same) return { status: 400, body: { code: "P0002", message: "NOT_FOUND", details: "" } };
    if (!same && st.riders.length >= 12) return { status: 400, body: { code: "P0001", message: "RIDERS_FULL", details: "" } };
    const row = same ?? { id: randomUUID() };
    Object.assign(row, { name, height_cm: h, bike_type: r.bike_type || null });
    if (!same) st.riders.push(row);
    return { status: 200, body: row };
  },
  customer_rider_remove: (a) => {
    if (st.ridersOff) return GONE("customer_rider_remove");
    const n = st.riders.length;
    st.riders = st.riders.filter((x) => x.id !== a.p_rider_id);
    return { status: 200, body: st.riders.length < n };
  },
  // the other bikes a waiting rider would take, by type with a frame size (rentals 20261227140000)
  booking_wl_also: (a) => {
    if (st.alsoOff) return GONE("booking_wl_also");
    const b = st.bookings.find((x) => x.id === a.p_entry_id && x.status === "waitlist");
    if (!b) return { status: 200, body: { ok: false, error: "gone" } };
    b.wl_also = a.p_also;
    return { status: 200, body: { ok: true, status: b.status, wl_also: b.wl_also } };
  },
  // the rider's note for the booth, on the booking named (rentals 20261119600300)
  booking_note_set: (a) => {
    const b = st.bookings.find((x) => x.id === a.p_booking);
    if (!b) return { status: 200, body: { ok: false, error: "none" } };
    b.rider_note = String(a.p_note ?? "").trim() || null;
    return { status: 200, body: { ok: true, note: b.rider_note } };
  },
  // an account made inside the booking steps: the stub's one rider becomes it, with no booking and no membership
  customer_signup: (a) => {
    st.profile = { id: a.p_id, name: a.p_name, email: a.p_email, phone: a.p_phone, height: a.p_height, type_preference: a.p_type_preference, birth_date: null,
      country: null, city: null, nationality: null, gender: a.p_gender, hidden_types: null, default_pay: null };
    st.member = false; st.bookings = []; st.riders = [];
    return { status: 200, body: [{ id: a.p_id, session_token: "n1e2w3a4c5c6o7u8n9t0" }] };
  },
  customer_consents: (a) => { st.consents = { privacy: a.p_privacy, news: a.p_ride_news }; return { status: 200, body: true }; },
  customer_set_emergency: (a) => { st.emergency = { name: a.p_name, phone: a.p_phone, relation: a.p_relation }; return { status: 200, body: true }; },
  customer_set_emergency2: () => ({ status: 200, body: true }),
  // the account's own details (the runner step saves what changed, through /api/account/profile)
  customer_update_profile: (a) => {
    Object.assign(st.profile, { name: a.p_name, email: a.p_email, phone: a.p_phone, height: a.p_height, type_preference: a.p_type_preference, birth_date: a.p_birth_date, country: a.p_country, city: a.p_city, nationality: a.p_nationality });
    return { status: 200, body: true };
  },
  // "Have you registered for the race?" on a DEFE run place (rentals 20261018150000)
  customer_set_race_reg: (a) => {
    const b = st.bookings.find((x) => x.id === a.p_entry_id);
    if (!b || !["yes", "no"].includes(a.p_answer)) return { status: 200, body: false };
    b.race_reg = a.p_answer;
    return { status: 200, body: true };
  },
  // the KAUST Triathlon's race on a booked row, and a relay racer's team (rentals 20261122150000, 20261201170000)
  customer_set_tri_race: (a) => {
    const b = st.bookings.find((x) => x.id === a.p_entry_id);
    if (!b || b.tri_race === "visitor") return { status: 200, body: false };
    if (!["oly", "spr", "oly_team", "spr_team", "champs"].includes(a.p_race)) return { status: 400, body: { code: "22023", message: "BAD_INPUT", details: "tri_race" } };
    b.tri_race = a.p_race;
    return { status: 200, body: true };
  },
  customer_tri_team: (a) => {
    const b = st.bookings.find((x) => x.id === a.p_entry_id);
    if (!b) return { status: 400, body: P0001("NOT_FOUND", "") };
    if (!["oly_team", "spr_team"].includes(b.tri_race)) return { status: 400, body: P0001("NOT_RELAY", "") };
    const legs = String(a.p_legs ?? "").split(",").filter(Boolean);
    if (a.p_op === "new") { b.tri_team = "KT-7QX4"; b.tri_legs = legs.join(","); st.teams[b.tri_team] = { race: b.tri_race, taken: b.tri_legs, n: 1, mates: [] }; }
    else if (a.p_op === "join") {
      const code = /^KT-/.test(a.p_code ?? "") ? a.p_code : `KT-${a.p_code}`, team = st.teams[code];
      if (!team) return { status: 400, body: P0001("NO_TEAM", "") };
      if (team.n >= 3) return { status: 400, body: P0001("TEAM_FULL", "") };
      if (legs.some((l) => String(team.taken).split(",").includes(l))) return { status: 400, body: P0001("LEG_TAKEN", "") };
      b.tri_team = code; b.tri_legs = legs.join(","); b.tri_race = team.race;
    }
    return { status: 200, body: { team: b.tri_team, legs: b.tri_legs, race: b.tri_race } };
  },
  customer_set_height: (a) => { st.profile.height = a.p_height; return { status: 200, body: true }; },
  customer_set_birth_nat: (a) => { st.profile.birth_date = a.p_birth_date; st.profile.nationality = a.p_nationality; return { status: 200, body: true }; },
};

// a function this database does not have, as PostgREST says it
const GONE = (fn) => ({ status: 404, body: { code: "PGRST202", message: `Could not find the function public.${fn}` } });
/** One of the functions of 2026-12-25: absent unless the scene has them. `f` answers the booking row, or null when it is not there. */
const plusFn = (fn, f) => (a) => {
  if (!st.plus) return GONE(fn);
  const b = st.bookings.find((x) => x.id === (a.p_entry_id ?? a.p_booking) && x.status !== "cancelled");
  return { status: 200, body: b ? f(b, a) : { ok: false, error: "gone" } };
};
const CODE = (n) => n.toString(16).padStart(48, "0");
Object.assign(WRITES, {
  customer_wl_told: (a) => {
    if (!st.plus) return GONE("customer_wl_told");
    const L = st.bookings.filter((b) => a.p_entry_ids.includes(b.id) && b.status === "waiting");
    for (const b of L) { b.wl_told_at = new Date().toISOString(); if (a.p_coming) b.coming_at = b.wl_told_at; }
    return { status: 200, body: L.length ? { ok: true, n: L.length } : { ok: false, error: "gone" } };
  },
  booking_here: plusFn("booking_here", (b, a) => { b.here_at = a.p_here ? new Date().toISOString() : null; b.here_ok = a.p_ok; return { ok: true, here_at: b.here_at }; }),
  booking_come_time: plusFn("booking_come_time", (b, a) => { b.come_time = a.p_time; b.coming_at ??= new Date().toISOString(); return { ok: true, come_time: b.come_time, coming_at: b.coming_at, n: 1 }; }),
  customer_session_news_seen: (a) => { if (!st.plus) return GONE("customer_session_news_seen"); st.news = st.news.filter((n) => !a.p_session_ids.includes(n.session_id)); return { status: 200, body: { ok: true } }; },
  customer_ticket_link: plusFn("customer_ticket_link", (b, a) => { if (st.links[b.id] && !a.p_new) return { ok: true, open: true, mark: "m" }; st.links[b.id] = CODE(st.seq++); return { ok: true, code: st.links[b.id], mark: "m" }; }),
  customer_ticket_link_end: plusFn("customer_ticket_link_end", (b) => { delete st.links[b.id]; return { ok: true }; }),
  bike_report: plusFn("bike_report", (b, a) => { const at = new Date().toISOString(); b.bike_report_at = at; if (a.p_swap) b.bike_problem = { at, fault: a.p_fault, type: b.type_preference, bike: a.p_bike }; return { ok: true, at, ...(a.p_swap ? { problem: b.bike_problem } : {}) }; }),
});
// reads that may be refused (never counted among the writes)
const ASKS = {
  customer_booking_state: (a) => (!st.plus ? GONE("customer_booking_state") : { status: 200, body: { ok: true, rows: st.bookings.filter((b) => a.p_entry_ids.includes(b.id)).map((b) => ({ id: b.id, session_id: b.session_id, status: b.status,
    approval: null, queue_num: b.queue_num, type_preference: b.type_preference, size: null, price: b.price, promoted_at: b.promoted_at ?? null, wl_told_at: b.wl_told_at ?? null, here_at: b.here_at ?? null, closed: false,
    offer: st.offers[b.id] ? { token: st.offers[b.id], expires_at: new Date(Date.now() + 6e5).toISOString(), second: false, type: b.type_preference, size: null, price: b.price } : null })) } }),
  customer_session_news: () => (!st.plus ? GONE("customer_session_news") : { status: 200, body: { ok: true, rows: st.news } }),
  session_places: () => (!st.plus ? GONE("session_places") : { status: 200, body: { ok: true, rows: [{ id: "p1", name: "Corniche Lawn", name_ar: "مرج الكورنيش", lat: 21.6085, lng: 39.1043, url: "https://maps.app.goo.gl/abc123", park_lat: 21.609, park_lng: 39.105, park_url: null,
    photo: "", note: "By the blue gate, next to the water fountain.", note_ar: "عند البوابة الزرقاء بجانب نافورة المياه.", ticks: ["toilets", "prayer", "water", "parking"] }] } }),
  // the friends connected to the account (rentals 20261231180000), as the scene has them: {friends: [...]}
  customer_friends: () => (st.friends ? { status: 200, body: { ok: true, code: "ABCD2345", friends: st.friends, rides: [] } } : GONE("customer_friends")),
  customer_riders_list: () => (st.ridersOff ? GONE("customer_riders_list") : { status: 200, body: st.riders }),
  // a relay team's code read before the booking (rentals 20261201170000 tri_team_peek): one row, or none
  tri_team_peek: (a) => {
    const code = /^KT-/.test(a.p_code ?? "") ? a.p_code : `KT-${a.p_code}`, team = st.teams[code];
    return { status: 200, body: team && a.p_session_id === "t-kt" ? [{ team: code, race: team.race, taken: team.taken, n: team.n, is_full: team.n >= 3 }] : [] };
  },
};

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,HEAD,OPTIONS,PATCH", "Access-Control-Expose-Headers": "content-range" };
const send = (res, status, body, extra = {}) => {
  res.writeHead(status, { "Content-Type": "application/json", ...CORS, ...extra });
  res.end(body === undefined ? "" : JSON.stringify(body));
};

createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  let raw = "";
  req.on("data", (c) => { raw += c; });
  req.on("end", () => {
    if (req.method === "OPTIONS") return send(res, 204);
    let a = {};
    try { a = raw ? JSON.parse(raw) : {}; } catch { a = {}; }
    if (url.pathname === "/__reset") { st = fresh(); return send(res, 200, { ok: true }); }
    if (url.pathname === "/__scene") { Object.assign(st, a); return send(res, 200, { ok: true }); }
    if (url.pathname === "/__state") return send(res, 200, st);
    const m = /^\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(url.pathname);
    if (m) {
      const fn = m[1];
      if (fn in ASKS) { const r = ASKS[fn](a); return send(res, r.status, r.body); }
      if (fn in WRITES) { st.writes.push({ fn, a }); const r = WRITES[fn](a); return send(res, r.status, r.body); }
      if (fn in READS) return send(res, 200, READS[fn](a, url.search));
      return send(res, 404, { code: "PGRST202", message: `Could not find the function public.${fn}` });
    }
    if (url.pathname === "/rest/v1/ride_prices") return send(res, 200, PRICES);
    if (url.pathname === "/rest/v1/inventory") {
      const ids = /id=in\.\(([^)]*)\)/.exec(decodeURIComponent(url.search))?.[1]?.split(",") ?? [];
      return send(res, 200, INVENTORY.filter((x) => ids.includes(x.id)));
    }
    // a count (queue_public, Prefer: count=exact): nobody holds a place yet, but for a type the scene says is full
    if (req.method === "HEAD") {
      const ty = /type_preference=eq\.([^&]+)/.exec(url.search)?.[1];
      return send(res, 200, undefined, { "Content-Range": `*/${ty && st.fullTypes.includes(decodeURIComponent(ty)) ? 99 : 0}` });
    }
    // the bookings by bike type (queue_public, type and status alone): a type the scene says is full holds its 20
    const of = /session_id=eq\.([^&]+)/.exec(url.search)?.[1] ?? "";
    if (url.pathname === "/rest/v1/queue_public") return send(res, 200, st.fullTypes.filter((ty) => fullAt(of, ty)).flatMap((ty) => Array.from({ length: 20 }, () => ({ type_preference: ty, status: "waiting" }))));
    if (url.pathname.startsWith("/rest/v1/")) return send(res, 200, []);
    return send(res, 404, { message: "not here" });
  });
}).listen(PORT, "127.0.0.1", () => console.log(`stub booking db on ${PORT}`));
