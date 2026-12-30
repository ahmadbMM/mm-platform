import { codeReady, ksaAt, meetHeld, rideEndsAt, type TicketRow, type TicketSession } from "./tickets";
import { comingMoments } from "./still-coming";
import { ALSO_TYPES, BRING, type BringKey } from "./ticket-plus-read";
import { claimToken } from "./claim";
import { ENTRY_ID } from "./rating";
import { SESSION_ID } from "./waiver";

// The rules of what the ticket, My Bookings and the pop-ups say since the enhancements of 2026-12-25, each the booking app's
// own (named with it): the waitlist's answers, a doubtful day's "On tonight", a group's own line and where it gathers, what to
// bring, a bike set aside, one of a party who cannot come, a place staff wrote up, a rider's own ticket sent to them. Plain
// logic, so it can be tested; what the database does not carry yet says nothing.

const HOUR = 3600e3;
const off = (s: TicketSession | undefined) => !!s?.calledOff;

// ── The waitlist ──
/** No place opened (_wtNone): everyone of the booking waits, and staff closed the waitlist or the session is over. Never while
 *  a place is on offer, nor on a ride called off, nor before a ride staff approve has its list out. */
export function wlNone(rows: readonly TicketRow[], s: TicketSession | undefined, now: number, offer = false): boolean {
  if (!s || off(s) || !rows.length || !rows.every((r) => r.status === "waitlist")) return false;
  return ((!!s.wlClosed && !offer) || now >= rideEndsAt(s)) && (!s.approval || s.published);
}
/** While "I'm here" may be said (_wtHereWin): from the time to turn up until an hour after the start. */
export function hereWindow(s: TicketSession | undefined, now: number): boolean {
  const m = s && !s.approval && !off(s) ? comingMoments(s) : null;
  return !!m && now >= Math.min(m.go, m.st) && now < m.st + HOUR;
}
/** "I'm here" on a ticket (_wtHereHtml): the button, said already, or a place that came since ("Go to the desk"). */
export function hereView(rows: readonly TicketRow[], s: TicketSession | undefined, now: number): { state: "ask" | "here" | "go"; id: string } | null {
  if (!hereWindow(s, now) || wlNone(rows, s, now)) return null;
  const go = rows.find((r) => r.status === "waiting" && r.promotedAt && r.hereAt);
  if (go) return { state: "go", id: go.id };
  const w = rows.filter((r) => r.status === "waitlist" && r.hereAt !== undefined);
  return w.length ? { state: w.some((r) => r.hereAt) ? "here" : "ask", id: w[0].id } : null;
}
/** The places the waitlist gave that the rider has not answered (_wtSeat): the rows of one ride that say "You have a place". */
export function newSeats(rows: readonly TicketRow[], s: TicketSession | undefined, now: number): TicketRow[] {
  if (!s || off(s) || now >= rideEndsAt(s)) return [];
  return rows.filter((r) => r.status === "waiting" && !!r.promotedAt && r.wlToldAt === null && codeReady([r], s));
}
/** The other types one waiting rider may say they would also take, with their price: never Any, never one they hold, never a
 *  dearer one than a paid booking already paid (_wtTys, _wtAlsoRow). */
export function alsoTypes(own: string, types: readonly { type: string; left?: number; price: number | null }[], paid: { price: number } | null): { type: string; free: boolean; price: number }[] {
  if (!["Road", "Hybrid", "Mountain", "Gravel", "Road Carbon"].includes(own)) return [];
  const mine = types.find((t) => t.type === own)?.price ?? 0;
  return ALSO_TYPES.flatMap((k) => { const t = types.find((x) => x.type === k); return !t || k === own || t.left == null || (paid && (t.price ?? 0) > Math.max(paid.price, mine)) ? [] : [{ type: k, free: t.left > 0, price: t.price ?? 0 }]; });
}
/** Metres between a phone and the venue; near enough within 1,200 of them, less what the phone is unsure of (_wtNear). */
export function atVenue(at: { lat: number; lng: number; accuracy: number }, pin: string): boolean | null {
  const [a, b] = pin.split(",").map(Number), r = Math.PI / 180;
  const m = Math.hypot((at.lat - a) * r, (at.lng - b) * r * Math.cos(a * r)) * 6371e3;
  return Number.isFinite(m) ? m - Math.min(500, at.accuracy || 0) <= 1200 : null;
}

