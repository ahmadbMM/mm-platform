import { stayText, type Stay } from "@/lib/alula";
import { typeOffered } from "@/lib/bike-kinds";
import { faresOf } from "@/lib/biz";
import { notOpenYet, opensAt, type BookingWindow } from "@/lib/booking-window";
import { eventCards, fillTimes, infoPlace, rentsBikes } from "@/lib/event-info";
import { farmForMembers } from "@/lib/farm";
import { heldState } from "@/lib/held";
import { KTRI_REG_URL, ktriOut } from "@/lib/ktri";
import { KTB_PRICE } from "@/lib/ktbus";
import { mfAt } from "@/lib/members-first";
import { vlConfig, vlKamin, vlPayLine } from "@/lib/vlap";
import { oneTime, sessionName, upcoming, type RideKind, type RideOther, type RidePrice, type RideSession } from "@/lib/rides";
import { intlOf } from "@/i18n/locales";
import { eventCity, type EventCity } from "@/lib/structured-data";
import { SG_KINDS } from "@/lib/session-gender";
import type { BringKey, OffReason, Privacy } from "@/lib/ticket-plus-read";
import { clockSpan } from "@/lib/clock";
import { dayWord, fmtClock, fmtDayNoYear, meetHeld, type TicketRow, type VenueWords } from "@/lib/tickets";
import { xpKindFor, xpKindOf, xpKindsOfCard, xpSeenBy, type XpKind, type XpSlug, type XpUnit } from "./kinds";

// One session record (the owner's pick XF20, 2026-12-01): what every row, hero, kind page, share preview and
// structured-data block of the rebuilt Experiences reads, and nothing else. It is made from the session as the booking
// system gives it (lib/rides.ts RideSession, read once by loadRides) and what staff say of its kind (lib/xp/facts.ts),
// for one visitor: who may see it, what they hold on it, what it costs them. Plain logic, so it can be tested; the reads
// are lib/xp/load.ts's.
//
// The rules are today's, taken from the code that already decides them:
//   who sees it   app/[locale]/experiences/page.tsx: every date still ahead (lib/rides.ts upcoming); a Farm House Night,
//                 a Tee Painting Workshop and a Wednesday Community Ride to a signed-in Community member alone
//                 (lib/farm.ts farmForMembers); a Petromin night to a Petromin tag holder alone, and a one-off kind only
//                 while it has a date that may be booked (lib/event-info.ts eventCards).
//   status        ExperienceSteps' stateOf, in its order: the visitor's own place (`held`), then Fully booked, not open
//                 yet, members book first, the waitlist, few, open. XL06-B: a status is a word and never a number, so
//                 "3 spots left" and fewer became `few`, and a count never leaves this file.
//   price         lib/event-info.ts infoPrice: free on a free date (never said on the Blood Donation event), an event's
//                 seat, Victory Lap's and Arena Heros' athlete to those who may book them, the Tee Painting Workshop's
//                 place, and on a paid ride with bikes the cheapest bike type it offers. XL07-B: `from` only where the
//                 bike type changes the price.
//   address       /experiences/<kind>/<YYYY-MM-DD>, with -2, -3 for a kind's second and third session that day, in the
//                 order of their first time (then their id). Numbered over every session read, whoever is looking, so
//                 one session has one address for a member and for anyone else.

export type XpStatus = "open" | "few" | "full" | "waitlist" | "notOpen" | "membersFirst" | "off";
export type XpHeld = "booked" | "waitlist" | "reserved";
/** The forecast at the start time (XF16); filled by the weather's own reader, absent until then. */
export type XpWeather = { tempC: number; symbol: string; /** What it feels like, when that is three degrees or more above the air. */ feelsC?: number };

