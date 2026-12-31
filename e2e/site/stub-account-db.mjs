// A stand-in for the database's customer functions (POST /rest/v1/rpc/<name>), in memory, for the account pages' browser
// test (tests/account-menu.spec.ts, playwright.account.config.ts): one signed-in rider, "Sara Khalid" (id c-test, any
// token), her profile, contacts, wallet, invite code, bookings (a ride in two days, a circuit night in five, one done, one
// cancelled), a workshop appointment ahead and one done, a locker taken alone, a volunteer shift, desk purchases, ride news
// on and three updates (one unread). The writes the pages make change it (customer_update_profile, customer_set_about,
// customer_consents, company_challenge_join, testimonial_old_answer ...). Every other read answers empty (the site's own
// content: its defaults), and a function it does not know answers as one the database does not have (404, PGRST202).
// Test-only routes (POST /__reset, POST /__scene with any of {learner, freshBadge, tmAsk, member, owes}, GET /__state) set and
// read the scene; they are not part of any real API.
// POST /__reset {scene: "manage"} (with {wait: "<booking>"} that row is on the waitlist) sets the scene the ticket's changes are tried on (tests-account/manage.spec.ts): the
// circuit night in five days held by Sara and Omar Khalid with an add-on and a locker, a night in six on its waitlist, two
// more open nights to move to, the add-ons the night sells, and the lockers; customer_booking_update, customer_create_booking,
// customer_addon_stock and the customer_locker_* functions change it as the database would, in outline; so does
// customer_booking_change (a move or an edit said first, rentals 20261230200000): a night staff marked Full puts a rider on
// its waitlist only once the change comes back with what was agreed to.
// The distance leaderboards' functions (distance_board, customer_distances, customer_distance_claim / _withdraw) answer for tests-account/leaderboard.spec.ts.
// The MMC x KAUST collection's functions (merch_public, customer_merch, customer_merch_order / _cancel; rentals migration
// 2026120212xxxx_merch_kaust) answer for tests-account/merch.spec.ts: a T-shirt and a hoodie with a few sizes in stock (the
// white T-shirt sold out), Sara at the member price; POST /__merch {tier, open, ktri, orders, look, looks} changes the scene
// (look / looks: staff's look for the page and per item id, tests-account/merch-look.spec.ts).
// POST /__reset {scene: "xp"} adds rows for Bookings under the rebuilt Experiences (tests-account/bookings-xp.spec.ts): a
// third booking ahead (yoga in seven days) and two Saturday rides done and rated (16 and 9 days ago), with their sessions.
// One more Saturday ride ahead (in eleven days) that Sara has not booked is in every scene, and the "xp" scene lists the
// "manage" scene's two extra nights too: the site keeps the sessions ahead for a minute, so a session only one scene
// had would come and go between tests.
// Care (rentals 20261203160000; tests-account/care.spec.ts): public_feedback_send answers st.care.fb ('ok', 'limit' or
// 'bad') and is kept in st.writes; customer_care_mine answers st.care.mine (POST /__care {fb, mine} sets them);
// public_rider_score answers last month's 94% from 180 ratings (the site keeps it an hour, so it never changes here).
// Race results (rentals 20261201130000, 20261206210000; tests-account/results-board.spec.ts): results_list has one post,
// 7, the KAUST Triathlon with its whole results (detailed), and result_get answers it with its detail - real rows of the
// Individual Olympic and the Team Olympic, and Sara Khalid in the Olympic (her result); any other post is gone. There is no
// results_popup here, so no other spec ever sees the results pop-up. Results linked to the account (rentals
// 20261207003000): result_get answers Sara's links on it (`mine`), my_results her cards, result_claim / result_claim_cancel /
// result_link_seen change them (st.rrLinks; POST /__rr {links} sets them): a relay's row wants legs, Giulia Bennici's row
// (rr5) is taken, any other ask waits.
// A big race (rentals 20261208230000; tests-account/results-board.spec.ts): post 21, the Riyadh Marathon, is not in
// results_list and keeps its 230 made-up rows out of its detail: result_get answers {big: 21, contests, stats, rows: only
// Sara's linked rows}, and result_rows a page of them as the database would - {k, g, ag, nat, sort, dir, off, lim} sorted
// and filtered (rows without the sorted value last either way), {q} a search by name or bib, {fs} the rows of a name,
// {ids} these rows. Sara Khalid is its row m88.
// Surveys (rentals 20261208100000; tests-account/survey.spec.ts): survey_public, customer_survey_mine, customer_survey,
// customer_survey_mark and customer_survey_save answer for one survey, id 7, with a questionnaire of every question type
// for everyone else and a short one for Community members. It is OFF until a spec switches it on, so no other spec ever
// sees its card or pop-up: POST /__survey {on, status, featured, audience, split, member, settings, def, resp, rate}
// changes the scene and answers it (with the marks and the saves made: `marks`, `saves`). The checks on a save follow the
// database's in outline (the version's questions only, show_if, option ids, ranges, required on Send, done, autosave).
// The rest of the Experiences enhancements (rentals 20261227*; tests-rest/xp-rest.spec.ts): POST /__fn {name: answer} makes a
// function the database may not have yet answer this, and notes each call in st.writes; none answers until a spec says so, as
// a database before those migrations; {name: {__status: 503}} makes it fail that way. With CONTENT in the environment (JSON {key: value}) the site's content answers it.
// The rider's own goal on Stats (rentals 20261231161000; tests-account/goal.spec.ts): customer_goal, customer_goal_set and
// customer_goal_clear keep one goal in st.goal; POST /__goal {goal: {target, done, starts_on, ends_on, reached}, season} sets it
// and the season's last day.
// Nothing here reaches a real database.
import { createServer } from "node:http";

const PORT = Number(process.env.STUB_PORT || 8797);
const CONTENT = Object.entries(JSON.parse(process.env.CONTENT || "{}")).map(([key, value]) => ({ key, value, updated_at: "2026-12-25T00:00:00Z" }));
const RIDE_PRICES = JSON.parse(process.env.RIDE_PRICES || "[]"); // the bike fares (ride_prices rows), for a run that shows a price
const pad = (n) => String(n).padStart(2, "0");
const ksa = () => new Date(Date.now() + 3 * 3600e3);
const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const day = (n) => { const d = ksa(); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const wd = (s) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(`${s}T12:00:00Z`).getUTCDay()];

