import { membersOnlyDate } from "@/lib/event-info";
import { calMonth, calMonths } from "@/lib/reserve-calendar";
import { XP_KINDS, xpKindFor, xpKindOf, type XpKind, type XpSlug } from "@/lib/xp/kinds";
import { xpDateOf, xpNext, type XpSession } from "@/lib/xp/session";

// The list of sessions on /experiences (the owner's picks of 2026-12-01: XL01-D, XL02-B, XL05-A, XL08-C, XL09-A, XL10-C,
// XB05-B, XF05, XF06): what the address asks for and the addresses the page's own links carry, which session leads the
// page, which are featured, where a row goes, the month of the calendar view. Plain logic over the session records
// (lib/xp/session.ts), so it can be tested; components/xp/XpListPage.tsx draws it.
//
// The address holds every choice, so each one works without a script, can be shared, and Back returns to it:
//   ?kind=<slug>          the kind chip chosen (a kind with a date listed; anything else reads as All)
//   ?view=calendar        the calendar view; /events is that view at its own address (XB05-B)
//   ?month=YYYY-MM        the month shown, ?day=YYYY-MM-DD the day picked in it (calendar view alone)
//   ?s=<slug>/<date>      the session open beside the list on a computer (XL10-C), <date> as its own address has it
// No filter by day or time exists, and none may be added (the owner's rule, 2026-11-08).

export type XpView = "list" | "calendar";
/** Where the list lives: its own address, or /events, which shows it as a calendar. */
export type XpHome = "/experiences" | "/events";
export type XpListQuery = { home: XpHome; view: XpView; kind: XpSlug | null; month: string | null; day: string | null; s: string | null };

const one = (v: string | string[] | undefined): string => (typeof v === "string" ? v : "");
const DAY = /^\d{4}-\d{2}-\d{2}$/, MONTH = /^\d{4}-(?:0[1-9]|1[0-2])$/;
const realDay = (v: string) => DAY.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

/** A session's name in the pane's address: its kind's slug and its date, as its own address ends. */
export const xpPaneRef = (s: Pick<XpSession, "slug" | "dateSlug">): string => `${s.slug}/${s.dateSlug}`;

/** The session a pane's address names among those the visitor is listed, or null (a kind or a date that is not one,
 *  or anything misspelt). */
export function xpPaneOf(sessions: readonly XpSession[], ref: string | null | undefined): XpSession | null {
  const m = /^([a-z0-9-]{1,40})\/([0-9-]{10,13})$/.exec(ref ?? "");
  if (!m || !xpKindOf(m[1]) || !xpDateOf(m[2])) return null;
  return sessions.find((s) => s.slug === m[1] && s.dateSlug === m[2]) ?? null;
}

/** What an address asks of the list, read against the sessions the visitor is listed: a kind with no date listed, a day
 *  that is no day, or a session that is not listed reads as not asked. */
export function xpListQuery(query: Record<string, string | string[] | undefined>, sessions: readonly XpSession[], home: XpHome = "/experiences"): XpListQuery {
  const view: XpView = home === "/events" || one(query.view) === "calendar" ? "calendar" : "list";
  const slug = xpKindOf(one(query.kind))?.slug ?? null;
  const kind = slug && sessions.some((s) => s.slug === slug) ? slug : null;
  const day = view === "calendar" && realDay(one(query.day)) ? one(query.day) : null;
  const month = view === "calendar" && !day && MONTH.test(one(query.month)) ? one(query.month) : null;
  const picked = xpPaneOf(sessions, one(query.s));
  return { home, view, kind, month, day, s: picked ? xpPaneRef(picked) : null };
}

/** The list's address with these choices. The list view is always /experiences; the calendar keeps the address it was
 *  opened at (/events, or /experiences?view=calendar). */
