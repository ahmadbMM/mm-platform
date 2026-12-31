import { visitorHeaders } from "@/lib/account";
import { ACCOUNT_COOKIE, decodeSession, sameOrigin, type Session } from "@/lib/account-core";
import { lockerBody } from "@/lib/booking-manage";
import { lockerAction } from "@/lib/booking-manage-server";
import { makeBooking, makeSeveral, payableOnline, readInput, rpcCall } from "@/lib/booking-server";
import { payReady } from "@/lib/pay/config";
import { langOf } from "@/lib/pay/http";
import { payRpc, refusal } from "@/lib/pay/server";
import { paySettings } from "@/lib/pay/settings";
import { severalDates } from "@/lib/pay/several";
import { loadSiteContent } from "@/lib/site";
import { noteOf, saveRidersOf } from "@/lib/booking-xp";
import { mdtIdsOf } from "@/lib/booking-draft";
import { triTeamsOf } from "@/lib/ktri";
import { savedRidersOn } from "@/lib/xp/riders-on";
import { cookieValue } from "@/lib/live";
import { loadTicketSessions } from "@/lib/tickets-data";
import { bfForRows, ticketRoute, ticketRow, type TicketRow } from "@/lib/tickets";
import { routeItems } from "@/lib/route-names";
import { asLocale } from "@/lib/content";
import { riyadhClock } from "@/lib/workshop-days";
import { shirtClean, shirtRefused } from "@/lib/shirt";
import { withinLimit } from "@/lib/rate-limit";
import { jsonBody } from "@/lib/capped-body";

// POST /api/booking: a rider books a ride on the website (the owner, 2026-10-03: full booking on
// the website), through the booking app's own customer_create_booking with the id and token from
// the account cookie - never from the body. The body names the ride and the riders; every price
// is the database's (_enforce_booking_price), every rule the app's (lib/booking-server.ts) and
// the database's. Only this site's own pages may call it. The answer is the tickets. No email is sent (the user,
// 2026-11-08: no email or SMS messages for now).
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const STATUS: Record<string, number> = { signin: 401, origin: 403, invalid: 400, generic: 502 };

/** The locker picked on the review ({period, codes}), reserved on the rows just booked: one for each door picked, one with
 *  no door when none was, as the page's own reserveLockers (components/booking/LockerPick.tsx) does it, the places being
 *  paid now before the waitlisted ones. Null when none was picked. */