function fresh() {
  return {
    profile: { id: "c-test", name: "Sara Khalid", email: "sara@example.com", phone: "+966500000001", height: 168, type_preference: "Hybrid", birth_date: "1994-03-02",
      country: "Saudi Arabia", city: "Jeddah", nationality: "Saudi Arabia", gender: "female", photo: null, socials: null, hidden_types: null, default_pay: null },
    about: { profession: "Architect", workplace: "", heard_from: "instagram", sign_in: null },
    emergency: { emergency_name: "Ali Saleh", emergency_phone: "+966500000002", emergency_relation: "sibling", emergency2_name: null, emergency2_phone: null, emergency2_relation: null },
    whatsapp: { phone: "+966500000001", whatsapp_same: true, whatsapp: null },
    blood: "B-",
    sport: { competes: false, federations: [], other: null, asked: false },
    deletion: null,
    rideNews: true,
    updates: [
      { id: 3, kind: "waitlist", title: "A place is free", body: "Take your place on Saturday's ride.", at: new Date(Date.now() - 2 * 3600e3).toISOString(), url: "/?claim=0123456789abcdef0123456789abcdef", read: false },
      { id: 2, kind: "reminder", title: "Your ride is tomorrow", body: "Meet at the circuit at 8 PM.", at: `${day(-2)}T15:00:00Z`, url: "/my-bookings?tk=e-jcc1", read: true },
      { id: 1, kind: "note", title: "From the team", body: "Thank you for riding with us.", at: `${day(-9)}T09:00:00Z`, url: null, read: true },
    ],
    company: [],
    tmAnswered: null,
    badgeAt: new Date(Date.now() - 20 * 3600e3).toISOString(), // when staff gave the scene's badge: yesterday
    // the scene: a learner on a lesson, a badge staff gave yesterday, an old comment due, a Community member
    scene: { learner: false, freshBadge: false, tmAsk: false, member: false, owes: false },
    writes: [],
    mscene: "", // the ticket-changes scene (manage), apart from the account scene above
    // Care (rentals 20261203160000): the feedback form's answer (public_feedback_send) and Sara's cases (customer_care_mine)
    care: { fb: "ok", mine: [] },
    bookings: BOOKINGS(),
    lockers: [{ id: "lk-1", booking_id: null, day: day(4), period: "both", code: "B7", name: "Sara Khalid", status: "reserved", pay: "wallet", paid: true }],
    stock: {},
    // the distance leaderboards (rentals 20261127180000, 20261128150000): Sara's own distances, one staff entered with no date
    merch: merchFresh(),
    survey: surveyFresh(),
    rrLinks: [], // Sara's race results links: {link, row, legs, status} (POST /__rr {links} sets them)
    claims: [{ id: 5, kind: "ride", km: 64, d: day(-20), from: null, status: "approved", source: "staff", reply: null, at: `${day(-19)}T10:00:00Z` },
      { id: 4, kind: "total", km: 1500, d: null, from: null, status: "approved", source: "staff", reply: null, at: `${day(-30)}T10:00:00Z` }],
  };
}
// ── Surveys ──
const T2 = (en, ar = "") => ({ en, ar });
const SURVEY_DEF = () => ({
  title: T2("Rider survey 2026", "استبيان الدرّاجين 2026"), intro: T2("Tell us how we are doing.", "أخبرنا عن تجربتك معنا."), thanks: T2("Thanks, Sara. See you on the road.", ""),
  outcome: T2("You asked for more helmets in small sizes. They are in.", "طلبتم خوذات أكثر بمقاسات صغيرة. وصلت."),
  card: { kick: T2("", ""), title: T2("", ""), meta: T2("", "") }, pop: { title: T2("", ""), text: T2("", "") },
  versions: {
    other: { questions: [
      { id: "q1", type: "single", label: T2("How did you hear about us?", "كيف سمعت عنا؟"), options: [{ id: "o1", label: T2("Instagram", "إنستغرام") }, { id: "o2", label: T2("A friend", "صديق") }, { id: "o3", label: T2("Passing by", "") }], other: true, pnts: true },
      { id: "q2", type: "text", label: T2("Which friend?"), maxlen: 60, show_if: { q: "q1", any: ["o2"] } },
      { id: "q3", type: "multi", label: T2("What do you ride for?"), help: T2("Choose up to two."), options: [{ id: "o1", label: T2("Fitness") }, { id: "o2", label: T2("Fun") }, { id: "o3", label: T2("Commuting") }, { id: "o4", label: T2("Racing") }], max: 2 },
      { id: "q4", type: "dropdown", label: T2("Which branch do you visit?"), options: [{ id: "o1", label: T2("Sharafeyah") }, { id: "o2", label: T2("JCC") }], other: true },
      { id: "q5", type: "yesno", label: T2("Would you ride with us again?", "هل ستركب معنا مرة أخرى؟"), required: true },
      { id: "q6", type: "scale", label: T2("How easy was booking?", "ما مدى سهولة الحجز؟"), min: 1, max: 5, lo: T2("Very hard", "صعب جدًا"), hi: T2("Very easy", "سهل جدًا"), labels: [T2("Very hard"), T2("Hard"), T2("Neutral"), T2("Easy"), T2("Very easy")] },
      { id: "q7", type: "nps", label: T2("How likely are you to recommend us?"), lo: T2("Not at all"), hi: T2("Extremely") },
      { id: "q8", type: "text", label: T2("What should we fix first?"), show_if: { q: "q7", lte: 6 } },
      { id: "q9", type: "stars", label: T2("Rate the bikes") },
      { id: "q10", type: "number", label: T2("How many rides a month?"), min: 0, max: 60 },
      { id: "q11", type: "rank", label: T2("Rank what matters most"), options: [{ id: "o1", label: T2("Price") }, { id: "o2", label: T2("Bikes") }, { id: "o3", label: T2("Staff") }] },
      { type: "note", label: T2("Almost done"), help: T2("One last question.") },
      { id: "q12", type: "long", label: T2("Anything else?") },
    ] },
    member: { questions: [
      { id: "q5", type: "yesno", label: T2("Would you ride with us again?"), required: true },
      { id: "q20", type: "single", label: T2("Which ride do you join most?"), options: [{ id: "o1", label: T2("Saturday") }, { id: "o2", label: T2("Wednesday") }] },
    ] },
  },
});
function surveyFresh() {
  return { on: false, id: 7, status: "open", featured: true, audience: "all", split: true, member: false, settings: {}, def: SURVEY_DEF(), resp: null, reach: { pop_n: 0, pop_at: null }, marks: [], saves: [], rate: false };
}
const svVersion = () => (st.survey.member ? "member" : "other");
const svQs = () => { const s = st.survey; return (s.split ? s.def.versions[svVersion()] : s.def.versions.other).questions; };
const svAsk = (q) => q.type !== "note" && !!q.id;
const svHas = (v) => !(v == null || v === "" || (Array.isArray(v) && !v.length));
const svEst = (qs) => { const a = qs.filter(svAsk), w = a.filter((q) => q.type === "text" || q.type === "long").length; return Math.max(1, Math.ceil((a.length - w) / 4 + w)); };
const svEligible = () => { const s = st.survey; return s.audience === "all" || (s.audience === "members") === s.member; };
const svLive = () => st.survey.on && st.survey.status === "open";
function svShown(q, a) {
  const si = q.show_if;
  if (!si || !si.q) return true;
  const v = a[si.q];
  if (!svHas(v)) return false;
  if (Array.isArray(si.any)) { if (typeof v === "string") { if (!si.any.includes(v)) return false; } else if (Array.isArray(v)) { if (!v.some((x) => si.any.includes(x))) return false; } else return false; }
  if (typeof si.gte === "number" && !(typeof v === "number" && v >= si.gte)) return false;
  if (typeof si.lte === "number" && !(typeof v === "number" && v <= si.lte)) return false;
  return true;
}
function svValid(q, v) {
  const ids = (q.options ?? []).map((o) => o.id);
  switch (q.type) {
    case "single": case "dropdown": return typeof v === "string" && (ids.includes(v) || (v === "other" && q.other === true) || (v === "pnts" && q.pnts === true));
    case "yesno": return v === "yes" || v === "no" || (v === "pnts" && q.pnts === true);
    case "multi": return Array.isArray(v) && (v.includes("pnts") ? q.pnts === true && v.length === 1 : v.every((x) => ids.includes(x) || (x === "other" && q.other === true)) && (!q.max || v.length <= q.max));
    case "rank": return Array.isArray(v) && new Set(v).size === v.length && v.every((x) => ids.includes(x)) && (!q.max || v.length <= q.max);
    case "scale": return Number.isInteger(v) && v >= (q.min ?? 1) && v <= (q.max ?? 5);
    case "nps": return Number.isInteger(v) && v >= 0 && v <= 10;
    case "stars": return Number.isInteger(v) && v >= 1 && v <= 5;
    case "number": return typeof v === "number" && (q.min == null || v >= q.min) && (q.max == null || v <= q.max);
    case "text": return typeof v === "string" && v.length <= (q.maxlen ?? 200);
    case "long": return typeof v === "string" && v.length <= (q.maxlen ?? 2000);
    default: return false;
  }
}
const SURVEY = {
  survey_public: () => {
    const s = st.survey;
    if (!s.on) return null;
    if (s.status === "closed") {
      return s.settings.outcome_card === true && s.def.outcome?.en ? { id: s.id, closed: true, title: s.def.title, card: s.def.card, outcome: s.def.outcome, audience: s.audience, signed_out: s.settings.signed_out !== false, accent: s.settings.accent ?? null } : null;
    }
    if (s.status !== "open" || !s.featured) return null;
    const m = s.def.versions.member.questions, o = s.def.versions.other.questions;
    return { id: s.id, title: s.def.title, card: s.def.card, pop: s.def.pop, est_min: s.settings.est_min ?? null, est_member: svEst(s.split ? m : o), est_other: svEst(o),
      n_member: (s.split ? m : o).filter(svAsk).length, n_other: o.filter(svAsk).length, closes_at: null, audience: s.audience, split: s.split,
      popup: s.settings.popup !== false, pop_again_days: s.settings.pop_again_days ?? 0, pop_when: s.settings.pop_when === "after_booking" ? "after_booking" : "home",
      signed_out: s.settings.signed_out !== false, card_after: s.settings.card_after === true, accent: s.settings.accent ?? null };
  },
  customer_survey_mine: () => {
    const s = st.survey, p = SURVEY.survey_public();
    if (!p) return { ok: true, id: null };
    return { ok: true, id: s.id, state: s.resp?.status ?? "new", eligible: svEligible(), version: svVersion(), allow_edit: s.settings.allow_edit === true, closed: p.closed === true, pop_n: s.reach.pop_n, pop_at: s.reach.pop_at };
  },
  customer_survey: (a) => {
    const s = st.survey;
    if (!s.on || s.status === "draft" || (a.p_survey == null ? !s.featured : Number(a.p_survey) !== s.id)) return { ok: false, error: "none" };
    if (s.status === "closed") return { ok: false, error: "closed", id: s.id, title: s.def.title, outcome: s.settings.outcome_card === true ? s.def.outcome : null };
    if (!svEligible()) return { ok: false, error: "audience" };
    const qs = svQs();
    return { ok: true, version: svVersion(), state: s.resp?.status ?? "new", answers: s.resp?.answers ?? {}, closes_at: null,
      survey: { id: s.id, title: s.def.title, intro: s.def.intro, thanks: s.def.thanks, questions: qs,
        settings: { layout: s.settings.layout === "page" ? "page" : "steps", progress: s.settings.progress ?? "count", back: s.settings.back !== false, est_min: s.settings.est_min ?? svEst(qs),
          anonymous: s.settings.anonymous === true, allow_edit: s.settings.allow_edit === true, autosave: s.settings.autosave !== false } } };
  },
  customer_survey_mark: (a) => {
    const s = st.survey;
    if (!svLive() || Number(a.p_survey) !== s.id || !["seen", "pop", "skip", "open"].includes(a.p_what)) return { ok: false };
    s.marks.push(a.p_what);
    if (a.p_what === "pop") { s.reach.pop_n++; s.reach.pop_at = new Date().toISOString(); }
    return { ok: true };
  },
  customer_survey_save: (a) => {
    const s = st.survey;
    if (!s.on || s.status === "draft" || Number(a.p_survey) !== s.id) return { ok: false, error: "none" };
    if (s.status === "closed") return { ok: false, error: "closed" };
    if (!svEligible()) return { ok: false, error: "audience" };
    if (s.resp?.status === "done" && s.settings.allow_edit !== true) return { ok: false, error: "done" };
    if (s.rate) return { ok: false, error: "rate" };
    const inp = a.p_answers && typeof a.p_answers === "object" && !Array.isArray(a.p_answers) ? a.p_answers : null;
    if (!inp) return { ok: false, error: "invalid" };
    const kept = {};
    for (const q of svQs()) {
      if (!svAsk(q)) continue;
      const v = inp[q.id];
      if (!svShown(q, kept) || !svHas(v)) continue;
      if (!svValid(q, v)) return { ok: false, error: "invalid", q: q.id };
      kept[q.id] = typeof v === "string" ? v.trim() : v;
      const other = inp[`${q.id}:o`];
      if ((v === "other" || (Array.isArray(v) && v.includes("other"))) && typeof other === "string" && other.trim()) kept[`${q.id}:o`] = other.trim().slice(0, 200);
    }
    if (a.p_done) for (const q of svQs()) if (svAsk(q) && q.required === true && svShown(q, kept) && !svHas(kept[q.id])) return { ok: false, error: "required", q: q.id };
    s.saves.push({ done: !!a.p_done, answers: kept, lang: a.p_lang ?? null, secs: a.p_secs ?? null, notice: a.p_notice ?? null });
    if (!a.p_done && s.settings.autosave === false) return { ok: true, state: s.resp?.status ?? "new" };
    if (s.resp?.status === "done" && !a.p_done) return { ok: true, state: "done" }; // a sent sheet changes only on another Send
    s.resp = { status: a.p_done ? "done" : "partial", version: svVersion(), answers: kept };
    return { ok: true, state: s.resp.status };
  },
};
// ── The MMC x KAUST collection ──
const MERCH_ITEMS = [{ id: "tee", name: "T-shirt", name_ar: "تيشيرت", price_full: 165, price_member: 132, price_event: 82.5, sort: 1 },
  { id: "hoodie", name: "Hoodie", name_ar: "هودي", price_full: 275, price_member: 220, price_event: 137.5, sort: 2 }];