export type XpSession = {
  /** The booking system's session id (the booking is made on it). */
  id: string;
  /** Its kind as the booking system names it (the mark and the colour go by it), and that kind's slug. */
  kind: RideKind;
  slug: XpSlug;
  /** Its day in Riyadh, YYYY-MM-DD, and the same with -2, -3 for the kind's later sessions that day. */
  date: string;
  dateSlug: string;
  /** Its own address, and where it is booked. */
  href: string;
  bookHref: string;
  name: string;
  /** "HH:MM" in Riyadh: when it starts (the ride's start on one that gathers), and when it ends - its own end where it
   *  has one, else the start plus its kind's minutes, else null. `minutes` is the length said, null when none. */
  start: string | null;
  end: string | null;
  minutes: number | null;
  /** The AlUla Trail Race Trip's stay (lib/alula.ts): its check-in and check-out days, and how the two are said in the
   *  page's language in place of a time of day ("Check-in 21 Jan · Check-out 23 Jan"). On that kind alone, which has no
   *  start. */
  stay?: Stay & { text: string };
  /** When it gathers (the Saturday ride, a run, the Farm House Night's arrival), and when bikes go out. */
  gather?: string;
  collect?: string;
  /** Where it is by name, its map link, and its pin ("lat,lng") when staff gave the kind one and the date names no
   *  place of its own; and its city, when the place says one (lib/structured-data.ts eventCity). */
  place?: { name: string; map: string | null; pin: string | null; city?: EventCity; /** Named by its meeting point alone: no place to say in a shared link (lib/xp/kind-meta.ts). */ meet?: true };
  /** The price said, in SAR: absent when nothing is said (a free date, or a price this visitor is not told). `from`
   *  when the bike type changes it. `unit` is what it is per; null on a free date and where no price is said. */
  priceFrom?: number;
  /** How it is paid where that is not here: a Victory Lap date registered and paid on its organiser's website
   *  (lib/vlap.ts vlKamin), said to those who may book it; it says no price of ours. */
  pay?: string;
  from: boolean;
  unit: XpUnit | null;
  free: boolean;
  status: XpStatus;
  /** On a date staff called off (status "off"): why, when they gave a reason riders are told. */
  why?: OffReason;
  /** What the visitor already holds on it; said in place of the status. */
  held?: XpHeld;
  /** When booking opens (epoch ms), on a date not open yet. */
  opensAt?: number;
  /** While members book first: when everyone may (epoch ms). A member reads it as a mark (`early`), anyone else as the
   *  status. */
  everyoneAt?: number;
  early?: true;
  /** Whether the visitor may start a booking on it now: not Fully booked, not held back by the window or by members
   *  book first. A members-only date stays bookable here: the steps gate it, as today. */
  bookable: boolean;
  /** A Community members' date. */
  members: boolean;
  /** Staff approve each rider of it: booking asks for a place, it does not give one. */
  approval?: true;
  /** Men only, women only, or mixed where that is said (the pool); absent otherwise. */
  gender?: "male" | "female" | "mixed";
  featured: boolean;
  /** Who leads it: the date's own host, else its kind's usual one. */
  host?: string;
  weather?: XpWeather;
  /** The kind's first photo, when staff uploaded one. */
  photo?: { src: string; alt: string };
  /** Staff's own line for the date (a ticketed event's blurb). */
  description?: string;
  /** Booked elsewhere for this visitor: the race's own registration site (the KAUST Triathlon, for anyone but a member). */
  out?: string;
  /** A Saturday ride taken by ride code: `bookHref` is /saturday. */
  byCode?: true;
  /** A Friday Ride date that is one ride (bike_slots._one, 2026-12-21): no Ride group step in its booking. */
  one?: true;
  /** A Saturday ride on a new route (bike_slots._nrt, 2026-12-25; lib/new-route.ts): marked so wherever the date is said. */
  newRoute?: true;
  /** The place staff wrote up, by its id; what they ticked to bring for this date; what they say of a men's or women's date
   *  (2026-12-25; lib/ticket-plus-read.ts). */
  placeId?: string;
  bring?: BringKey[];
  privacy?: Privacy;
};

export type XpViewer = {
  member: boolean;
  petromin: boolean;
  /** May book Victory Lap (a Community member or a Victory Lap tag holder): only they are told its price. */
  vlap: boolean;
  /** The account's live bookings by session (lib/held.ts heldRows); empty when not signed in. */
  held: ReadonlyMap<string, TicketRow[]>;
  /** A rider who is not a member and whose application waits for staff: where it is read, in place of Join the Community. */
  applied?: string;
  /** The kinds that ran weekly until lately and have no date now (lib/xp/weekly.ts): they keep their page meanwhile. */
  weekly?: ReadonlySet<string>;
};

export type XpKindInput = { minutes: number; placeName: string; pin: string; host: string; photos: readonly { src: string; alt: string }[] };