async function lockerFor(acct: Session, picked: unknown, booked: { id: string; status: string }[]) {
  if (!picked || typeof picked !== "object") return null;
  const { period, codes } = picked as { period?: unknown; codes?: unknown };
  const doors = Array.isArray(codes) ? codes : [];
  const ids = [...booked.filter((b) => b.status !== "waitlist"), ...booked.filter((b) => b.status === "waitlist")].filter((b) => b.status !== "active").map((b) => b.id);
  const n = Math.min(ids.length, Math.max(1, doors.length));
  const b = lockerBody({ action: "reserve", ids: ids.slice(0, n), period, codes: doors.length >= n ? doors.slice(0, n) : null });
  return b ? lockerAction(acct, b) : { ok: false, error: "invalid" };
}

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "booking", undefined, acct.id))) return json({ ok: false, error: "busy" }, 429);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const input = readInput(body);
  if (!input) return json({ ok: false, error: "invalid" }, 400);
  const prof = await rpcCall<Record<string, unknown>[]>("customer_profile", { p_id: acct.id, p_token: acct.token });
  const profile = Array.isArray(prof.data) ? prof.data[0] : null;
  if (!profile) return json({ ok: false, error: prof.status === 0 || prof.status >= 500 ? "generic" : "signin" }, prof.status === 0 || prof.status >= 500 ? 502 : 401);
  // A ride that asks each rider's T-shirt size (sessions.ask_shirt, lib/shirt.ts; the user, 2026-12-18): the size picked on
  // the review is saved to the account first (customer_set_shirt), as the booking app saves it, so the database's own check
  // (customer_create_booking's SHIRT_SIZE) finds it. A database without the function books as before; a size it refuses
  // is said as the booking's own refusal.
  const shirt = shirtClean((body as Record<string, unknown> | null)?.shirt);
  if (shirt) {
    const sv = await rpcCall<boolean>("customer_set_shirt", { p_id: acct.id, p_token: acct.token, p_size: shirt });
    if (sv.error && shirtRefused(sv.error)) return json({ ok: false, error: "shirt_size" }, 409);
    if (!sv.error && sv.data === false) return json({ ok: false, error: "signin" }, 401);
  }
  const today = riyadhClock(new Date()).slice(0, 10);
  const others = mdtIdsOf((body as Record<string, unknown> | null)?.more, input.sessionId);
  if (others.length && !severalDates(await loadSiteContent())) return json({ ok: false, error: "invalid" }, 400); // a page from before online payment was made required
  if (others.length) return several({ ...acct, name: String(profile.name ?? ""), profile }, input, [input.sessionId, ...others], body as Record<string, unknown>, today);
  const r = await makeBooking({ ...acct, name: String(profile.name ?? ""), profile }, input, today, fetch, visitorHeaders(req));
  if (!r.ok) return json({ ok: false, error: r.error, ...(r.detail ? { detail: r.detail } : {}), ...(r.typeLeft ? { typeLeft: r.typeLeft } : {}) }, STATUS[r.error] ?? 409);

  // The steps at /experiences/<kind>/<date>/book (the owner's picks of 2026-12-01) send two things more, both saved once
  // the booking stands, before a payment starts (bug hunt 2026-12-09: the pay answer returns early), and neither able to
  // undo it: the rider's note for the booth, on the booking's first row (booking_note_set, as the booking app saves its own), and the riders added in place, kept on the account for the
  // next booking (customer_rider_save, XK03-B; a database without it keeps none and nothing is said).
  const more = (body ?? {}) as Record<string, unknown>;
  // staging: the rows are read again below when the wallet paid it all
  let rows = r.rows;
  const note = noteOf(more.note);
  let noteSaved: boolean | undefined;
  const first = r.booked.find((b) => !b.friend)?.id; // the account's own first place: a friend's takes no note from here
  if (note && !first) noteSaved = false;
  if (note && first) {
    const n = await rpcCall<{ ok?: boolean }>("booking_note_set", { p_id: acct.id, p_token: acct.token, p_booking: first, p_note: note });
    noteSaved = !n.error && n.data?.ok === true;
  }
  if (await savedRidersOn()) for (const rider of saveRidersOf(more.saveRiders)) await rpcCall("customer_rider_save", { p_id: acct.id, p_token: acct.token, p_rider: rider });

  // Paying online (2026-11-10, staging first): a paid ride is paid now when staff made it required, or when
  // the rider chose it where it is optional. The places just booked are held for pay.holdMinutes while the
  // rider pays on /pay/<id> and let go by themselves when unpaid (rentals 20261110150000). A waitlisted place
  // pays nothing now. If the payment cannot even start where paying is required, the booking is undone
  // rather than left as a place nobody pays for.
  const ps = paySettings(await loadSiteContent());
  // a friend's place is on the friend's own account (lib/friends.ts), paid from there: only this account's own are paid here
  const own = r.booked.filter((b) => !b.friend);
  const seated = own.filter((b) => b.status !== "waitlist").map((b) => b.id);
  let payDue = false;
  let walletPaid = false;
  let lockerRes: Awaited<ReturnType<typeof lockerFor>> = null;
  if (ps.enabled && payReady() && ps.bookings !== "off" && payableOnline(r.session) && seated.length
      && (ps.bookings === "required" || input.payNow)) {
    // The locker first: its fee is a line of the booking's add-ons, and pay_booking_start freezes what each place owes. One
    // reserved after it (as the page did) made the booking owe more than the card then paid, and the whole payment was
    // refunded with the ride left unpaid (review of 2026-12-25). A locker that could not be had changes nothing else: the
    // ride is still booked and paid, and the page says it (lockerRes, in the pay answer and the tickets' alike).
    lockerRes = await lockerFor(acct, more.locker, own);
    const p = await payRpc<{ id: string | null }>("pay_booking_start", {
      p_id: acct.id, p_token: acct.token, p_ids: seated, p_hold: true, p_wallet: input.wallet, p_lang: langOf((body as Record<string, unknown> | null)?.lang),
    });
    // The pay answer carries what the booking's other answer does about the rows just made (full review 2026-12-24): the
    // locker, add-ons that did not save, a relay team that could not be started or joined. They were lost, and the rider
    // never told. Never the rows themselves: a page opened before 2026-12-25 reserves the locker on them, after the price.
    if (p.status === 200 && p.data?.id) {
      return json({
        ok: true, pay: { id: p.data.id, url: `/pay/${p.data.id}` }, addonsSaved: r.addonsSaved, ...(lockerRes ? { lockerRes } : {}),
        ...(noteSaved === undefined ? {} : { noteSaved }), ...(r.tri ? { tri: r.tri } : {}),
      });
    }
    // The wallet paid it all (pay_booking_start answers no payment to make): the rows makeBooking read were read before
    // the wallet was debited and still say unpaid, so they are read again for the tickets, and the answer says so
    // (walletPaid), for a confirmation that asks for nothing at the desk (full review 2026-12-24).
    if (p.status === 200 && p.data && !p.data.id && input.wallet) {
      walletPaid = true;
      const again = await rpcCall<Record<string, unknown>[]>("my_bookings", { p_id: acct.id, p_token: acct.token });
      const mine = new Set(r.booked.map((b) => b.id));
      const fresh = (Array.isArray(again.data) ? again.data : []).filter((x) => mine.has(String(x.id ?? "")));
      if (fresh.length) rows = fresh as typeof rows;
    }
    // Under Moyasar's 1 SAR (PAY_TOO_SMALL: a flat code or the house leaving a few halalas, bug hunt 2026-11-18) nothing
    // can be paid online: the booking stays, paid at the desk, rather than being undone on every try.
    if (!(p.status === 200 && p.data) && ps.bookings === "required" && refusal(p) !== "PAY_TOO_SMALL") {
      // The undo is read (bug hunt 2026-11-11): asked twice, and a second answer that the rows are no longer open
      // means the first one went through unheard. An undo that still fails leaves the places booked and unpaid, so
      // the rider is given the tickets with Pay now rather than told nothing was booked.
      // With a friend booked too nothing is undone: their place stands, so "nothing was booked" would not be true.
      const undo = () => payRpc("pay_booking_cancel", { p_id: acct.id, p_token: acct.token, p_ids: own.map((b) => b.id), p_dest: "wallet" });
      const alone = own.length === r.booked.length;
      let u = alone ? await undo() : null;
      if (u && u.status !== 200) u = await undo();
      if (u && (u.status === 200 || refusal(u) === "PAY_NOT_OPEN")) return json({ ok: false, error: "pay_start" }, 502);
      payDue = true;
    }
    // the wallet paid it all, or (paying being the rider's choice) it could not start: the tickets, paid at the desk
  }
  // The tickets as My Account draws them: my_bookings' rows, and the session as the ticket reads it.
  const order = new Map(r.booked.map((b, i) => [b.id, i]));
  let tickets = rows.map(ticketRow).filter((x): x is TicketRow => !!x).sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  if (noteSaved) tickets = tickets.map((x) => (x.id === first ? { ...x, riderNote: note } : x));
  // a relay team just started or joined: the ticket shows each teammate's first name and legs, nothing more
  // (customer_tri_teams, as My Bookings reads them); a read that fails names nobody yet
  const triTeams = r.tri && "team" in r.tri
    ? [...triTeamsOf((await rpcCall<unknown>("customer_tri_teams", { p_id: acct.id, p_token: acct.token })).data)].filter(([id]) => r.booked.some((b) => b.id === id)).map(([entryId, t]) => ({ entryId, ...t }))
    : null;
  // a Victory Lap Doubles team joined with the booking: the partner's first name, as My Bookings reads it
  const vlTeams = input.kind?.vl?.join
    ? ((x) => (Array.isArray(x) ? x : []) as { entry_id?: unknown; partner?: unknown }[])((await rpcCall<unknown>("customer_vl_teams", { p_id: acct.id, p_token: acct.token })).data)
      .flatMap((x) => (r.booked.some((b) => b.id === x?.entry_id) && typeof x.partner === "string" && x.partner ? [[String(x.entry_id), x.partner] as const] : []))
    : [];
  // read with the account's token (list_sessions), as My Account's tickets are: a private ride keeps its name
  const sessions = await loadTicketSessions([input.sessionId], acct);
  // A breakfast spot for community members only (bike_slots._bfm, 2026-11-13; lib/tickets.ts bfForRows) is told on the
  // confirmation's ticket to a member alone, as My Account's ticket tells it: the members gate's own answer, asked only
  // for such a ride; a failed check reads as no.
  const read = sessions.get(input.sessionId) ?? null;
  // A Saturday ride's is told only after the check-in at the ride (2026-12-11; bfIn): never on a booking just made.
  const session = read ? bfForRows(read, read.bfMembers ? (await rpcCall<boolean>("community_member", { p_id: acct.id, p_token: acct.token })).data === true : false, tickets) : read;
  // the ride's route on the confirmation's ticket, as My Bookings draws it (a Routes page item, or the circuit drawn), in the
  // page's language
  const lang = typeof (body as Record<string, unknown> | null)?.lang === "string" ? String((body as Record<string, unknown>).lang) : "en";
  const route = session ? ticketRoute(session, routeItems(await loadSiteContent(), asLocale(lang))) : null;
  return json({
    ok: true,
    tickets,
    session,
    route,
    // the rows as the database stored them, for a ticket my_bookings did not return in time
    booked: r.booked,
    addonsSaved: r.addonsSaved,
    ...(r.lockerSay ? { locker: r.lockerSay } : {}),
    // the locker asked for above already, before a payment that turned out not to be needed or could not start
    ...(lockerRes ? { lockerRes } : {}),
    ...(noteSaved === undefined ? {} : { noteSaved }),
    // a KAUST Triathlon relay: the team started or joined with the booking, or why it was not (the ticket asks again)
    ...(r.tri ? { tri: r.tri } : {}),
    ...(triTeams ? { triTeams } : {}),
    // paying was required but could not start, and the booking could not be undone: the tickets carry Pay now
    ...(payDue ? { payDue: true } : {}),
    ...(walletPaid ? { walletPaid: true } : {}),
    ...(vlTeams.length ? { vlTeams } : {}),
  });
}