const MERCH_BANK = { bank_name: "Alinma Bank", bank_name_ar: "مصرف الإنماء", beneficiary: "Altnql Aldqyq Almhdwdt Company", beneficiary_ar: "شركة التنقل الدقيق المحدودة",
  iban: "SA8205000068206200175000", account_no: "68206200175000" };
const TEE_SIZES = ["XS", "S", "M", "L", "XL", "2XL"], HOODIE_SIZES = ["S", "M", "L", "XL", "2XL", "3XL"];
const MERCH_ROWS = [["tee", "black", TEE_SIZES], ["tee", "white", TEE_SIZES], ["hoodie", "black", HOODIE_SIZES]];
function merchFresh() {
  const stock = {};
  // as the stock is since 2026-12-02: the T-shirt XS to 2XL in black and white, the hoodie S to 3XL in black only
  for (const [it, c, sizes] of MERCH_ROWS) for (const z of sizes) stock[`${it}|${c}|${z}`] = 0;
  Object.assign(stock, { "tee|black|M": 3, "tee|black|L": 1, "tee|black|XL": 2, "tee|black|XS": 1, "hoodie|black|L": 2, "hoodie|black|3XL": 1 });
  // look / looks: staff's look for the page and per item (rentals 20261203120000_merch_look), none until a spec sets one
  return { open: true, ktri: true, tier: "member", stock, orders: [], shas: [], n: 4820, look: {}, looks: {} };
}
const merchPublic = () => {
  const m = st.merch;
  return {
    open: m.open, ktri_open: m.ktri, ktri_until: "2026-12-04", vat_no: null, cr_no: null, size_chart: null, look: m.look,
    items: MERCH_ITEMS.map((it) => ({ id: it.id, name: it.name, name_ar: it.name_ar, price_full: it.price_full, price_member: it.price_member, look: m.looks[it.id] ?? {},
      sizes: Object.fromEntries(MERCH_ROWS.filter(([i]) => i === it.id).map(([, c, sizes]) => [c, Object.fromEntries(sizes.map((z) => [z, m.stock[`${it.id}|${c}|${z}`] > 0]))])) })),
  };
};
const merchUnit = (it) => (st.merch.tier === "attendee" || st.merch.tier === "participant" ? it.price_event : st.merch.tier === "member" ? it.price_member : it.price_full);
const merchMine = () => ({
  ...merchPublic(), tier: st.merch.tier, units: Object.fromEntries(MERCH_ITEMS.map((it) => [it.id, merchUnit(it)])), bank: MERCH_BANK,
  orders: st.merch.orders.map(({ ref, lines, total, pickup, status, created_at, reply }) => ({ ref, lines, total, pickup, status, created_at, reply })),
});
const MERCH = {
  merch_public: () => merchPublic(),
  customer_merch: () => merchMine(),
  customer_merch_order: (a) => {
    const m = st.merch;
    if (!m.open) return { ok: false, error: "closed" };
    if ((a.p_pickup === "ktri" && !m.ktri) || m.look?.pickups?.[a.p_pickup] === false) return { ok: false, error: "pickup" };
    if (m.orders.filter((o) => o.status === "pending").length >= 3) return { ok: false, error: "limit" };
    if (typeof a.p_proof !== "string" || !/^data:(image\/(jpeg|png|webp)|application\/pdf);base64,/.test(a.p_proof)) return { ok: false, error: "proof" };
    const sha = a.p_proof.length + ":" + a.p_proof.slice(-40);
    if (m.shas.includes(sha)) return { ok: false, error: "reused" };
    const short = (a.p_lines || []).filter((l) => (m.stock[`${l.item}|${l.color}|${l.size}`] ?? 0) < l.qty);
    if (short.length) return { ok: false, error: "stock", lines: short.map(({ item, color, size }) => ({ item, color, size })) };
    let total = 0;
    const lines = a.p_lines.map((l) => { const it = MERCH_ITEMS.find((x) => x.id === l.item); const unit = merchUnit(it); total += unit * l.qty; return { ...l, unit }; });
    for (const l of lines) m.stock[`${l.item}|${l.color}|${l.size}`] -= l.qty;
    m.shas.push(sha);
    const ref = /^MK-?[2-9A-HJ-NP-Z]{4}$/.test(a.p_ref || "") && !m.orders.some((o) => o.ref === a.p_ref) ? a.p_ref : `MK${String(++m.n).padStart(4, "2")}`;
    m.orders.unshift({ ref, lines, total, pickup: a.p_pickup, status: "pending", created_at: new Date().toISOString(), reply: null, proof_name: a.p_proof_name, sha });
    return { ok: true, ref, total };
  },
  customer_merch_cancel: (a) => {
    const o = st.merch.orders.find((x) => x.ref === a.p_ref);
    if (!o || o.status !== "pending") return { ok: false, error: "state" };
    o.status = "cancelled";
    for (const l of o.lines) st.merch.stock[`${l.item}|${l.color}|${l.size}`] += l.qty;
    st.merch.shas = st.merch.shas.filter((x) => x !== o.sha);
    return { ok: true };
  },
};

let st; // set once the bookings below are defined

// ── The scene for the ticket's changes ──
const LK_ID = "0b0e8c1e-5a7d-4f6e-9b1a-1c2d3e4f5a60";
const ITEMS = [
  { id: "gel1", name: "Orange Energy Gel", brand: "HIGH5", photo: null, price: 12, qty: 5, category: "EnergyGels" },
  { id: "bar1", name: "Salted Caramel Protein Bar", brand: "Barebells", photo: null, price: 15, qty: 9, category: "ProteinBars" },
];
function manageScene() {
  const s = fresh();
  s.mscene = "manage";
  s.stock = Object.fromEntries(ITEMS.map((x) => [x.id, x.qty]));
  s.bookings = [
    ...s.bookings.filter((b) => b.id !== "e-jcc1"),
    { id: "e-jcc1", session_id: "s-jcc", session_date: day(5), session_day: wd(day(5)), status: "waiting", queue_num: 11, price: 75, paid: false, name: "Sara Khalid", type_preference: "Hybrid", height: 168, size: "S",
      addons: JSON.stringify([{ id: "gel1", qty: 1, p: 12 }, { id: "locker", qty: 1, p: 10 }]) },
    { id: "e-jcc2", session_id: "s-jcc", session_date: day(5), session_day: wd(day(5)), status: "waiting", queue_num: 12, price: 75, paid: false, name: "Omar Khalid", type_preference: "Road", height: 180, size: "L" },
    { id: "e-wl1", session_id: "s-wl", session_date: day(6), session_day: wd(day(6)), status: "waitlist", queue_num: 21, price: 75, paid: false, name: "Sara Khalid", type_preference: "Hybrid", height: 168, size: "S" },
  ];
  s.lockers.push({ id: LK_ID, booking_id: "e-jcc1", day: day(5), period: "late", code: "7", name: "Sara Khalid", status: "reserved", price: 10, on_bill: true, pay: null, paid: false, bill_paid: false });
  return s;
}
const MANAGE_SESSIONS = () => [
  { id: "s-jcc2", session_date: day(7), day: wd(day(7)), title: null, ride_kind: null, event_kind: "regular", bike_slots: JSON.stringify({ _time: "20:00-22:00" }),
    needs_approval: false, hide_queue: true, meet_url: null, paid_ride: true, open_to_all: true, status: "open", location: null, breakfast_name: null, breakfast_url: null, price: null, capacity: 12 },
  { id: "s-wl", session_date: day(6), day: wd(day(6)), title: null, ride_kind: null, event_kind: "regular", bike_slots: JSON.stringify({ _time: "20:00-22:00" }),
    needs_approval: false, hide_queue: true, meet_url: null, paid_ride: true, open_to_all: true, status: "full", location: null, breakfast_name: null, breakfast_url: null, price: null, capacity: 12 },
];
// ── The rows the rebuilt Experiences' Bookings are tried on ──
const SAT = { title: null, ride_kind: "saturday", event_kind: "community", bike_slots: JSON.stringify({ _time: "06:00-06:30" }), needs_approval: false, hide_queue: false, meet_url: null, paid_ride: false, open_to_all: true,
  location: null, breakfast_name: null, breakfast_url: null, price: null };