// ── The day ──
/** What the ticket says of a ride that is on or changed (_rsTxt): "On tonight" once staff said it is on. */
export function rideSaid(s: TicketSession | undefined, today: string, now: number, w: { rsOn: string; rsOnNight: string; rsOnDay: string; rsMoved: string; rsShortened: string }): string {
  if (!s?.said || off(s)) return "";
  if (s.said !== "on") return s.said === "moved" ? w.rsMoved : w.rsShortened;
  if (s.date < today || now >= rideEndsAt(s)) return "";
  if (s.date > today) return w.rsOn;
  const h = Number((s.times?.[0] ?? "").split(":")[0]);
  return s.times && (h >= 17 || h < 5) ? w.rsOnNight : w.rsOnDay;
}
type GroupWords = { names: Record<string, string>; pace: string; km: (n: string) => string };
const n1 = (n: number) => String(Math.round(n * 100) / 100);
/** A rider's group in one line (_rgFacts): its name, its distance and its pace, as staff set them. */
export function groupFacts(s: TicketSession | undefined, g: string | null | undefined, w: GroupWords, usual: Record<string, number>): string[] {
  if (!s || (s.kind !== "saturday" && s.kind !== "fri")) return [];
  const one = s.kind === "fri" && s.one, pace = (k: string) => (s.groups?.[k]?.p ? w.pace.replace("{0}", n1(s.groups[k].p)) : "");
  if (one) return [s.kms?.all ? w.km(n1(s.kms.all)) : "", pace("all")].filter(Boolean);
  if (!g || !(s.kind === "fri" ? ["f60", "f80"] : ["beg", "int"]).includes(g)) return [];
  const km = s.kms?.[g] ?? usual[g], k = km ? w.km(n1(km)) : "", name = w.names[g] ?? "";
  return (s.kind === "fri" ? [k, pace(g) || name] : [name, k, pace(g)]).filter(Boolean);
}
/** Where the rider's groups gather (_tkGatherHtml, _rgGather): told from six the evening before, to riders with a place, never
 *  while the meeting point is still held back. `status`: whose, the riders still to come or the ones checked in. */
export function gatherAt(rows: readonly TicketRow[], s: TicketSession | undefined, now: number, ar: boolean, status: "waiting" | "active"): { group: string; text: string }[] {
  if (!s?.groups || off(s) || s.one || meetHeld(s, now) || now < ksaAt(s.date, "18:00") - 24 * HOUR) return [];
  const gs = [...new Set(rows.filter((r) => r.status === status && (status === "active" || codeReady([r], s))).map((r) => r.rideGroup))];
  return gs.flatMap((g) => { const x = g ? s.groups?.[g] : null, text = x ? (ar ? x.ar || x.en : x.en || x.ar) : ""; return g && text ? [{ group: g, text }] : []; });
}
/** What to bring (_brgListHtml): the date's own ticks, else the kind's usual ones. Lights and a tube are for a rider's own
 *  bike: apart, under their own heading, unless everybody rides their own. `rows` null: a page's Details, for everybody. */
