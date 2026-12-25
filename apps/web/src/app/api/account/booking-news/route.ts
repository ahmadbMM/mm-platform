import { comingWords } from "@/components/booking/Coming.words";
import { sarText } from "@/components/booking/Sar";
import { T as TICKET } from "@/components/booking/tickets.text";
import { ticketPlusWords } from "@/components/booking/TicketPlus.words";
import { serverL, serverLocalize } from "@/i18n/dicts";
import { accountBookings, rpcServer } from "@/lib/account";
import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { newsRows, newsSaid, newsVenue, placeNews } from "@/lib/booking-news";
import { asLocale } from "@/lib/content";
import { crossSiteRead } from "@/lib/cross-site";
import { localHref } from "@/lib/links";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { pickedCall } from "@/lib/rpc-types";
import { loadTicketSessions } from "@/lib/tickets-data";
import { fmtClock, fmtDayDate, ticketRow, type TicketRow, venueOf, venueText } from "@/lib/tickets";
import { bookingNames } from "@/lib/booking-names";
import { timesText } from "@/lib/rides";
import { riyadhClock } from "@/lib/workshop-days";
import { xpNextAfter } from "@/lib/xp/home";
import { xpShortDay } from "@/lib/xp/kind-view";
import { loadXp } from "@/lib/xp/load";

// GET /api/account/booking-news?lang=: what happened to the signed-in rider's bookings since they last looked, already worded
// (lib/booking-news.ts), for the pop-ups on My Bookings and Experiences (components/booking/BookingNews.tsx):
//   places   the rides whose waitlist gave them a place they have not answered (queue_entries.wl_told_at, rentals
//            20261227140000), each with what the pop-up's answers need;
//   news     what staff changed on a ride, or that it is off (customer_session_news, rentals 20261227160000), each with the
//            moment it is read up to.
// Nothing for a visitor who is not signed in, a database without either, or a read that failed. Never kept anywhere.
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });
const NONE = { places: [], news: [] };

export async function GET(req: Request) {
  const foreign = crossSiteRead(req);
  if (foreign) return foreign;
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json(NONE);
  if (!(await withinLimit(req, "account-check", undefined, acct.id))) return json({ error: "busy" }, 429);
  const L = asLocale(new URL(req.url).searchParams.get("lang") || "en"), ar = L === "ar";
  const [raw, newsR] = await Promise.all([accountBookings(acct), rpcServer<unknown>(...pickedCall("customer_session_news", { p_id: acct.id, p_token: acct.token }))]);
  const rows = raw.map(ticketRow).filter((r): r is TicketRow => !!r), news = newsR.status === 200 ? newsRows(newsR.data) : [];
  const now = Date.now(), today = riyadhClock(new Date(now)).slice(0, 10);
  const seats = rows.filter((r) => r.status === "waiting" && r.promotedAt && r.wlToldAt === null);
  if (!news.length && !seats.length) return json(NONE);
  const sessions = await loadTicketSessions([...seats.map((r) => r.sessionId), ...news.map((n) => n.session)], acct);
  const { nameOf, typeName } = await bookingNames(L), w = ticketPlusWords(L), t = serverLocalize(TICKET, L), tx = serverL(L);
  const clock = (x: string) => fmtClock(x, L);
  const places = placeNews(rows, sessions, now).map((p) => {
    const s = p.session, name = nameOf(s), venue = venueText(venueOf(s), t), many = p.rows.length > 1 || !p.whole;
    return {
      session: s.id, ids: p.rows.map((r) => r.id), whole: p.whole, title: p.here ? w.wtGoDesk : w.wtPlace, name,
      when: [fmtDayDate(s.date, L), timesText(s.times, !!s.gathers, clock, { gather: w.sessGatherTime, start: w.sessStartTime })].filter(Boolean).join(" · "), venue: venue === name ? "" : venue,
      riders: p.rows.map((r) => [many ? r.name : "", ...(s.bikes && r.type && r.type !== "Any" && r.type !== "None" ? [typeName(r.type), r.size ? `${t.sizeWord} ${r.size}` : "", !r.paid && r.price > 0 ? sarText(r.price) : ""] : [])].filter(Boolean).join(" · ")).filter(Boolean),
      yes: p.here ? w.natNewOk : comingWords(L).yes,
    };
  });
  const xp = news.some((n) => n.off) ? await loadXp(L).catch(() => null) : null;
  const told = news.flatMap((n) => {
    const s = sessions.get(n.session), a = s && newsSaid(n, s, rows, w, { locale: L, ar, day: (d) => xpShortDay(d, L, today), venue: (x) => venueText(newsVenue(s, x), t), now });
    if (!s || !a) return [];
    const nx = a.off && xp && !xp.hidden.includes("experiences") ? xpNextAfter(xp.sessions, { id: s.id, kind: s.kind, date: s.date, start: s.times?.[0], members: !s.open, gender: s.gender }, today) : null;
    const id = rows.find((r) => r.sessionId === s.id && r.status !== "done")?.id;
    return [{ session: s.id, at: n.at, title: a.title, name: nameOf(s), day: a.day, why: a.why, rows: a.rows, ticket: a.ticket && id ? { href: localHref(`/bookings?tk=${id}`, L), label: a.ticket } : null,
      next: nx ? { href: localHref(nx.bookHref, L), label: w.hxBookOn.replace("{0}", xpShortDay(nx.date, L, today)) } : null }];
  });
  return json({ places, news: told, w: { no: comingWords(L).no, ok: w.natNewOk, many: w.newsMany, failed: w.errConnection, close: tx("Close", "إغلاق") } });
}