const XP_SESSIONS = () => [
  { id: "s-yg", session_date: day(7), day: wd(day(7)), title: null, ride_kind: "yoga", event_kind: "community", bike_slots: JSON.stringify({ _time: "17:00-18:00" }),
    needs_approval: false, hide_queue: true, meet_url: null, paid_ride: false, open_to_all: true, status: "open", location: null, breakfast_name: null, breakfast_url: null, price: null },
  { ...SAT, id: "s-satp1", session_date: day(-16), day: wd(day(-16)), status: "closed" },
  { ...SAT, id: "s-satp2", session_date: day(-9), day: wd(day(-9)), status: "closed" },
];
function xpScene() {
  const s = fresh();
  s.mscene = "xp";
  s.bookings = [
    ...s.bookings,
    { id: "e-yg1", session_id: "s-yg", session_date: day(7), session_day: wd(day(7)), status: "waiting", queue_num: 2, price: 0, paid: false, name: "Sara Khalid", type_preference: "None" },
    { id: "e-satp1", session_id: "s-satp1", session_date: day(-16), session_day: wd(day(-16)), status: "done", queue_num: 5, price: 0, paid: false, name: "Sara Khalid", type_preference: "Hybrid", rating_detail: {} },
    { id: "e-satp2", session_id: "s-satp2", session_date: day(-9), session_day: wd(day(-9)), status: "done", queue_num: 8, price: 0, paid: false, name: "Sara Khalid", type_preference: "Hybrid", rating_detail: {} },
  ];
  return s;
}
const sessionsNow = () => {
  if (st.tix) return st.tix; // POST /__tix: the sessions given, alone
  const list = SESSIONS();
  // with the manage scene's two nights as well: the site keeps the sessions ahead for a minute, and the Reschedule test
  // that follows (manage.spec.ts) must find its nights in a list first read here
  if (st.mscene === "xp") return [...list, ...XP_SESSIONS(), ...MANAGE_SESSIONS()];
  if (st.mscene !== "manage") return list;
  return [...list.map((x) => (x.id === "s-jcc" ? { ...x, addons: ["gel1", "bar1"], capacity: 12, lockers: true } : x)), ...MANAGE_SESSIONS()];
};
const lineOf = (b) => { try { return JSON.parse(b.addons || "[]"); } catch { return []; } };
const setLocker = (b, fee) => {
  const rest = lineOf(b).filter((x) => x.id !== "locker");
  b.addons = JSON.stringify(fee ? [...rest, { id: "locker", qty: 1, p: fee }] : rest);
};
const MANAGE_WRITES = {
  customer_booking_update: (a) => {
    const b = st.bookings.find((x) => x.id === a.p_entry_id);
    if (!b) return false;
    const p = a.p_patch || {};
    if (p.status === "cancelled") {
      if (!["waiting", "waitlist"].includes(b.status)) return false;
      Object.assign(b, { status: "cancelled", cancelled_by: "customer", cancel_reason: p.cancel_reason ?? null, cancel_note: p.cancel_note ?? null });
      for (const l of st.lockers) if (l.booking_id === b.id && l.status === "reserved") l.status = "cancelled";
      return true;
    }
    if (p.session_id && p.session_id !== b.session_id) {
      const to = sessionsNow().find((x) => x.id === p.session_id);
      if (!to || !["open", "full"].includes(to.status)) return false;
      const n = Math.max(0, ...st.bookings.filter((x) => x.session_id === to.id).map((x) => x.queue_num || 0)) + 1;
      Object.assign(b, { session_id: to.id, session_date: to.session_date, session_day: to.day, queue_num: n, status: to.status === "full" ? "waitlist" : "waiting" });
      for (const l of st.lockers) if (l.booking_id === b.id) l.day = to.session_date;
    }
    for (const k of ["height", "size", "type_preference", "addons", "rating_exp", "rating_bike", "rating_detail"]) if (k in p) b[k] = p[k];
    return true;
  },
  customer_create_booking: (a) => {
    const out = [];
    for (const e of a.p_entries || []) {
      const n = Math.max(0, ...st.bookings.filter((x) => x.session_id === e.session_id).map((x) => x.queue_num || 0)) + 1;
      const id = `e-new${st.bookings.length + 1}`;
      // a race's place costs nothing here, and the question of its own registration starts unanswered
      const price = e.tri_race || e.vl ? 0 : 75;
      // a Victory Lap place: a new Doubles team gets its code, a join takes the team's, and the last step is not answered yet
      const { join, ...vl } = e.vl ?? {};
      const place = e.vl ? { vl: { ...vl, ...(["wd", "md", "xd"].includes(vl.race) && !vl.pair ? { team: join ?? "VL-7QX4" } : {}) }, vl_ticket: null, vl_receipt_at: null, data_share_at: e.share_ok ? new Date().toISOString() : null } : {};
      st.bookings.push({ ...e, ...(e.tri_race ? { race_reg: null } : {}), ...place, id, queue_num: n, price });
      out.push({ id, queue_num: n, status: e.status, waitlist_num: null, price });
    }
    return out;
  },
  customer_addon_stock: (a) => { for (const it of a.p_items || []) st.stock[it.id] = (st.stock[it.id] ?? 0) + it.delta; return true; },
  // A change said first (rentals 20261230200000), in outline: the move or the edit is made as one write, and kept only when
  // no rider would be on a waitlist (a night staff marked Full) and the booking would cost no more, past what `agreed`
  // names; otherwise everything is put back and it answers "confirm" with the facts. A Road bike is 95 here, any other 75.
  customer_booking_change: (a) => {
    const c = a.p_change || {}, liveOf = () => st.bookings.filter((b) => b.session_id === c.session && ["waiting", "waitlist"].includes(b.status)).sort((x, y) => (x.queue_num || 0) - (y.queue_num || 0));
    const live = liveOf();
    if (!live.length) return { ok: false, error: "gone" };
    if (c.expected && [...c.expected].sort().join() !== live.map((b) => b.id).sort().join()) return { ok: false, error: "changed" };
    const side = (b) => ({ status: b.status, type: b.type_preference, price: b.price ?? 75, paid: !!b.paid, session: b.session_id });
    const before = new Map(live.map((b) => [b.id, side(b)]));
    const keep = JSON.stringify({ bookings: st.bookings, lockers: st.lockers, stock: st.stock });
    const undo = () => Object.assign(st, JSON.parse(keep));
    const fare = (t) => (t === "Road" ? 95 : 75);
    for (const id of c.remove || []) MANAGE_WRITES.customer_booking_update({ p_entry_id: id, p_patch: { status: "cancelled" } });
    for (const r of c.rows || []) {
      const b = st.bookings.find((x) => x.id === r.id);
      if (!b) { undo(); return { ok: false, error: "gone" }; }
      for (const k of ["height", "size", "type_preference", "name"]) if (k in (r.patch || {})) b[k] = r.patch[k];
      if (r.patch?.type_preference && !b.paid) b.price = fare(b.type_preference);
    }
    if (c.to) for (const id of c.ids || live.map((b) => b.id)) {
      if (!MANAGE_WRITES.customer_booking_update({ p_entry_id: id, p_patch: { session_id: c.to, status: "waiting" } })) { undo(); return { ok: false, error: "closed", id }; }
    }
    const full = sessionsNow().find((x) => x.id === c.session)?.status === "full";
    const added = (c.add || []).map((e) => {
      const n = Math.max(0, ...st.bookings.filter((x) => x.session_id === e.session_id).map((x) => x.queue_num || 0)) + 1;
      st.bookings.push({ ...e, queue_num: n, status: full ? "waitlist" : "waiting", price: fare(e.type_preference) });
      return e.id;
    });
    const rows = [...before.keys(), ...added].map((id) => {
      const b = st.bookings.find((x) => x.id === id), was = before.get(id), on = b && ["waiting", "waitlist"].includes(b.status);
      return { id, name: b?.name ?? "", ...(was ? { was } : { new: true }), ...(on ? { now: side(b) } : { gone: true }),
        ...(on && b.status === "waitlist" && (!was || was.status === "waiting" || (c.to && (c.ids || [...before.keys()]).includes(id))) ? { why: "date" } : {}) };
    });
    const wait = rows.filter((r) => r.why).map((r) => r.id);
    const owed = (list) => list.reduce((n, r) => n + (r && !r.paid ? r.price : 0), 0);
    const more = Math.max(0, owed(rows.map((r) => r.now)) - owed([...before.values()]));
    const facts = { rows, wait, more, lockers: 0 };
    const ag = c.agreed || {};
    if (c.apply !== true) { undo(); return { ok: true, applied: false, ...facts }; }
    if (wait.some((id) => !(ag.wait || []).includes(id)) || more > (Number(ag.more) || 0) + 0.005) { undo(); return { ok: false, applied: false, error: "confirm", ...facts }; }
    return { ok: true, applied: true, ...facts };
  },
  customer_locker_reserve: (a) => {
    const codes = a.p_codes || a.p_booking_ids.map((_, i) => String(12 + i));
    const lockers = a.p_booking_ids.map((id, i) => {
      const b = st.bookings.find((x) => x.id === id);
      const fee = a.p_period === "both" ? 15 : 10;
      st.lockers.push({ id: `0b0e8c1e-5a7d-4f6e-9b1a-1c2d3e4f5a7${i}`, booking_id: id, day: b.session_date, period: a.p_period, code: codes[i], name: b.name, status: "reserved", price: fee, on_bill: true, pay: null, paid: false, bill_paid: false });
      setLocker(b, fee);
      return { booking_id: id, code: codes[i] };
    });
    return { ok: true, lockers, rows: [] };
  },
  customer_locker_change: (a) => {
    const l = st.lockers.find((x) => x.id === a.p_rental);
    if (!l) return null;
    Object.assign(l, { period: a.p_period, code: a.p_code, price: a.p_period === "both" ? 15 : 10 });
    const b = st.bookings.find((x) => x.id === l.booking_id);
    if (b) setLocker(b, l.price);
    return { ok: true, id: l.id, code: l.code, period: l.period, price: l.price, paid: false };
  },
  customer_locker_cancel: (a) => {
    for (const l of st.lockers) if (a.p_booking_ids.includes(l.booking_id) && l.status === "reserved") {
      l.status = "cancelled";
      const b = st.bookings.find((x) => x.id === l.booking_id);
      if (b) setLocker(b, 0);
    }
    return { ok: true, rows: [] };
  },
};
const MANAGE_READS = {
  customer_locker_offer: (a) => (a.p_session === "s-jcc" && st.mscene === "manage"
    ? { kind: "jcc", one: 10, both: 15, left: { early: 16, late: 15, both: 15, pm: 15 }, ended: { early: false, late: false, both: false, pm: false } } : { kind: "" }),
  locker_board: () => ({
    day: day(5), kind: "jcc", one: 10, both: 15,
    units: Array.from({ length: 18 }, (_, i) => ({ code: String(i + 1), out: i === 8 })).filter((u) => u.code !== "14"),
    taken: { e: ["3"], l: ["3", ...st.lockers.filter((l) => l.status === "reserved" && l.booking_id && l.code).map((l) => l.code)] },
  }),
};