/** Several dates booked in one go (`more`: the other dates' ids; the booking app's _mdtSubmit): one answer with every
 *  ticket, each ticket's session, and the dates that were not booked with their refusals. The note goes on each date's
 *  booking, as the booking app puts it. Refused as a single booking is only when no date was booked; `ask`: the details the
 *  dates themselves make due (makeSeveral), given before any of them is booked. */
async function several(acct: Parameters<typeof makeSeveral>[0], input: Parameters<typeof makeSeveral>[1], ids: string[], body: Record<string, unknown>, today: string) {
  const { made, failed, ask } = await makeSeveral(acct, input, ids, today);
  if (!made.length) return json({ ok: false, error: failed[0].error, ...(failed[0].detail ? { detail: failed[0].detail } : {}), failed, ...(ask ? { ask } : {}) }, STATUS[failed[0].error] ?? 409);
  const args = { p_id: acct.id, p_token: acct.token };
  const booked = made.flatMap((m) => m.booked.map((b) => ({ ...b, sessionId: m.session.id })));
  const order = new Map(booked.map((b, i) => [b.id, i]));
  let tickets = made.flatMap((m) => m.rows).map(ticketRow).filter((x): x is TicketRow => !!x).sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  const note = noteOf(body.note);
  let noteSaved: boolean | undefined;
  if (note) {
    const saved = new Set<string>();
    for (const m of made) {
      const own = m.booked.find((b) => !b.friend)?.id;
      if (!own) continue;
      const n = await rpcCall<{ ok?: boolean }>("booking_note_set", { ...args, p_booking: own, p_note: note });
      if (!n.error && n.data?.ok === true) saved.add(own);
    }
    noteSaved = saved.size === made.length;
    tickets = tickets.map((x) => (saved.has(x.id) ? { ...x, riderNote: note } : x));
  }
  if (await savedRidersOn()) for (const rider of saveRidersOf(body.saveRiders)) await rpcCall("customer_rider_save", { ...args, p_rider: rider });
  const sessions = Object.fromEntries(await loadTicketSessions(made.map((m) => m.session.id), acct));
  const session = sessions[made[0].session.id] ?? null;
  const route = session ? ticketRoute(session, routeItems(await loadSiteContent(), asLocale(typeof body.lang === "string" ? body.lang : "en"))) : null;
  return json({ ok: true, tickets, session, sessions, route, booked, addonsSaved: true, failed, ...(noteSaved === undefined ? {} : { noteSaved }) });
}