export function bringList(s: { kind: string; bikes: boolean; free: boolean; approval: boolean; bring?: BringKey[] } | undefined, usual: Readonly<Record<string, BringKey[]>>, rows: readonly Pick<TicketRow, "type" | "paid" | "price">[] | null, priced = false): { all: BringKey[]; own: BringKey[] } {
  if (!s) return { all: [], own: [] };
  const own = (rows ?? []).filter((r) => r.type === "Own").length, together = !s.bikes || (!!rows && own === rows.length);
  const pay = !s.free && s.kind !== "blood" && s.kind !== "fri" && (rows ? !s.approval && rows.some((r) => !r.paid && r.price > 0) : s.kind !== "vlap" && priced);
  const mine = (k: BringKey) => k === "lights" || k === "tube";
  const keys = (s.bring ?? (Object.hasOwn(usual, s.kind) ? usual[s.kind] : [])).filter((k) => (k === "pay" ? pay : !mine(k) || s.bikes || s.kind === "fri"));
  return { all: BRING.filter((k) => keys.includes(k) && (together || !mine(k))), own: !together && (!rows || own) ? BRING.filter((k) => keys.includes(k) && mine(k)) : [] };
}
/** A bike set aside for a rider (_saTxt), or "" : its number, its name, or that one is. */
export function setAside(r: TicketRow, s: TicketSession | undefined, name: string | null | undefined, w: { tkSaN: string; tkSaNm: string; tkSaAny: string }): string {
  if (!r.reserved || r.status !== "waiting" || !s || off(s) || !codeReady([r], s)) return "";
  if (!r.bikeId) return r.reservedNo ? w.tkSaN.replace("{0}", r.reservedNo) : w.tkSaAny;
  const no = /^(?:bike\s*)?#?\s*(\d{1,4})$/i.exec((name ?? "").trim());
  return no ? w.tkSaN.replace("{0}", no[1]) : name ? w.tkSaNm.replace("{0}", name) : w.tkSaAny;
}

// ── A bike type that ran out ──
/** The booked types staff closed on the night (the owner's option 57, 2026-12-30): said on the ticket on the circuit night's own
 *  day, until it is over, to a rider still to come. Never for a rider on the waitlist, one with a bike already set aside, or
 *  one on their own bike; a type is named, never how many bikes or riders. */
export function typesOut(rows: readonly Pick<TicketRow, "status" | "type" | "reserved" | "bikeId">[], s: TicketSession | undefined, today: string, now: number): string[] {
  if (!s?.closedTypes?.length || s.kind !== "jcc" || s.date !== today || off(s) || now >= rideEndsAt(s)) return [];
  return [...new Set(rows.filter((r) => r.status === "waiting" && !r.reserved && !r.bikeId && r.type !== "Own" && s.closedTypes?.includes(r.type)).map((r) => r.type))];
}
/** Whether another of our bikes may be taken instead: a type this account is offered that staff did not close and, where the
 *  places are counted by type (`left`), one with a place left. */
export function typeOpen(offered: readonly string[], closed: readonly string[], left: readonly { type: string; left?: number }[]): boolean {
  return offered.some((k) => { const n = left.find((x) => x.type === k)?.left; return k !== "Own" && k !== "Any" && k !== "Kids" && !closed.includes(k) && (n === undefined || n > 0); });
}

// ── One of you can't come ──
/** Whether one place of a party may be given up alone (_crSplit): never on a ride staff approve, a run, a race, the blood
 *  drive or the triathlon's own, whose bookings are one whole. */
export const splitable = (rows: readonly Pick<TicketRow, "partner">[], s: Pick<TicketSession, "kind" | "approval"> | undefined): boolean =>
  rows.length > 1 && !!s && !s.approval && !rows.some((r) => r.partner)
  && !["runher", "defe5k", "rm10k", "vlap", "arena", "t100r", "blood", "ktri", "ktbus", "saturday", "farm", "snd96"].includes(s.kind);
/** The kinds whose cancelled booking is not brought back (_cxCan): a race's and the blood drive's own details were given with it. */
export const NOT_BACK: ReadonlySet<string> = new Set(["vlap", "arena", "blood"]);
/** Whether Book again stands on a booking the rider cancelled (_cxCan): the ride is still ahead and takes bookings, and staff
 *  did not close it as full. `listed`: the date among those this visitor is listed now, for whether it is only a waitlist. */