const SESSIONS = () => [
  { id: "s-sat", session_date: day(2), day: wd(day(2)), title: null, ride_kind: "saturday", event_kind: "community", bike_slots: JSON.stringify({ _time: "06:00-06:30" }),
    needs_approval: false, hide_queue: false, meet_url: null, paid_ride: false, open_to_all: true, status: "open", location: null, breakfast_name: null, breakfast_url: null, price: null },
  { id: "s-jcc", session_date: day(5), day: wd(day(5)), title: null, ride_kind: null, event_kind: "regular", bike_slots: JSON.stringify({ _time: "20:00-22:00" }),
    needs_approval: false, hide_queue: true, meet_url: null, paid_ride: true, open_to_all: true, status: "open", location: null, breakfast_name: null, breakfast_url: null, price: null },
  { id: "s-old", session_date: day(-12), day: wd(day(-12)), title: null, ride_kind: null, event_kind: "regular", bike_slots: JSON.stringify({ _time: "20:00-22:00" }),
    needs_approval: false, hide_queue: true, meet_url: null, paid_ride: true, open_to_all: true, status: "closed", location: null, breakfast_name: null, breakfast_url: null, price: null },
  { id: "s-cx", session_date: day(9), day: wd(day(9)), title: null, ride_kind: null, event_kind: "regular", bike_slots: JSON.stringify({ _time: "20:00-22:00" }),
    needs_approval: false, hide_queue: true, meet_url: null, paid_ride: true, open_to_all: true, status: "open", location: null, breakfast_name: null, breakfast_url: null, price: null },
  // a Saturday ride ahead that Sara has not booked (the rebuilt Experiences' "Book the next one")
  { id: "s-sat2", session_date: day(11), day: wd(day(11)), title: null, ride_kind: "saturday", event_kind: "community", bike_slots: JSON.stringify({ _time: "06:00-06:30" }),
    needs_approval: false, hide_queue: false, meet_url: null, paid_ride: false, open_to_all: true, status: "open", location: null, breakfast_name: null, breakfast_url: null, price: null },
];
const BOOKINGS = () => [
  { id: "e-sat1", session_id: "s-sat", session_date: day(2), session_day: wd(day(2)), status: "waiting", queue_num: 4, price: 0, paid: false, name: "Sara Khalid", type_preference: "Hybrid" },
  { id: "e-jcc1", session_id: "s-jcc", session_date: day(5), session_day: wd(day(5)), status: "waiting", queue_num: 11, price: 75, paid: false, name: "Sara Khalid", type_preference: "Hybrid", ticket_key: "0123456789abcdef0123456789abcdef" },
  { id: "e-old1", session_id: "s-old", session_date: day(-12), session_day: wd(day(-12)), status: "done", queue_num: 7, price: 75, paid: true, name: "Sara Khalid", type_preference: "Hybrid", rating_detail: {} },
  { id: "e-cx1", session_id: "s-cx", session_date: day(9), session_day: wd(day(9)), status: "cancelled", cancelled_by: "customer", queue_num: 3, price: 75, paid: false, name: "Sara Khalid", type_preference: "Hybrid" },
];
st = fresh();
// The distance leaderboards (tests-account/leaderboard.spec.ts): each board's rows, men and women apart; on Longest ride Sara
// (a woman) shares second place, with Silver; every row with its full name (2026-11-28), one with none.
const BOARD = (b, g) => {
  // All (2026-11-28): everyone ranked together, each medal the rider's own (the podium stays per gender)
  if (g === "all") return [...BOARD(b, "male"), ...BOARD(b, "female")].sort((x, y) => y.km - x.km).map((r, i, l) => ({ ...r, r: l.findIndex((z) => z.km === r.km) + 1 }));
  if (g === "male") return [{ r: 1, km: b === "lifetime" ? 3200 : 150, name: "Omar-Al_Harbi Khalid", medal: b === "longest" ? 1 : null, mine: false }, { r: 2, km: b === "lifetime" ? 2100 : 110, name: null, medal: b === "longest" ? 2 : null, mine: false }];
  if (b === "longest") return [{ r: 1, km: 120, name: "Noor Ahmed", medal: 1, mine: false }, { r: 2, km: 90.5, name: "Sara Khalid", medal: 2, mine: true }, { r: 2, km: 90.5, name: null, medal: null, mine: false }];
  return [{ r: 1, km: b === "lifetime" ? 1800 : 600, name: "Noor Ahmed", medal: null, mine: false }];
};
// the KAUST Triathlon post with its whole results (lib/results.ts readDetail)
const RR_LEGS = (s, b, r) => ({ run: r, bike: b, swim: s }); // as the database hands them back: shortest key first
const RR_CARD = { id: 7, event: "KAUST Triathlon", event_ar: "ترايثلون كاوست", title: "KAUST Triathlon results", title_ar: "نتائج ترايثلون كاوست", date: "2026-12-04",
  link: "https://my.raceresult.com/437828/results", photo: false, members_only: false, published_at: "2026-12-06T10:00:00Z", detailed: true };
const RR_DETAIL = {
  v: 1, source: "raceresult",
  contests: [
    { k: "oly", name: "Individual Olympic", name_ar: "أولمبي فردي", team: false, link: "https://my.raceresult.com/437828/results#3_A20A27",
      legs: ["swim", "bike", "run"], cert: "https://my.raceresult.com/437828/certificates?key={x}", d: "Olympic", d_ar: "أولمبي", book: "" },
    { k: "toly", name: "Team Olympic", name_ar: "أولمبي فرق", team: true, link: "https://my.raceresult.com/437828/results#4_B2663D", d: "Olympic", d_ar: "أولمبي" },
  ],
  rows: [
    { id: "rr1", x: "1057", k: "oly", b: "57", n: "Feher Moussa", ag: "M16-44", g: "M", r: 1, gr: 1, ar: 1, t: "1:58:16", legs: RR_LEGS(["23:18", "1:27 min/100m", 1, 1], ["1:01:36", "38.9 km/h", 1, 1], ["33:22", "3:23 min/km", 1, 1]) },
    { id: "rr2", x: "1059", k: "oly", b: "59", n: "Jack Strode", ag: "M16-44", g: "M", r: 2, gr: 2, ar: 2, t: "2:14:16", legs: RR_LEGS(["29:44", "1:50 min/100m", 3, 2], ["1:03:46", "37.6 km/h", 7, 6], ["40:46", "4:08 min/km", 2, 2]) },
    { id: "rr3", x: "1042", k: "oly", b: "42", n: "Christian Hessling", ag: "M16-44", g: "M", r: 3, gr: 3, ar: 3, t: "2:20:10", legs: RR_LEGS(["36:51", "2:13 min/100m", 21, 15], ["1:02:09", "38.6 km/h", 4, 4], ["41:10", "4:10 min/km", 3, 3]) },
    { id: "rr4", x: "1039", k: "oly", b: "39", n: "Bachir Nasr", ag: "M45-55", g: "M", r: 4, gr: 4, ar: 1, t: "2:23:01", legs: RR_LEGS(["32:50", "2:03 min/100m", 10, 3], ["1:06:10", "36.2 km/h", 13, 2], ["44:01", "4:27 min/km", 4, 1]) },
    { id: "rr5", x: "1051", k: "oly", b: "51", n: "Giulia Bennici", ag: "F16-44", g: "F", r: 5, gr: 1, ar: 1, t: "2:28:09", legs: RR_LEGS(["35:36", "2:10 min/100m", 17, 1], ["1:06:04", "36.3 km/h", 12, 1], ["46:29", "4:42 min/km", 11, 1]) },
    { id: "rr6", x: "1088", k: "oly", b: "88", n: "Sara Khalid", ag: "F16-44", g: "F", r: 6, gr: 2, ar: 2, t: "2:39:45", legs: RR_LEGS(["37:02", "2:15 min/100m", 22, 2], ["1:12:30", "33.1 km/h", 25, 2], ["50:13", "5:05 min/km", 18, 2]) },
    { id: "rr7", x: "1065", k: "oly", b: "65", n: "Malgorzata Chojnacka", ag: "F56+", g: "F", r: 7, gr: 3, ar: 1, t: "2:43:22", legs: RR_LEGS(["38:21", "2:19 min/100m", 23, 1], ["1:13:27", "32.6 km/h", 27, 1], ["51:34", "5:13 min/km", 20, 1]) },
    { id: "tm9", k: "toly", b: "9", n: "Too Fit to Quit", ag: "", g: "", r: 1, ar: 1, t: "2:10:11", legs: RR_LEGS(["26:58", "1:40 min/100m", 2, 2], ["1:02:59", "38.1 km/h", 1, 1], ["40:14", "4:04 min/km", 1, 1]) },
    { id: "tm10", k: "toly", b: "10", n: "Tri-RMC", ag: "", g: "", r: 2, ar: 2, t: "2:22:54", legs: RR_LEGS(["26:32", "1:39 min/100m", 1, 1], ["1:10:09", "34.2 km/h", 10, 10], ["46:13", "4:41 min/km", 4, 4]) },
  ],
};
// The big race: 230 finishers of one contest with six kilometre marks, every third a woman, three age groups, four
// countries; one row (m230) did not finish. The numbers the database would have counted (stats) are counted here.
const BIG_ID = 21;
const BIG_CARD = { id: BIG_ID, event: "Riyadh Marathon", event_ar: "ماراثون الرياض", title: "Riyadh Marathon 2026 results", title_ar: "نتائج ماراثون الرياض 2026", date: "2026-01-31",
  link: "https://example.com/riyadh-marathon", photo: false, members_only: false, published_at: "2026-12-08T10:00:00Z", detailed: true };