export type XpBuildInput = {
  /** Every session read (lib/rides.ts loadRides), in any order, and the bike fares. */
  sessions: readonly RideSession[];
  /** The sessions ahead that are not listed (closed, called off; lib/rides.ts RideData.others): they keep their place in
   *  a day's numbering, so the others' addresses stay as they were. */
  others?: readonly RideOther[];
  prices: readonly RidePrice[];
  /** What staff say of each kind (lib/xp/facts.ts); a kind without an entry has no facts. */
  facts: Partial<Record<RideKind, XpKindInput>>;
  locale: string;
  /** The moment the page is drawn: Riyadh's "YYYY-MM-DDTHH:MM" and the same as epoch ms. */
  now: string;
  nowMs: number;
  viewer: XpViewer;
  /** The booking window (lib/booking-window.ts siteBookingWindow), null for none. */
  window: BookingWindow | null;
  /** Saturday rides are taken by ride code at /saturday (the staff switch saturday_link_only). */
  satLink: boolean;
  /** Each kind's name in the page's language and in English (lib/rides.ts sessionName). */
  names: Record<RideKind, string>;
  enNames: Record<RideKind, string>;
  /** The venues' names in the page's language, and the circuit's map link. */
  venue: VenueWords;
  circuitMap: string;
  /** The two words of a stay in the page's language (content/alula-words.ts stayWords): English when not given. */
  stay?: { checkIn: string; checkOut: string };
  /** What a date paid on the organiser's website says of its payment, in the page's language (XpSession.pay). */
  payThere?: string;
};