export function mayReturn(s: TicketSession | undefined, now: number, open: boolean): boolean {
  return !!s && open && !off(s) && !NOT_BACK.has(s.kind) && now < rideEndsAt(s);
}
/** Whether another rider's ticket may be sent (_rktOk): not a private ride or a members' one (`open`), a race, the transport
 *  or the blood drive: the page a link opens would show nothing. */
export const sendable = (s: Pick<TicketSession, "kind" | "open"> | undefined): boolean => !!s?.open && !["arena", "ktbus", "blood"].includes(s.kind);
/** The rows whose ticket may be sent: every rider with a place or on the waitlist but the account's own. */
export function sendRows(rows: readonly TicketRow[], s: TicketSession | undefined, account: string): string[] {
  if (rows.length < 2 || !s || !sendable(s)) return [];
  const live = rows.filter((r) => ["waiting", "waitlist", "active"].includes(r.status)), key = (x: string) => x.trim().toLowerCase();
  const mine = live.find((r) => key(r.name) === key(account)) ?? [...live].sort((a, b) => (a.queueNum ?? 1e9) - (b.queueNum ?? 1e9))[0];
  return live.filter((r) => r !== mine && !(r.approval && r.approval !== "approved") && !(s.approval && !s.published)).map((r) => r.id);
}
/** "Free 2 places" in the language's own count form. */
export function freeN(w: { crFree_one: string; crFree_two: string; crFree_few: string; crFree_many: string; crFree_other: string }, n: number, locale: string): string {
  let k = "other";
  try { k = new Intl.PluralRules(locale).select(n); } catch { /* the general form */ }
  const t = k === "one" ? w.crFree_one : k === "two" ? w.crFree_two : k === "few" ? w.crFree_few : k === "many" ? w.crFree_many : w.crFree_other;
  return t.replace("{0}", String(n));
}

// ── A place staff wrote up ──
export const TICKS = ["toilets", "prayer", "water", "changing", "showers", "lockers", "parking", "seats", "stepfree", "firstaid"] as const;
export type Tick = (typeof TICKS)[number];
export type Place = { id: string; name: string; nameAr: string; note: string; noteAr: string; photo: string; ticks: Tick[]; pin: string | null; url: string | null; park: string | null };
const S = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const https = (v: unknown) => (/^https:\/\/\S+$/i.test(S(v)) ? S(v) : null);
const pinOf = (a: unknown, b: unknown) => { const x = a == null || a === "" ? NaN : Number(a), y = b == null || b === "" ? NaN : Number(b); return Math.abs(x) <= 90 && Math.abs(y) <= 180 ? `${x},${y}` : null; };
export const mapsDir = (pin: string) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(pin)}`;
export const appleDir = (pin: string) => `https://maps.apple.com/?daddr=${encodeURIComponent(pin)}&dirflg=d`;
/** session_places' answer, by id; empty for a database without it or a refusal. */
export function placesOf(data: unknown): Map<string, Place> {
  const d = data && typeof data === "object" ? (data as { ok?: unknown; rows?: unknown }) : null, out = new Map<string, Place>();
  for (const x of d?.ok === true && Array.isArray(d.rows) ? (d.rows as Record<string, unknown>[]) : []) {
    const id = typeof x?.id === "number" ? String(x.id) : S(x?.id);
    if (!id || !(S(x.name) || S(x.name_ar))) continue;
    const pin = pinOf(x.lat, x.lng), pp = pinOf(x.park_lat, x.park_lng);
    out.set(id, { id, name: S(x.name) || S(x.name_ar), nameAr: S(x.name_ar), note: S(x.note), noteAr: S(x.note_ar), photo: https(x.photo) ?? "",
      ticks: TICKS.filter((k) => Array.isArray(x.ticks) && x.ticks.includes(k)), pin, url: https(x.url) ?? (pin ? mapsDir(pin) : null), park: https(x.park_url) ?? (pp ? mapsDir(pp) : null) });
  }
  return out;
}
/** Whether a place says more than where it is (_plRich): only then is there a pop-up before the map. */
export const richPlace = (p: Place | null | undefined): p is Place => !!p && !!(p.photo || p.park || p.note || p.noteAr || p.ticks.length);