export function xpListHref(q: Partial<XpListQuery>): string {
  const calendar = q.view === "calendar";
  const path = calendar && q.home === "/events" ? "/events" : "/experiences";
  const parts = [
    calendar && path === "/experiences" ? "view=calendar" : "",
    q.kind ? `kind=${q.kind}` : "",
    calendar && q.day ? `day=${q.day}` : calendar && q.month ? `month=${q.month}` : "",
    q.s ? `s=${q.s}` : "",
  ].filter(Boolean);
  return parts.length ? `${path}?${parts.join("&")}` : path;
}

/** The kinds the chips name (XL09-A): each kind with a date listed, in the registry's order. */
export const xpChips = (sessions: readonly Pick<XpSession, "slug">[]): XpKind[] => XP_KINDS.filter((k) => sessions.some((s) => s.slug === k.slug));

/** The sessions of the chosen kind, or all of them. */
export const xpOfChip = (sessions: readonly XpSession[], kind: XpSlug | null): XpSession[] => (kind ? sessions.filter((s) => s.slug === kind) : [...sessions]);

/** The session that leads the page (XL01-D): the soonest one this visitor can book now - with places (open, or few
 *  left), not one they already hold, not a members' date for anyone but a member, and not one entered elsewhere (the
 *  race's own registration). A members' date is one by the rule its own row answers with (lib/xp/kind-view.ts
 *  xpDateAct): membersOnlyDate, and a Petromin night is its tag holders'. Null when there is none. */
export function xpHeroOf(sessions: readonly XpSession[], viewer: { member: boolean; petromin?: boolean }): XpSession | null {
  return sessions.find((s) => s.bookable && (s.status === "open" || s.status === "few") && !s.held && !s.out && !xpNotFor(s, viewer)) ?? null;
}

/** A members' date asked by someone who is not one, as xpDateAct answers it with Join the Community. */
const xpNotFor = (s: Pick<XpSession, "kind" | "members">, v: { member: boolean; petromin?: boolean }): boolean =>
  membersOnlyDate(s) && !v.member && !(s.kind === "petromin" && !!v.petromin);

/** Where a session's Book goes: its booking steps, or its own page for a kind that is still handed on from there (the
 *  runs and races whose choices its page explains, lib/xp/kinds.ts `here`). A Saturday ride taken by code books at
 *  /saturday (its bookHref). */
export const xpBookHref = (s: Pick<XpSession, "kind" | "href" | "bookHref" | "byCode">): string => (s.byCode || xpKindFor(s.kind).here ? s.bookHref : s.href);

/** Where a row goes on a phone (XL08-C): straight to the booking of a kind with nothing to choose (the pool, yoga, the
 *  T100 day, the Tee Painting Workshop) while the visitor can start one; its own page otherwise - a kind with riders to
 *  name, a date that cannot be booked now, one the visitor already holds, one booked elsewhere, and a members' date for
 *  anyone but a member (its page says Join the Community at once, XG19, where the booking steps would only say it later). */
export function xpRowHref(s: Pick<XpSession, "kind" | "href" | "bookHref" | "bookable" | "held" | "out" | "byCode" | "members">, viewer: { member: boolean; petromin?: boolean } = { member: false }): string {
  const k = xpKindFor(s.kind);
  return !k.riders && k.here && s.bookable && !s.held && !s.out && !xpNotFor(s, viewer) ? s.bookHref : s.href;
}

/** The featured dates and the rest (XL05-A), each in the order given (soonest first) and every date once. */
export function xpSplit(sessions: readonly XpSession[]): { featured: XpSession[]; rest: XpSession[] } {
  return { featured: sessions.filter((s) => s.featured), rest: sessions.filter((s) => !s.featured) };
}

/** Under a fully booked date (XF05), or one called off: its kind's next date with places, or null - also when the visitor holds a place on
 *  the full one, who needs no other. */
export function xpNextWith(sessions: readonly XpSession[], s: XpSession): XpSession | null {
  return (s.status === "full" || s.status === "off") && !s.held ? xpNext(sessions, s.slug, s) : null;
}