/** A day as a stay says it, "21 Jan", in the page's language (the booking app's shortDate). */
export function stayDay(iso: string, locale: string): string {
  try { return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`)); } catch { return iso; }
}

const min = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const hhmm = (m: number) => `${String(Math.floor((((m % 1440) + 1440) % 1440) / 60)).padStart(2, "0")}:${String((((m % 1440) + 1440) % 1440) % 60).padStart(2, "0")}`;

/** A session's start, end, length and gathering (see XpSession.start). */
export function xpTimes(s: Pick<RideSession, "times" | "gather">, kindMinutes: number): Pick<XpSession, "start" | "end" | "minutes" | "gather"> {
  if (!s.times) return { start: null, end: null, minutes: null };
  const [a, b] = s.times;
  const own = !oneTime(s.times) && !s.gather; // a start and an end of its own
  const start = s.gather && !oneTime(s.times) ? b : a;
  const length = own ? ((min(b) - min(a) + 1440) % 1440) || null : kindMinutes > 0 ? kindMinutes : null;
  return {
    start,
    end: own ? b : length ? hhmm(min(start) + length) : null,
    minutes: length,
    ...(s.gather && !oneTime(s.times) ? { gather: a } : {}),
  };
}

/** Each session's date slug: its day, and -2, -3 ... for the same kind's later sessions that day, in the order of their
 *  first time and then their id. Given every session read, so the numbering is the same for every visitor, and the ones
 *  staff closed or called off with them (XpBuildInput.others), so closing one never renumbers the rest. */
export function xpDateSlugs(sessions: readonly Pick<RideSession, "id" | "kind" | "date" | "times">[]): Map<string, string> {
  const by = new Map<string, Pick<RideSession, "id" | "kind" | "date" | "times">[]>();
  for (const s of sessions) by.set(`${s.kind} ${s.date}`, [...(by.get(`${s.kind} ${s.date}`) ?? []), s]);
  const out = new Map<string, string>();
  for (const day of by.values()) {
    [...day].sort((x, y) => (x.times?.[0] ?? "").localeCompare(y.times?.[0] ?? "") || x.id.localeCompare(y.id))
      .forEach((s, i) => out.set(s.id, i ? `${s.date}-${i + 1}` : s.date));
  }
  return out;
}

/** A date slug's day and its place that day (1 for the first), or null for anything that is not one. */
export function xpDateOf(dateSlug: string | null | undefined): { date: string; n: number } | null {
  const m = /^(\d{4}-\d{2}-\d{2})(?:-([2-9]|[1-9]\d))?$/.exec(dateSlug ?? "");
  if (!m || Number.isNaN(Date.parse(`${m[1]}T00:00:00Z`))) return null;
  return { date: m[1], n: m[2] ? Number(m[2]) : 1 };
}

/** What a date costs this visitor, as it is said (see the head of this file). */
export function xpPrice(s: Pick<RideSession, "kind" | "free" | "price" | "members" | "noCarbon" | "closedTypes">, prices: readonly RidePrice[], v: Pick<XpViewer, "member" | "vlap">): Pick<XpSession, "priceFrom" | "from" | "unit" | "free"> {
  const nothing = { from: false, unit: null, free: false };
  if (s.kind === "blood" || s.kind === "fri") return nothing; // never a price, not even the free word (the Friday Ride: the user, 2026-12-10, "hide the free chip on the friday ride")
  // The KAUST Triathlon: the place in our group costs nothing, the race itself has an entry fee paid on the organiser's
  // site (lib/ktri.ts KTRI_RACES), so a row that said "Free" would mislead. It says no price, as today's card does.
  if (s.kind === "ktri" || s.kind === "t100r") return nothing; // the T100 race the same: its entry is paid on T100's site (lib/t100.ts)
  // KAUST Triathlon Transport (2026-12-02): priced by the option booked, never the session's own (lib/ktbus.ts KTB_PRICE),
  // said from the lowest (the van, 50 SAR) to a member, who alone is shown the date
  if (s.kind === "ktbus") return { priceFrom: Math.min(...Object.values(KTB_PRICE)), from: true, unit: null, free: false };
  if (s.free) return { ...nothing, free: true };
  const unit = xpKindFor(s.kind).unit;
  if (unit === "person") {
    const told = s.kind === "vlap" ? v.vlap : s.kind === "arena" ? v.member || !s.members : true;
    return told && s.price != null ? { priceFrom: s.price, from: false, unit, free: false } : nothing;
  }
  if (!rentsBikes(s.kind)) return nothing;
  const offered = prices.filter((p) => p.type !== "Any" && p.type !== "Own" && typeOffered(s, p.type));
  if (!offered.length) return nothing;
  const max = faresOf(prices).max;
  const low = Math.min(...offered.map((p) => p.price));
  const high = Math.max(...offered.map((p) => Math.max(p.price, max[p.type] ?? p.price)));
  return { priceFrom: low, from: high > low, unit: "bike", free: false };
}

const HELD: Record<"ok" | "wl" | "rsv", XpHeld> = { ok: "booked", wl: "waitlist", rsv: "reserved" };
/** The kinds that never say how few places are left from a count (lib/event-info.ts infoPlaces). */
const NO_COUNT: ReadonlySet<RideKind> = new Set(["vlap", "arena", "blood", "wed", "ktbus", "fri", "t100r"]);

/** A date's status for this visitor, and what goes with it (see the head of this file). Never a number of places. */
export function xpStatus(s: Pick<RideSession, "id" | "kind" | "date" | "full" | "fbk" | "few" | "left" | "approval" | "published" | "publicAt" | "wait">, c: Pick<XpBuildInput, "now" | "nowMs" | "window" | "viewer">): Pick<XpSession, "status" | "held" | "opensAt" | "everyoneAt" | "early" | "bookable"> {
  const own = heldState(c.viewer.held.get(s.id) ?? [], s);
  const held = own ? { held: HELD[own] } : {};
  if (s.fbk) return { status: "full", bookable: false, ...held };
  if (c.window && notOpenYet(s.date, c.window, c.now, s.kind)) return { status: "notOpen", opensAt: opensAt(s.date, c.window), bookable: false, ...held };
  const mf = mfAt(s, c.nowMs);
  if (mf && !c.viewer.member) return { status: "membersFirst", everyoneAt: mf, bookable: false, ...held };
  const early = mf ? { everyoneAt: mf, early: true as const } : {};
  const counted = !s.approval && typeof s.left === "number" ? s.left : null;
  const status: XpStatus = s.full || s.wait || (counted !== null && counted <= 0) ? "waitlist"
    : counted !== null && counted <= 3 && !NO_COUNT.has(s.kind) ? "few"
    : s.few ? "few" : "open";
  return { status, bookable: true, ...early, ...held };
}

/** The sessions a visitor is listed, soonest first, as session records. */
export function buildXpSessions(c: XpBuildInput): XpSession[] {
  const listed = new Set(c.sessions.map((s) => s.id));
  const slugs = xpDateSlugs(c.others?.length ? [...c.sessions, ...c.others.filter((o) => !listed.has(o.id))] : c.sessions);
  const { member, petromin } = c.viewer;
  // who sees what, exactly as today's page: the dates ahead, the members' kinds to members, then the cards' own rule
  const seen = eventCards(farmForMembers(upcoming([...c.sessions], c.now), member), { member, petromin }).flatMap((x) => x.sessions);
  const order = new Map(upcoming([...c.sessions], c.now).map((s, i) => [s.id, i]));
  return seen.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)).map((s) => {
    const k = xpKindFor(s.kind);
    const fact = c.facts[s.kind];
    const dateSlug = slugs.get(s.id) ?? s.date;
    const href = `/experiences/${k.slug}/${dateSlug}`;
    const byCode = c.satLink && s.kind === "saturday";
    const heldBack = meetHeld(s, c.nowMs);
    const at = heldBack ? { name: c.venue.meetingPoint, map: null } : infoPlace(s, c.venue, c.circuitMap);
    const unnamed = !s.location && !heldBack; // the date names no place of its own: the kind's may be said
    const placeName = (unnamed && fact?.placeName) || at.name;
    // from the place itself, as a ride that meets at a map link is named by its meeting point alone; not while it is held back
    const city = eventCity(heldBack ? null : s.location, placeName);
    const host = s.host || fact?.host || "";
    const out = s.kind === "ktri" && ktriOut(s, member) ? KTRI_REG_URL : "";
    return {
      id: s.id, kind: s.kind, slug: k.slug, date: s.date, dateSlug, href,
      bookHref: byCode ? `/saturday?lang=${c.locale}` : `${href}/book`,
      name: sessionName(s, c.names, c.enNames, c.locale !== "en", c.locale === "ar"),
      ...xpTimes(s, fact?.minutes ?? 0),
      ...(s.stay ? { stay: { ...s.stay, text: stayText(s.stay, c.stay ?? { checkIn: "Check-in", checkOut: "Check-out" }, (iso) => stayDay(iso, c.locale)) } } : {}),
      ...(s.collect ? { collect: s.collect } : {}),
      place: { name: placeName, map: at.map, pin: unnamed && !s.meetUrl && fact?.pin ? fact.pin : null, ...(city ? { city } : {}), ...(placeName === c.venue.meetingPoint ? { meet: true as const } : {}) },
      ...xpPrice(s, c.prices, c.viewer),
      ...(vlKamin(s) && (c.viewer.vlap || member) && c.payThere ? { pay: vlPayLine(vlConfig(s.vl, s.id), c.locale, c.payThere) } : {}),
      ...xpStatus(s, c),
      // a Saturday ride taken by code is anyone's with a code, member or not
      members: byCode ? false : s.members,
      ...(s.approval ? { approval: true as const } : {}),
      ...(s.gender ? { gender: s.gender } : SG_KINDS.has(s.kind) ? { gender: "mixed" as const } : {}),
      featured: !!s.featured,
      ...(host ? { host } : {}),
      ...(fact?.photos[0] ? { photo: { src: fact.photos[0].src, alt: fact.photos[0].alt } } : {}),
      ...(s.description ? { description: s.description } : {}),
      ...(out ? { out } : {}),
      ...(byCode ? { byCode: true as const } : {}),
      ...(s.one ? { one: true as const } : {}),
      ...(s.newRoute ? { newRoute: true as const } : {}),
      ...(s.placeId ? { placeId: s.placeId } : {}), ...(s.bring ? { bring: s.bring } : {}), ...(s.privacy ? { privacy: s.privacy } : {}),
    };
  });
}

/** Whether a date may carry a share preview and schema.org Event data (XF01): a kind every visitor sees, on a date open
 *  to everyone. */
export const xpPublic = (s: Pick<XpSession, "kind" | "members">): boolean => xpKindFor(s.kind).public && !s.members;

/** The public dates ahead that staff called off (lib/rides.ts RideOther.off), each under the address it had while it was
 *  listed: only for its own address to say so to search engines, never listed or booked. Only a kind the public texts
 *  name (nameKey), so nothing here names a kind kept for some visitors. Never one whose kind still has a session on that
 *  day at that first time, listed or closed to booking: staff made the night twice and called off the extra one, so the
 *  night of that name, start and place is on. */
export function xpCalledOff(c: XpBuildInput): XpSession[] {
  return offDates(c).filter((s) => xpPublic(s) && xpKindFor(s.kind).nameKey !== null);
}

/** The dates staff called off that a visitor would be listed, kept in their place in every list until they were to start (the
 *  owner's pick 101, 2026-12-30): said Called off with staff's reason, never booked. By the same rules as the rest of the
 *  list: a kind only some visitors see is seen called off by them alone. */
export function xpOffListed(c: XpBuildInput): XpSession[] {
  const [today, hm] = [c.now.slice(0, 10), c.now.slice(11, 16)];
  return offDates(c).filter((s) => s.name && s.kind !== "t100r" && s.kind !== "ktbus" && (s.date > today || (s.date === today && (!s.start || s.start > hm))));
}
/** A list with the dates called off in their place, by day and time. */
export const xpWithOff = (sessions: readonly XpSession[], off: readonly XpSession[]): XpSession[] => {
  const at = (s: XpSession) => `${s.date} ${s.gather ?? s.start ?? ""}`;
  return off.length ? [...sessions, ...off].sort((a, b) => at(a).localeCompare(at(b))) : [...sessions];
};

function offDates(c: XpBuildInput): XpSession[] {
  const shown = new Set(c.sessions.map((s) => s.id));
  const rest = (c.others ?? []).filter((o) => !shown.has(o.id)); // one closed as fully booked comes in both reads: counted once
  const start = (s: Pick<RideSession, "kind" | "date" | "times">) => `${s.kind} ${s.date} ${s.times?.[0] ?? ""}`;
  const on = new Set([...c.sessions, ...rest.filter((o) => !o.off)].map(start));
  const off = rest.flatMap((o) => (o.off && !on.has(start(o)) ? [o.off] : []));
  if (!off.length) return [];
  const why = new Map(rest.map((o) => [o.id, o.why]));
  return buildXpSessions({ ...c, sessions: off, others: [...c.sessions, ...rest] }).map((s) => {
    const w = why.get(s.id), x: XpSession = { ...s, status: "off", bookable: false, ...(w ? { why: w } : {}) };
    for (const k of ["held", "early", "opensAt", "everyoneAt", "out"] as const) delete x[k];
    return x;
  });
}

/** A kind's dates among the sessions a visitor is listed, soonest first. */
export const xpOfKind = (sessions: readonly XpSession[], slug: string): XpSession[] => sessions.filter((s) => s.slug === slug);

/** The next date of a kind with places (XF05): open or with few left, never the waitlist; not `but`, and not before it. */
export function xpNext(sessions: readonly XpSession[], slug: string, but?: Pick<XpSession, "id" | "date"> | null): XpSession | null {
  return sessions.find((s) => s.slug === slug && s.id !== but?.id && (!but || s.date >= but.date) && s.bookable && (s.status === "open" || s.status === "few")) ?? null;
}

export type XpResolved = {
  kind: XpKind;
  /** The date the address names, when it is one the visitor is listed (a plain date: that day's only one, whatever its
   *  number). Its own address is session.href. */
  session: XpSession | null;
  /** The address named a date and it is not one: past, closed, unknown or misspelt ("This date is no longer open."). */
  gone: boolean;
  /** The kind's next date with places, other than `session`. */
  next: XpSession | null;
  /** Every date of the kind the visitor is listed. */
  dates: XpSession[];
};

/** What an address names: /experiences/<slug> (no date) or /experiences/<slug>/<dateSlug>. Null when the slug is no
 *  kind's. The session with that very address comes first; else a plain date names the only session of the kind the
 *  visitor is listed that day: /club links a ride by its day alone, and one closed, called off or drafted earlier that
 *  day takes the plain date and leaves the listed one with -2 (xpDateSlugs). With two or more listed that day, and for a
 *  -2 nobody holds, nothing is guessed. A date that is past, closed, unknown or not a date at all still resolves, as
 *  `gone` with the kind's next date, so the page can say so instead of answering not found. */
export function resolveXp(sessions: readonly XpSession[], slug: string, dateSlug?: string | null): XpResolved | null {
  const kind = xpKindOf(slug);
  if (!kind) return null;
  const dates = xpOfKind(sessions, kind.slug);
  const at = xpDateOf(dateSlug);
  const sameDay = at?.n === 1 ? dates.filter((s) => s.date === at.date) : [];
  const session = dateSlug ? dates.find((s) => s.dateSlug === dateSlug) ?? (sameDay.length === 1 ? sameDay[0] : null) : null;
  return { kind, session, gone: !!dateSlug && !session, next: xpNext(sessions, kind.slug, session), dates };
}

/** Whether a kind's page exists for a visitor: a kind they are listed (lib/xp/kinds.ts xpSeenBy), and, for the kinds
 *  whose names are the server's words alone (a Petromin night, the Blood Donation event, the Farm House Night, the Friday
 *  Ride), only while they are listed a date of it - nothing names those before that. Every other kind keeps its page between
 *  dates. */
export const xpKindShown = (at: Pick<XpResolved, "kind" | "dates">, v: Pick<XpViewer, "member" | "petromin" | "weekly">): boolean =>
  xpSeenBy(at.kind, v) && (at.dates.length > 0 || !!v.weekly?.has(at.kind.kind) || (at.kind.nameKey !== null && at.kind.seen !== "tag"));

/** Where an old address goes (/experiences?ev=<card>&session=<id>): the date's own address when the visitor is listed
 *  it; else, for a card that is one kind the visitor may see, that kind's page on the day the id starts with (which says
 *  the date is no longer open) or the kind's page; else null, and the list answers as it always did. The community card is
 *  many kinds, and the mark an id ends with says which (COMMUNITY_MARK, the ids the booking app's shared links carry):
 *  for a day that is over, before `today`, that kind's page on that day, which says so and shows the next one. A day still
 *  to come that is not listed is left to the list: it may be one this visitor is not to be told of. */
const COMMUNITY_MARK: Record<string, RideKind> = { "": "saturday", "-yg": "yoga", "-df": "defe5k", "-kt": "ktri" };
export function xpOldAddress(sessions: readonly XpSession[], ev: string | null | undefined, sessionId: string | null | undefined, v: Pick<XpViewer, "member" | "petromin">, today?: string): string | null {
  const found = sessionId ? sessions.find((s) => s.id === sessionId) : undefined;
  if (found) return found.href;
  if (ev === "community" && today) {
    const m = /^(\d{4}-\d\d-\d\d)(-[a-z]{2})?(?:-\d{1,2})?$/.exec(sessionId ?? ""), kind = m && COMMUNITY_MARK[m[2] ?? ""];
    const past = m && xpDateOf(m[1]), at = kind ? xpKindFor(kind) : null;
    return past && at && past.date < today && xpSeenBy(at, v) ? `/experiences/${at.slug}/${past.date}` : null;
  }
  const kinds = xpKindsOfCard(ev);
  if (kinds.length !== 1 || !xpSeenBy(kinds[0], v)) return null;
  const day = xpDateOf((sessionId ?? "").slice(0, 10));
  return `/experiences/${kinds[0].slug}${day && sessionId ? `/${day.date}` : ""}`;
}

/** The sessions under their days, soonest first (XL02-B: one list under day headings). */
export function xpDays(sessions: readonly XpSession[]): { date: string; sessions: XpSession[] }[] {
  const out: { date: string; sessions: XpSession[] }[] = [];
  for (const s of sessions) {
    const last = out[out.length - 1];
    if (last && last.date === s.date) last.sessions.push(s);
    else out.push({ date: s.date, sessions: [s] });
  }
  return out;
}

/** A session's time as a row says it, in the page's clock: "9 PM – 11 PM", or the start alone when it has no end; a stay's check-in and check-out where the date is one. */
export function xpTime(s: Pick<XpSession, "start" | "end" | "stay">, locale: string): string {
  if (s.stay) return s.stay.text; // the AlUla Trail Race Trip: its stay, never a time of day (2026-12-28)
  if (!s.start) return "";
  return s.end ? clockSpan(fmtClock(s.start, locale), fmtClock(s.end, locale)) : fmtClock(s.start, locale);
}

/** A text with {gather} {start} {end} and {collect} filled from the date, in the page's clock (a kind's About:
 *  lib/xp/facts.ts); a time the date does not have is "". */
export function xpFill(text: string, s: Pick<XpSession, "start" | "end" | "gather" | "collect">, locale: string): string {
  const at = (v: string | null | undefined) => (v ? fmtClock(v, locale) : "");
  return fillTimes(text, { gather: at(s.gather), start: at(s.start), end: at(s.end), collect: at(s.collect) });
}

/** A day as its heading says it: "Tuesday · 1 Dec", with "Today · " or "Tomorrow · " before it on those two days (the
 *  page's words, xp.words.ts day) and the year only when it is not this one (lib/tickets.ts fmtDayNoYear). `today` is
 *  Riyadh's day, YYYY-MM-DD. */
export function xpDayLabel(date: string, locale: string, today: string, words: { today: string; tomorrow: string }): string {
  const near = dayWord(date, today);
  const day = fmtDayNoYear(date, locale, today);
  return near ? `${words[near]} · ${day}` : day;
}
