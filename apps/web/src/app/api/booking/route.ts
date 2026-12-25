import { visitorHeaders } from "@/lib/account";
import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { makeBooking, makeSeveral, readInput, rpcCall, saveAlso } from "@/lib/booking-server";
import { alsoOf } from "@/lib/xp/party";
import { noteOf, saveRidersOf } from "@/lib/booking-xp";
import { mdtIdsOf } from "@/lib/booking-draft";
import { triTeamsOf } from "@/lib/ktri";
import { savedRidersOn } from "@/lib/xp/riders-on";
import { cookieValue } from "@/lib/live";
import { loadTicketSessions } from "@/lib/tickets-data";
import { bfForRows, ticketRoute, ticketRow, type TicketRow } from "@/lib/tickets";
import { loadSiteContent } from "@/lib/site";
import { routeItems } from "@/lib/route-names";
import { asLocale } from "@/lib/content";
import { riyadhClock } from "@/lib/workshop-days";
import { shirtClean, shirtRefused } from "@/lib/shirt";
import { withinLimit } from "@/lib/rate-limit";
import { jsonBody } from "@/lib/capped-body";

// POST /api/booking: a rider books a ride on the website (the owner, 2026-10-03: full booking on
// the website; the user, 2026-11-19: "make sure all customers can do everything they want in the booking app to do it on
// the main website"), through the booking app's own customer_create_booking with the id and token from the account
// cookie - never from the body. The body names the ride and the riders; every price is the database's
// (_enforce_booking_price), every rule the app's (lib/booking-server.ts) and the database's. Only this site's own pages
// may call it. The answer is the tickets. Paid rides are paid at the desk, as in the booking app: paying online stays on
// staging until Moyasar can run on live (the user, 2026-11-19), so nothing here starts a payment. No email is sent (the
// user, 2026-11-08: no email or SMS messages for now).
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const STATUS: Record<string, number> = { signin: 401, origin: 403, invalid: 400, generic: 502 };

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
  if (others.length) return several({ ...acct, name: String(profile.name ?? ""), profile }, input, [input.sessionId, ...others], body as Record<string, unknown>, today);
  const r = await makeBooking({ ...acct, name: String(profile.name ?? ""), profile }, input, today, fetch, visitorHeaders(req));
  if (!r.ok) return json({ ok: false, error: r.error, ...(r.detail ? { detail: r.detail } : {}), ...(r.typeLeft ? { typeLeft: r.typeLeft } : {}) }, STATUS[r.error] ?? 409);

  // The tickets as My Account draws them: my_bookings' rows, and the session as the ticket reads it.
  const order = new Map(r.booked.map((b, i) => [b.id, i]));
  let tickets = r.rows.map(ticketRow).filter((x): x is TicketRow => !!x).sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  // The steps at /experiences/<kind>/<date>/book (the owner's picks of 2026-12-01) send two things more, both saved once
  // the booking stands and neither able to undo it: the rider's note for the booth, on the booking's first row
  // (booking_note_set, as the booking app saves its own), and the riders added in place, kept on the account for the
  // next booking (customer_rider_save, XK03-B; a database without it keeps none and nothing is said).
  const more = (body ?? {}) as Record<string, unknown>;
  // The other bikes a rider who waits for a full type would take (`also`, by rider; booking_wl_also): saved on the rows
  // that wait. One the database seats at once is told as it now stands, its number read again.
  const also = alsoOf(more.also, input.riders.length);
  let booked = r.booked, alsoLost = false;
  if (also && r.booked.some((b) => b.status === "waitlist")) {
    const a = await saveAlso({ p_id: acct.id, p_token: acct.token }, r.booked, input.riders, also);
    alsoLost = a.lost;
    if (a.seated.length) {
      const now = await rpcCall<Record<string, unknown>[]>("my_bookings", { p_id: acct.id, p_token: acct.token });
      const fresh = new Map((Array.isArray(now.data) ? now.data : []).map((x) => [String(x.id ?? ""), x]));
      booked = r.booked.map((b) => { const x = a.seated.find((y) => y.id === b.id); return x ? { ...b, status: x.status, price: x.price } : b; });
      tickets = tickets.map((x) => {
        const at = a.seated.find((y) => y.id === x.id), row = at && fresh.get(x.id);
        if (!at) return x;
        return (row && row.status !== "waitlist" && ticketRow(row)) || { ...x, status: "waiting" as const, type: at.type || x.type, size: at.size ?? undefined };
      });
    }
  }
  const note = noteOf(more.note);
  let noteSaved: boolean | undefined;
  if (note) {
    const first = r.booked[0].id;
    const n = await rpcCall<{ ok?: boolean }>("booking_note_set", { p_id: acct.id, p_token: acct.token, p_booking: first, p_note: note });
    noteSaved = !n.error && n.data?.ok === true;
    if (noteSaved) tickets = tickets.map((x) => (x.id === first ? { ...x, riderNote: note } : x));
  }
  if (await savedRidersOn()) for (const rider of saveRidersOf(more.saveRiders)) await rpcCall("customer_rider_save", { p_id: acct.id, p_token: acct.token, p_rider: rider });
  // a relay team just started or joined: the ticket shows each teammate's first name and legs, nothing more
  // (customer_tri_teams, as My Bookings reads them); a read that fails names nobody yet
  const triTeams = r.tri && "team" in r.tri
    ? [...triTeamsOf((await rpcCall<unknown>("customer_tri_teams", { p_id: acct.id, p_token: acct.token })).data)].filter(([id]) => r.booked.some((b) => b.id === id)).map(([entryId, t]) => ({ entryId, ...t }))
    : null;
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
    booked,
    addonsSaved: r.addonsSaved,
    ...(alsoLost ? { alsoSaved: false } : {}),
    ...(r.lockerSay ? { locker: r.lockerSay } : {}),
    ...(noteSaved === undefined ? {} : { noteSaved }),
    // a KAUST Triathlon relay: the team started or joined with the booking, or why it was not (the ticket asks again)
    ...(r.tri ? { tri: r.tri } : {}),
    ...(triTeams ? { triTeams } : {}),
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
      const n = await rpcCall<{ ok?: boolean }>("booking_note_set", { ...args, p_booking: m.booked[0].id, p_note: note });
      if (!n.error && n.data?.ok === true) saved.add(m.booked[0].id);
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