const BIG_LEGS = ["km5", "km10", "km21.1", "km30", "km40", "km42.2"];
const BIG_CONTESTS = [{ k: "fm", name: "Marathon", name_ar: "الماراثون", team: false, link: "https://example.com/riyadh-marathon#fm", legs: BIG_LEGS, d: "Marathon", d_ar: "ماراثون" }];
const hms = (x) => `${Math.floor(x / 3600)}:${pad(Math.floor((x % 3600) / 60))}:${pad(x % 60)}`;
const secOf = (t) => (/^\d{1,3}(:\d{1,2}){1,2}$/.test(String(t || "")) ? String(t).split(":").reduce((a, x) => a * 60 + Number(x), 0) : null);
const foldName = (v) => String(v || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const BIG_ROWS = Array.from({ length: 230 }, (_, i) => {
  const n = i + 1, g = n % 3 === 0 ? "F" : "M", t = 7800 + i * 37, dnf = n === 230;
  const km = [5, 10, 21.1, 30, 40, 42.2];
  let at = 0;
  const legs = {};
  if (!dnf) km.forEach((d, j) => { const seg = Math.round((t * (d - (km[j - 1] || 0))) / 42.2) + (j === 1 ? (n % 7) * 9 : 0); at += seg; legs[BIG_LEGS[j]] = [hms(seg), "", ((n * (j + 3)) % 229) + 1, null, hms(at)]; });
  return { id: `m${n}`, x: String(9000 + n), k: "fm", b: n % 50 === 0 ? "" : String(1000 + ((n * 7) % 997)), n: n === 88 ? "Sara Khalid" : `Runner ${String(n).padStart(3, "0")}`,
    g, ag: `${g}${n % 4 === 0 ? "40-49" : "18-39"}`, nat: ["SA", "EG", "FR", "KE"][n % 4], ...(dnf ? { t: "DNF" } : { r: n, gr: g === "F" ? n / 3 : n - Math.floor(n / 3), ar: Math.ceil(n / 4), t: hms(t), gt: hms(t + 20 + (n % 5)),
      p: `${Math.floor(t / 42.2 / 60)}:${pad(Math.round(t / 42.2) % 60)} min/km`, sp: `${(42.2 / (t / 3600)).toFixed(1)} km/h`, h1: hms(Math.floor(t / 2) - 60), h2: hms(Math.ceil(t / 2) + 60), st: "06:25:43", ft: "09:00:00" }), legs };
});
const BIG_STATS = (() => {
  const done = BIG_ROWS.filter((r) => r.r), st = { n: done.length, g: {}, nat: {}, ag: {}, ct: false, gt: true, p: true, b: true, legKs: BIG_LEGS, legs: {},
    win: { t: done[0].t, n: done[0].n }, avg: Math.round(done.reduce((a, r) => a + secOf(r.t), 0) / done.length), of: 250, gof: { F: 80, M: 170 } };
  for (const r of done) {
    st.g[r.g] = (st.g[r.g] || 0) + 1; st.nat[r.nat] = (st.nat[r.nat] || 0) + 1;
    const a = st.ag[r.ag] || (st.ag[r.ag] = { n: 0, win: secOf(r.t) }); a.n++;
  }
  for (const k of BIG_LEGS) { const best = done.reduce((a, r) => (secOf(r.legs[k][0]) < secOf(a.legs[k][0]) ? r : a)); st.legs[k] = { n: done.length, avg: Math.round(done.reduce((a, r) => a + secOf(r.legs[k][0]), 0) / done.length), t: best.legs[k][0], by: best.n }; }
  return { fm: st };
})();
// result_rows (rentals 20261208230000): a page as the database sorts and filters it
const bigRows = (a) => {
  if (Number(a.p_rid) !== BIG_ID) return { ok: false, error: "gone" };
  if (!a.p_id) return { ok: false, error: "signin" };
  const p = a.p && typeof a.p === "object" ? a.p : {}, off = Math.max(0, Number(p.off) || 0), lim = Math.max(1, Math.min(Number(p.lim) || 100, 200));
  const page = (rows) => ({ ok: true, total: rows.length, off, rows: rows.slice(off, off + lim) });
  const byTime = (x, y) => (secOf(x.t) ?? 1e9) - (secOf(y.t) ?? 1e9);
  if (Array.isArray(p.ids)) { const rows = BIG_ROWS.filter((r) => p.ids.includes(r.id)); return { ok: true, total: rows.length, off: 0, rows }; }
  if (p.fs) { const rows = BIG_ROWS.filter((r) => foldName(r.n).split(" ").sort().join(" ") === p.fs).slice(0, 10); return { ok: true, total: rows.length, off: 0, rows }; }
  const q = foldName(p.q);
  if (q) return page(BIG_ROWS.filter((r) => r.b === String(p.q).trim() || q.split(" ").every((w) => foldName(r.n).includes(w))).sort(byTime));
  if (!p.k) return { ok: false, error: "contest" };
  const g = String(p.g || "").toUpperCase(), nat = String(p.nat || "").toUpperCase(), sort = p.sort || "finish", desc = p.dir === "desc";
  const val = (r) => (sort === "finish" ? r.r ?? 2e9 : sort === "bib" ? (r.b ? Number(r.b) : null) : sort === "name" ? foldName(r.n) || null : sort === "nat" || sort === "ag" || sort === "g" ? r[sort] || null
    : sort === "t" || sort === "gt" ? secOf(r[sort]) : sort === "p" ? secOf(String(r.p || "").split(" ")[0]) : secOf(r.legs[sort]?.[0]));
  const place = (x, y) => (x.r ?? 2e9) - (y.r ?? 2e9);
  return page(BIG_ROWS.filter((r) => r.k === p.k && (!g || r.g === g) && (!p.ag || r.ag === p.ag) && (!nat || r.nat === nat)).sort((x, y) => {
    const u = val(x), v = val(y);
    if (u === null || v === null) return u === v ? place(x, y) : u === null ? 1 : -1;
    const d = typeof u === "number" ? u - v : u < v ? -1 : u > v ? 1 : 0;
    return (desc ? -d : d) || place(x, y);
  }));
};
// a link as my_results / results_popup hand it (_rr_link_card): the post, the contest, the row and how many finished
const rrCard = (l) => {
  const row = RR_DETAIL.rows.find((r) => r.id === l.row), rows = RR_DETAIL.rows.filter((r) => r.k === row.k);
  return { link: l.link, status: l.status, legs: l.legs, at: "2026-12-06T10:00:00Z",
    result: { id: 7, event: RR_CARD.event, event_ar: RR_CARD.event_ar, title: RR_CARD.title, title_ar: RR_CARD.title_ar, date: RR_CARD.date },
    contest: RR_DETAIL.contests.find((c) => c.k === row.k), row, n: rows.length, ng: rows.filter((r) => r.g && r.g === row.g).length,
    nag: rows.filter((r) => r.ag && r.ag === row.ag).length, first_t: rows.find((r) => r.r === 1)?.t ?? null };
};
// "This is me" (result_claim): a relay's row needs legs; Giulia Bennici's row (rr5) is someone else's; anything else waits
const RR_WRITES = {
  result_claim: (a) => {
    const row = RR_DETAIL.rows.find((r) => r.id === a.p_row);
    if (Number(a.p_rid) !== 7 || !row) return { ok: false, error: "gone" };
    const team = row.k === "toly", legs = team ? (a.p_legs || []).filter((k) => k in row.legs) : [];
    if (team && !legs.length) return { ok: false, error: "legs" };
    if (row.id === "rr5") return { ok: false, error: "taken" };
    const was = st.rrLinks.find((l) => l.row === row.id);
    if (was) return { ok: true, status: was.status, link: was.link };
    const link = 40 + st.rrLinks.length;
    st.rrLinks.push({ link, row: row.id, legs, status: "claimed" });
    return { ok: true, status: "claimed", link };
  },
  result_claim_cancel: (a) => { st.rrLinks = st.rrLinks.filter((l) => !(l.link === Number(a.p_link) && l.status === "claimed")); return { ok: true }; },
  result_link_seen: () => ({ ok: true }),
};
const WORK_LEVELS = [{ points: 5, pct: 50 }, { points: 10, pct: 100 }]; // what the work points buy
const READS = {
  results_list: () => ({ ok: true, items: [RR_CARD] }),
  result_get: (a) => (Number(a.p_rid) === 7
    ? { ok: true, item: { ...RR_CARD, body: "The KAUST Triathlon took place on Friday 4 December. Search your name or bib below.", body_ar: "", standings: [], photo_url: null, detail: RR_DETAIL,
      mine: a.p_id ? st.rrLinks.map(({ link, row, legs, status }) => ({ link, row, legs, status })) : [] } }
    : Number(a.p_rid) === BIG_ID
      ? { ok: true, item: { ...BIG_CARD, body: "", body_ar: "", standings: [], photo_url: null,
        detail: { v: 1, big: BIG_ID, contests: BIG_CONTESTS, stats: BIG_STATS, rows: a.p_id ? BIG_ROWS.filter((r) => st.rrLinks.some((l) => l.row === r.id)) : [] },
        mine: a.p_id ? st.rrLinks.filter((l) => BIG_ROWS.some((r) => r.id === l.row)).map(({ link, row, legs, status }) => ({ link, row, legs, status })) : [] } }
      : { ok: false, error: "gone" }),
  result_rows: bigRows,
  // results linked to the account (rentals 20261207003000): Sara's links (st.rrLinks), each as _rr_link_card makes it
  my_results: () => ({ ok: true, items: [...st.rrLinks].reverse().map(rrCard) }),
  distance_board: (a) => {
    const b = ["longest", "month", "lifetime", "year"].includes(a.p_board) ? a.p_board : "longest", g = a.p_gender === "female" || a.p_gender === "all" ? a.p_gender : "male";
    const rows = BOARD(b, g).map((r) => ({ ...r, mine: r.mine && !!a.p_id })), me = rows.find((r) => r.mine);
    return { ok: true, board: b, gender: g, rows, ...(a.p_id ? { me: { ...(me ? { r: me.r, km: me.km } : {}), member: true, gender: "female" } } : {}) };
  },
  customer_distances: () => ({ ok: true, best: 90.5, at: day(-3), lifetime: 640, year: 410.4, member: true, medal: 2, claims: st.claims, ...(st.scene.gpx ? { gpx: true } : {}) }),
  // the pictures of the sessions she rode (rentals 20261228110000): the scene's `albums`, {session: address}
  customer_ride_albums: () => ({ ok: true, items: st.scene.albums ?? {} }),
  customer_profile: () => [st.profile],
  customer_seen: () => null,
  customer_about: () => [st.about],
  customer_emergency: () => [st.emergency],
  customer_whatsapp: () => [st.whatsapp],
  customer_blood_type: () => st.blood,
  customer_sport: () => [st.sport],
  sport_option_list: () => [],
  customer_wallet: () => ({ balance: 70, rows: [{ id: 1, amount: 70, kind: "topup", created_at: `${day(-20)}T15:00:00Z` }] }),
  customer_referral: () => ({ ok: true, on: true, code: "K7MQ2X", joined: 2, rode: 1, earned: 0, rewards: [], referred: false, can_enter: false, pct: 50, days: 30 }),
  ambassador_mine: () => ({ ok: true, ambassador: false }),
  volunteer_me: () => ({ id: "c-test", hours: 6, status: "active", promote: false, open_count: 0, record: [{ id: 1, hours: 6, on: day(-30), title: "Saturday ride" }],
    mine: [{ id: "v1", title: "Blood Donation", date: day(8), time: "16:00", status: "accepted", cancelled: false }],
    points: { points: 7, levels: WORK_LEVELS } }),
  customer_work_points: () => ({ points: 7, levels: WORK_LEVELS, until: day(60), codes: [] }),
  customer_work_redeem: (a) => ({ ok: true, code: "WP-7K2M9QXD", pct: a.p_points >= 10 ? 100 : 50, expires_at: `${day(60)}T20:59:59Z` }),
  customer_purchases: () => [
    { id: "p1", at: `${day(-12)}T18:10:00Z`, name: "Water", category: "drinks", qty: 2, price: 3, pay: "paid", receipt_id: "r1", session_date: day(-12), session_title: null, voided: false, refunded: false },
    { id: "p2", at: `${day(-12)}T18:12:00Z`, name: "Energy bar", category: "food", qty: 1, price: 8, pay: "paid", receipt_id: "r1", session_date: day(-12), session_title: null, voided: false, refunded: false },
    { id: "p3", at: `${day(-40)}T17:00:00Z`, name: "Bike gloves", category: "gear", qty: 1, price: 45, pay: "paid", receipt_id: "r0", session_date: null, session_title: null, voided: false, refunded: true },
  ],
  customer_workshop_jobs: () => [
    { id: 42, ref: "W-0042", status: "confirmed", service: "Full service", preferred_date: day(3), preferred_time: "17:00", scheduled_for: null, lane: "dropoff", price_quoted: 150, price_final: null, bike: "Trek FX 3", created_at: `${day(-1)}T10:00:00Z` },
    { id: 17, ref: "W-0017", status: "completed", service: "Tune-up", preferred_date: day(-25), preferred_time: "18:00", scheduled_for: null, lane: "wait", price_quoted: 90, price_final: 90, bike: null, created_at: `${day(-27)}T10:00:00Z` },
  ],
  company_challenge_mine: () => ({ ok: true, rows: st.company, open: st.company.length > 0 }),
  calendar_link: () => ({ ok: false }),
  customer_deletion_request: (a) => {
    if (a.p_request === true) st.deletion = new Date().toISOString();
    if (a.p_request === false) st.deletion = null;
    return { requested_at: st.deletion };
  },
  customer_lockers: () => st.lockers.filter((l) => l.status !== "cancelled"),
  learn_ladder: () => (st.scene.learner ? {
    ok: true,
    skills: [
      { key: "b1", level: 1, name: { en: "Glide with both feet up", ar: "الانزلاق بالقدمين مرفوعتين" } }, { key: "b2", level: 1, name: { en: "Look ahead, not down", ar: "النظر إلى الأمام" } },
      { key: "p1", level: 2, name: { en: "Start from a stop", ar: "الانطلاق من التوقف" } }, { key: "p2", level: 2, name: { en: "Pedal in a straight line", ar: "التبديل في خط مستقيم" } },
      { key: "s1", level: 3, name: { en: "Turn in a wide circle", ar: "الدوران في دائرة واسعة" } }, { key: "s2", level: 3, name: { en: "Brake to a stop", ar: "الفرملة حتى التوقف" } },
      { key: "c1", level: 4, name: { en: "One lap of the circuit", ar: "لفة واحدة في الحلبة" } },
    ],
    learners: [
      { who: "self", name: null, lesson_at: `${day(-3)}T13:00:00Z`, feedback: "Great balance already. Keep your eyes up when you pedal.", ticked: { b1: `${day(-3)}T13:20:00Z`, b2: `${day(-3)}T13:30:00Z`, p1: `${day(-3)}T13:50:00Z` } },
      { who: "child", name: "Omar", lesson_at: `${day(-3)}T13:00:00Z`, feedback: "", ticked: {} },
    ],
  } : { ok: true, skills: [], learners: [] }),
  customer_consents: (a) => {
    if (a.p_ride_news === true || a.p_ride_news === false) st.rideNews = a.p_ride_news;
    return { privacy_version: "2026-11-18", privacy_at: `${day(-30)}T10:00:00Z`, ride_news: st.rideNews, ride_news_at: `${day(-30)}T10:00:00Z` };
  },
  customer_updates_unread: () => ({ ok: true, n: st.updates.filter((u) => !u.read).length, comm: 0 }),
  customer_updates: () => {
    const rows = st.updates.map(({ read, ...u }) => ({ ...u, unread: !read }));
    st.updates.forEach((u) => { u.read = true; });
    return { ok: true, rows };
  },
  testimonial_mine: () => ({ ok: true, on: st.scene.tmAsk, names: { full: "Sara Khalid", short: "Sara K." }, since: { year: 2025, rides: 1 }, items: [],
    ask: st.scene.tmAsk && !st.tmAnswered ? { entry_id: "e-old1", body: "The best evening at the circuit, the team made sure everyone felt safe and had fun.", rating: 10, date: day(-12), about: "session", title: null, title_ar: null } : null }),
  customer_fix_fields: () => (st.scene.owes ? ["birth_date", "whatsapp"] : []),
  hub_pulse: () => ({ ok: true, member: st.scene.member, dot: false, me: null, goals: [], fresh: [] }),
  my_bookings: () => st.bookings,
  customer_care_mine: () => st.care.mine,
  public_rider_score: () => ({ pct: 94, n: 180 }),
  list_sessions: (_a, q) => {
    const d = decodeURIComponent(q);
    const ids = /id=in\.\(([^)]*)\)/.exec(d)?.[1]?.split(",") ?? /[?&]id=eq\.([^&]+)/.exec(d)?.[1]?.split(",") ?? null;
    return sessionsNow().filter((s) => !ids || ids.includes(s.id));
  },
  community_member: () => false,
  customer_helper_path: () => ({ ok: true, member: false }),
  customer_my_badges: () => [...(st.scene.freshBadge ? [{ slug: "spirit", at: st.badgeAt, note: "For helping a new rider all evening." }] : []),
    ...(st.goal?.reached ? [{ slug: "goal_reached", icon: "target", color: "green", system: true, at: `${day(0)}T00:30:00Z`, note: null }] : [])],
  customer_badge_requests: () => [],
  customer_vl_teams: () => [],
  customer_goal: () => goalNow(),
};
const goalNow = () => ({ ok: true, goal: st.goal && (st.goal.reached || st.goal.ends_on >= day(0)) ? st.goal : null, season_end: st.season ?? null, today: day(0), new_badge: false });
const WRITES = {
  customer_goal_set: (a) => {
    const run = goalNow().goal?.reached === false ? st.goal : null, done = run?.done ?? 0;
    if (a.p_target <= done) return { ok: false, error: "low", done };
    st.goal = { target: a.p_target, done, starts_on: run?.starts_on ?? day(0), ends_on: a.p_ends, reached: false };
    return goalNow();
  },
  customer_goal_clear: () => { st.goal = null; return goalNow(); },
  public_feedback_send: () => st.care.fb,
  customer_distance_claim: (a) => {
    if (st.claims.filter((c) => c.status === "pending").length >= 3) return { ok: false, error: "limit" };
    if (!(a.p_km >= 1 && a.p_km <= 99999)) return { ok: false, error: "km" }; // no maximum since 2026-11-28
    const id = 100 + st.claims.length;
    st.claims.unshift({ id, kind: a.p_kind, km: a.p_km, d: a.p_date, from: a.p_from, status: "pending", source: "claim", reply: null, at: new Date().toISOString() });
    return { ok: true, id };
  },
  customer_distance_withdraw: (a) => {
    const n = st.claims.length;
    st.claims = st.claims.filter((c) => !(c.id === a.p_claim && c.status === "pending" && c.source === "claim"));
    return st.claims.length < n ? { ok: true } : { ok: false, error: "gone" };
  },
  customer_update_profile: (a) => {
    const map = { p_name: "name", p_email: "email", p_phone: "phone", p_height: "height", p_type_preference: "type_preference", p_birth_date: "birth_date", p_country: "country", p_city: "city", p_nationality: "nationality" };
    for (const [k, col] of Object.entries(map)) if (k in a) st.profile[col] = a[k];
    return true;
  },
  customer_set_about: (a) => {
    st.about.profession = a.p_profession ?? ""; st.about.workplace = a.p_workplace ?? "";
    if (a.p_heard_from) st.about.heard_from = a.p_heard_from;
    if (a.p_gender) st.profile.gender = a.p_gender;
    return true;
  },
  customer_set_socials: (a) => { st.profile.socials = a.p_socials; return true; },
  customer_set_photo: (a) => { st.profile.photo = a.p_photo; return true; },
  customer_set_whatsapp: (a) => { st.whatsapp = { phone: st.profile.phone, whatsapp_same: a.p_same, whatsapp: a.p_same ? null : a.p_phone }; return true; },
  customer_set_emergency: (a) => { Object.assign(st.emergency, { emergency_name: a.p_name, emergency_phone: a.p_phone, emergency_relation: a.p_relation }); return true; },
  customer_set_emergency2: (a) => { Object.assign(st.emergency, { emergency2_name: a.p_name, emergency2_phone: a.p_phone, emergency2_relation: a.p_relation }); return true; },
  customer_set_blood_type: (a) => { st.blood = a.p_type ?? null; return true; },
  customer_change_password: (a) => (a.p_current === "wrong-one" ? "BAD_PASSWORD" : "0123456789abcdef0123456789abcdef0123456789abcdef"),
  company_challenge_join: (a) => {
    if (a.p_code !== "ACME2026") return { ok: false, error: "code" };
    st.company = [{ id: 1, company: "Acme", starts_on: day(-3), ends_on: day(25), state: "on", team: null, sessions: null, mine: 0, badge: false }];
    return { ok: true, joined: 1, rows: st.company, open: true };
  },
  testimonial_old_answer: (a) => {
    if (st.tmAnswered) return { ok: false, error: "done" };
    if (a.p_yes && !a.p_consent) return { ok: false, error: "consent" };
    st.tmAnswered = a.p_yes ? "yes" : "no";
    return { ok: true, id: a.p_yes ? 12 : null };
  },
  hub_seen: () => null,
  customer_handoff_create: () => "0123456789abcdef0123456789abcdef0123456789abcdef",
};