// ── The answers of the ticket's own route (app/api/account/ticket) ──
export type TicketAsk =
  | { do: "told"; ids: string[]; coming: boolean } | { do: "state"; ids: string[] } | { do: "here"; id: string; here: boolean; ok: boolean | null }
  | { do: "also"; id: string; also: Record<string, string> | null } | { do: "time"; id: string; time: string | null }
  | { do: "seen"; session: string; at: string } | { do: "link"; id: string; fresh: boolean } | { do: "unlink"; id: string };
const isId = (v: unknown): v is string => typeof v === "string" && ENTRY_ID.test(v);
const idList = (v: unknown): string[] | null => (Array.isArray(v) && v.length > 0 && v.length <= 20 && v.every(isId) ? [...new Set(v)] : null);
/** What the ticket posts, read safely; null for a body it cannot take. */
export function ticketAsk(body: unknown): TicketAsk | null {
  const b = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  const ids = idList(b.ids), id = isId(b.id) ? b.id : "";
  if (b.do === "told") return ids ? { do: "told", ids, coming: b.coming === true } : null;
  if (b.do === "state") return ids ? { do: "state", ids } : null;
  if (b.do === "seen") return typeof b.session === "string" && SESSION_ID.test(b.session) && typeof b.at === "string" && b.at.length <= 40 && Number.isFinite(Date.parse(b.at)) ? { do: "seen", session: b.session, at: b.at } : null;
  if (!id) return null;
  if (b.do === "here") return typeof b.here === "boolean" ? { do: "here", id, here: b.here, ok: typeof b.ok === "boolean" ? b.ok : null } : null;
  if (b.do === "time") return b.time === null || (typeof b.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)) ? { do: "time", id, time: b.time } : null;
  if (b.do === "link") return { do: "link", id, fresh: b.fresh === true };
  if (b.do === "unlink") return { do: "unlink", id };
  if (b.do !== "also") return null;
  if (b.also === null) return { do: "also", id, also: null };
  const a = b.also && typeof b.also === "object" && !Array.isArray(b.also) ? Object.entries(b.also as Record<string, unknown>) : null;
  if (!a || !a.every(([k, v]) => (ALSO_TYPES as readonly string[]).includes(k) && typeof v === "string" && /^(|XS|S|M|L|XL)$/.test(v))) return null;
  return { do: "also", id, also: a.length ? (Object.fromEntries(a) as Record<string, string>) : null };
}
/** The database's own refusals the ticket has words for or acts on; "denied" is a sign-in that ended. */
const SAID = ["gone", "late", "early", "bad", "busy"];
/** Its answer as the route gives it: only what the page reads. A link's code goes to the account that made it alone. */
export function ticketAnswer(kind: TicketAsk["do"], data: unknown): { ok: true; [k: string]: unknown } | { ok: false; error: string } {
  const d = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  if (d?.ok !== true) { const e = S(d?.error); return { ok: false, error: e === "denied" ? "signin" : SAID.includes(e) ? e : "generic" }; }
  if (kind === "link") return /^[0-9a-f]{48}$/.test(S(d.code)) ? { ok: true, code: d.code } : d.open === true ? { ok: true, open: true } : { ok: false, error: "generic" };
  if (kind === "also") return { ok: true, status: S(d.status) };
  if (kind === "time") return { ok: true, at: S(d.come_time) || null };
  if (kind === "state") return { ok: true, rows: (Array.isArray(d.rows) ? (d.rows as Record<string, unknown>[]) : []).map((r) => {
    const o = r?.offer && typeof r.offer === "object" ? (r.offer as Record<string, unknown>) : null;
    return { id: S(r?.id), session: S(r?.session_id), status: S(r?.status), closed: r?.closed === true, type: S(r?.type_preference), offer: o ? claimToken(o.token) : null };
  }) };
  return { ok: true };
}