/** The visitor's next booking (XF06): the soonest listed date they are booked or reserved on (never one they only wait
 *  for), or null. */
export const xpNextBooking = (sessions: readonly XpSession[]): XpSession | null => sessions.find((s) => s.held === "booked" || s.held === "reserved") ?? null;

export type XpMonthDay = { date: string; n: number; weekend: boolean; past: boolean; today: boolean; sessions: XpSession[]; kinds: string[]; booked: boolean };
export type XpMonth = {
  /** YYYY-MM, the blanks before its first day (weeks start on Sunday) and its days. */
  month: string; lead: number; days: XpMonthDay[];
  /** The months with sessions before and after it, or null at the ends. */
  prev: string | null; next: string | null;
  /** The day picked, when it is one of this month's with sessions. */
  day: string | null;
  /** The sessions under the month: the picked day's, else every one of the month. */
  shown: XpSession[];
};

/** The calendar view's month (XB05-B): the one asked for, else the picked day's, else today's while it has sessions,
 *  else the first that has any, else today's. Friday and Saturday are the weekend. No day is ever picked for the
 *  visitor: until they pick one, the whole month's sessions are listed under it. */
export function xpMonth(sessions: readonly XpSession[], today: string, ask: { month?: string | null; day?: string | null } = {}): XpMonth {
  const months = calMonths([...new Set(sessions.map((s) => s.date))].sort());
  const now = today.slice(0, 7);
  const month = ask.day?.slice(0, 7) || ask.month || (months.includes(now) ? now : months.find((m) => m > now) ?? now);
  const grid = calMonth(month);
  const days = grid.days.map((date, i): XpMonthDay => {
    const of = sessions.filter((s) => s.date === date);
    const dow = (grid.lead + i) % 7;
    return {
      date, n: i + 1, weekend: dow === 5 || dow === 6, past: date < today, today: date === today, sessions: of,
      kinds: [...new Set(of.map((s) => s.kind))], booked: of.some((s) => s.held === "booked" || s.held === "reserved"),
    };
  });
  const day = ask.day && days.some((d) => d.date === ask.day && d.sessions.length) ? ask.day : null;
  return {
    month, lead: grid.lead, days, day,
    prev: [...months].reverse().find((m) => m < month) ?? null,
    next: months.find((m) => m > month) ?? null,
    shown: day ? sessions.filter((s) => s.date === day) : sessions.filter((s) => s.date.startsWith(month)),
  };
}

/** A WhatsApp link with a message written in (XF13): the site's own WhatsApp address (Website > Whole site), the
 *  message as its `text`. "" when the address is none. */
export function xpWhatsApp(link: string, text: string): string {
  try {
    const u = new URL(link);
    u.searchParams.set("text", text);
    return u.toString();
  } catch {
    return "";
  }
}

/** A link staff pointed at the booking app (its front page, or a card and a date there), kept on this site once the
 *  rebuilt Experiences are on (XG03): the list, or the old address the list sends on to the date's own. Any other
 *  link is returned as it is. `booking`: the booking app's address as staff set it and the site's own default. */
export function xpHere(href: string, booking: readonly string[]): string {
  let u: URL;
  try { u = new URL(href); } catch { return href; }
  const apps = booking.map((b) => { try { return new URL(b).origin; } catch { return ""; } }).filter(Boolean);
  if (!apps.includes(u.origin)) return href;
  if (u.pathname !== "/" && u.pathname !== "") return href; // a page of the app's own (its members' area, a badge): left alone
  const ev = u.searchParams.get("ev"), session = u.searchParams.get("session");
  const ok = (v: string | null): v is string => !!v && /^[A-Za-z0-9_-]{1,64}$/.test(v);
  if (u.searchParams.get("tab")) return href; // its Bookings tab
  return ok(ev) ? `/experiences?ev=${ev}${ok(session) ? `&session=${session}` : ""}` : "/experiences";
}