// asked by the page itself too (answer_suggestions, the pop-ups' words): another origin than the site's
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,HEAD,OPTIONS,PATCH", "Access-Control-Expose-Headers": "content-range" };
const send = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json", ...CORS });
  res.end(body === undefined ? "" : JSON.stringify(body));
};

createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  let raw = "";
  req.on("data", (c) => { raw += c; });
  req.on("end", () => {
    if (req.method === "OPTIONS") return send(res, 204);
    if (url.pathname === "/__reset") {
      let scene = "", wait = "";
      try { ({ scene = "", wait = "" } = raw ? JSON.parse(raw) : {}); } catch { scene = ""; }
      st = scene === "manage" ? manageScene() : scene === "xp" ? xpScene() : fresh();
      for (const b of st.bookings) if (b.id === wait) b.status = "waitlist"; // one row of a party left on the waitlist
      return send(res, 200, { ok: true });
    }
    // POST /__tix {sessions, bookings}: these sessions and bookings alone (the ticket look compared with the booking app's)
    if (url.pathname === "/__tix") {
      try { const o = JSON.parse(raw || "{}"); st = fresh(); st.tix = o.sessions || []; st.bookings = o.bookings || []; st.lockers = []; } catch { /* as it was */ }
      return send(res, 200, { ok: true });
    }
    if (url.pathname === "/__goal") { try { const o = JSON.parse(raw || "{}"); st.goal = o.goal ?? null; st.season = o.season ?? null; } catch { /* as it was */ } return send(res, 200, goalNow()); }
    if (url.pathname === "/__scene") { try { Object.assign(st.scene, JSON.parse(raw || "{}")); } catch { /* the scene as it was */ } return send(res, 200, st.scene); }
    if (url.pathname === "/__state") return send(res, 200, st);
    if (url.pathname === "/__fn") { try { st.fn = { ...st.fn, ...JSON.parse(raw || "{}") }; } catch { /* as it was */ } return send(res, 200, { ok: true }); }
    if (url.pathname === "/rest/v1/site_content" && CONTENT.length) return send(res, 200, CONTENT);
    if (url.pathname === "/rest/v1/ride_prices") return send(res, 200, RIDE_PRICES);
    if (url.pathname === "/__care") {
      try { const o = JSON.parse(raw || "{}"); if (typeof o.fb === "string") st.care.fb = o.fb; if (Array.isArray(o.mine)) st.care.mine = o.mine; } catch { /* the scene as it was */ }
      return send(res, 200, st.care);
    }
    if (url.pathname === "/__rr") { try { const o = JSON.parse(raw || "{}"); if (Array.isArray(o.links)) st.rrLinks = o.links; } catch { /* as it was */ } return send(res, 200, st.rrLinks); }
    if (url.pathname === "/__merch") {
      try {
        const o = JSON.parse(raw || "{}");
        if ("tier" in o) st.merch.tier = o.tier;
        if ("open" in o) st.merch.open = o.open;
        if ("ktri" in o) st.merch.ktri = o.ktri;
        if (Array.isArray(o.orders)) st.merch.orders = o.orders;
        if (o.look && typeof o.look === "object") st.merch.look = o.look;
        if (o.looks && typeof o.looks === "object") st.merch.looks = o.looks;
      } catch { /* the scene as it was */ }
      return send(res, 200, st.merch);
    }
    if (url.pathname === "/__survey") {
      try {
        const o = JSON.parse(raw || "{}"), sv = st.survey;
        for (const k of ["on", "status", "featured", "audience", "split", "member", "rate"]) if (k in o) sv[k] = o[k];
        if (o.settings && typeof o.settings === "object") sv.settings = o.settings;
        if (o.def && typeof o.def === "object") sv.def = { ...sv.def, ...o.def };
        if ("resp" in o) sv.resp = o.resp;
        if (o.reach && typeof o.reach === "object") sv.reach = { ...sv.reach, ...o.reach };
      } catch { /* the scene as it was */ }
      return send(res, 200, st.survey);
    }
    const m = /^\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(url.pathname);
    if (m) {
      let a = {};
      try { a = raw ? JSON.parse(raw) : {}; } catch { a = {}; }
      const fn = m[1];
      if (st.fn && fn in st.fn) { st.writes.push({ fn, a }); const bad = st.fn[fn]?.__status; if (bad) return send(res, bad, { message: "failed" });
        const v = st.fn[fn];
        // sessions a spec gives, by the status the site asks for: the listed ones, or the rest (one called off is closed)
        if (fn === "list_sessions" && Array.isArray(v)) return send(res, 200, v.filter((s) => !/status=(?:not\.)?in\./.test(url.search) || /status=not\.in\./.test(url.search) === !["open", "full"].includes(s.status)));
        return send(res, 200, v);
      }
      if (fn in WRITES) { st.writes.push({ fn, a }); return send(res, 200, WRITES[fn](a)); }
      if (fn in RR_WRITES) { st.writes.push({ fn, a }); return send(res, 200, RR_WRITES[fn](a)); }
      if (fn in MERCH) { if (fn.includes("_order") || fn.includes("_cancel")) st.writes.push({ fn, a: { ...a, p_proof: a.p_proof ? "<proof>" : a.p_proof } }); return send(res, 200, MERCH[fn](a)); }
      if (fn in SURVEY) return send(res, 200, SURVEY[fn](a));
      if (fn in MANAGE_WRITES) { st.writes.push({ fn, a }); return send(res, 200, MANAGE_WRITES[fn](a)); }
      if (fn in MANAGE_READS) return send(res, 200, MANAGE_READS[fn](a));
      if (fn in READS) return send(res, 200, READS[fn](a, url.search));
      return send(res, 404, { code: "PGRST202", message: `Could not find the function public.${fn}` });
    }
    // the add-ons' items (the inventory, which anyone may read), with the stock the scene's writes moved
    if (url.pathname === "/rest/v1/inventory") {
      const ids = /id=in\.\(([^)]*)\)/.exec(decodeURIComponent(url.search))?.[1]?.split(",") ?? [];
      return send(res, 200, st.mscene === "manage" ? ITEMS.filter((x) => ids.includes(x.id)).map((x) => ({ ...x, qty: st.stock[x.id] ?? x.qty })) : []);
    }
    if (url.pathname.startsWith("/rest/v1/")) return send(res, 200, []);
    if (url.pathname.startsWith("/storage/v1/object/photos/")) return send(res, 200, { Key: url.pathname });
    return send(res, 404, { message: "not here" });
  });
}).listen(PORT, "127.0.0.1", () => console.log(`stub account db on ${PORT}`));
