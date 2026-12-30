import { BLOOD_NAME, bloodName } from "@/content/blood-words";
import { FARM_NAME, farmName } from "@/content/farm-words";
import { FRI_NAME, friName } from "@/content/fri-words";
import { TESTRIDE_NAME, testrideName } from "@/content/testride-words";
import { TYOUTH_NAME, tyouthName } from "@/content/tyouth-words";
import { T100_NAME, t100Name } from "@/content/t100-words";
import { experiencesSchema } from "@/content/pages/experiences";
import { serverL } from "@/i18n/dicts";
import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { accountBookings, rpcServer } from "@/lib/account";
import { asLocale, resolvePage } from "@/lib/content";
import { bfRateDue, bfWaiting, formOf, pendingRating, ratingNoBike, rideWord, type RatingPart } from "@/lib/rating";
import { tmAboutOfKind } from "@/lib/testimonials";
import { kindNames, sessionName } from "@/lib/rides";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { loadSiteContent } from "@/lib/site";
import { bizOf } from "@/lib/biz";
import { asksGotBooked } from "@/lib/care";
import { accWords } from "@/components/account/AccountMenu.words";
import { DESK_RATE } from "@/lib/desk-rating";
import { deskRideOf } from "@/lib/desk-rating-server";
import { bfForRows, bookingRef, breakfastFor, fmtDayDate, ticketRow } from "@/lib/tickets";
import { loadTicketSessions } from "@/lib/tickets-data";
import { riyadhClock } from "@/lib/workshop-days";
import { crossSiteRead } from "@/lib/cross-site";

// GET /api/account/pending-rating?locale=xx: the ride a signed-in rider must rate before anything
// else (the booking app's _pendingRatingId), for the pop-up every page shows (RatingGateLoader,
// the owner 2026-10-03: "open whenever a customer opens the website or signs in"). Signed out it
// answers from the cookie alone, without asking the database; signed in it reads the rider's own
// bookings once (my_bookings) and, when one waits, that ride's session for its kind and its name,
// and on the Saturday ride the restaurant its breakfast was at, which the form's breakfast box names
// (the owner, 2026-10-05; the Arabic name on the Arabic page when it has one).
// ?rate=tonight (the return desk's code, lib/desk-rating.ts): tonight's ride too, staff having closed the night or not,
// after an older one that waits. It is a ride still going on, so its pop-up can be left (`later`: Cancel, in the page's
// language), as the booking app's.
// A connection asks 30 times a minute at most (lib/rate-limit.ts; past that, 429 and the pop-up waits
// for the next page).
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function GET(req: Request) {
  const foreign = crossSiteRead(req);
  if (foreign) return foreign;
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ signedIn: false });
  if (!(await withinLimit(req, "account-check", undefined, acct.id))) return json({ error: "busy" }, 429);
  const q = new URL(req.url).searchParams, locale = q.get("locale") || "en";
  const rows = await accountBookings(acct);
  const clock = riyadhClock(new Date()), desk = async () => { const r = await deskRideOf(acct, rows); return r && !r.rated ? r : null; };
  const must = pendingRating(rows, clock.slice(0, 10)), ride = must ?? (q.get("rate") === DESK_RATE ? await desk() : null);
  // no ride to rate: a rated Saturday ride whose restaurant is still to ask, once its session's time has come (2026-12-15)
  const bf = ride ? [] : bfWaiting(rows, clock.slice(0, 10)).slice(0, 5);
  if (!ride && !bf.length) return json({ signedIn: true, pending: null });
  const L = asLocale(locale), tx = serverL(locale);
  // the session as the account sees it (its token): a private ride keeps its name and its kind's form
  const [sessions, content] = await Promise.all([loadTicketSessions(ride ? [ride.sessionId] : bf.map((r) => r.sessionId), acct), loadSiteContent()]);
  const gate = ride ?? bf.find((r) => bfRateDue(r.date, sessions.get(r.sessionId)?.bfRate, clock));
  if (!gate) return json({ signedIn: true, pending: null });
  const s0 = sessions.get(gate.sessionId);
  // a breakfast spot for community members only is named to a member alone (bike_slots._bfm, 2026-11-13; bfForRows)
  // and a Saturday ride's only to a rider who was checked in on it, or let in by staff (2026-12-11; bfIn)
  const s = s0 ? bfForRows(s0, s0.bfMembers ? (await rpcServer<boolean>("community_member", { p_id: acct.id, p_token: acct.token })).data === true : false, rows.map(ticketRow)) : s0;
  const names = { ...kindNames(resolvePage(experiencesSchema, content, L).dates), petromin: tx("Petromin", "بترومين"), blood: bloodName(tx), farm: farmName(tx), fri: friName(tx), tyouth: tyouthName(tx), testride: testrideName(tx), t100r: t100Name(tx) };
  const enNames = { ...kindNames(resolvePage(experiencesSchema, content, "en").dates), blood: BLOOD_NAME, farm: FARM_NAME, fri: FRI_NAME, tyouth: TYOUTH_NAME, testride: TESTRIDE_NAME, t100r: T100_NAME };
  // a run says run, the pool, the workshop, an event and Victory Lap say session, never ride (2026-10-18)
  const word = rideWord(s?.kind, gate.sessionId);
  const noBike = ratingNoBike(gate.ownBike, s, gate.sessionId), biz = bizOf(content);
  return json({
    signedIn: true,
    pending: {
      entryId: gate.entryId,
      name: s ? sessionName(s, names, enNames, L !== "en", L === "ar") : word === "ride" ? tx("Ride", "جولة") : tx("Session", "الفعالية"),
      when: fmtDayDate(gate.date, locale),
      form: ride ? formOf(s?.kind) : "social",
      part: (!ride ? "bf" : formOf(s?.kind) === "social" && !bfRateDue(gate.date, s0?.bfRate, clock) ? "ride" : null) satisfies RatingPart | null,
      noBike,
      run: word === "run",
      session: word === "session",
      restaurant: breakfastFor(s, L)?.name ?? null,
      // a score at or under this asks why (the booking app's rg_low, Settings > Business)
      rgLow: biz.rgLow,
      // Care (2026-12-03, lib/care.ts): the low line, "Did you get the bike you booked?" on a circuit or Petromin night
      // with one of our bikes, and the Google review link staff set (none while empty)
      careLow: biz.careLow,
      askBooked: asksGotBooked(s?.kind, noBike),
      googleReviewUrl: biz.googleReviewUrl,
      // the booking's number, for the message to the team after a low score (card 32)
      bookingNo: rows.map(ticketRow).flatMap((r) => (r && r.id === gate.entryId ? [bookingRef(r, s0)] : []))[0] ?? "",
      // what the booking was, for the ask to share a 9 or 10 as a testimonial (2026-11-18)
      about: tmAboutOfKind(s?.kind),
      later: ride && !must ? accWords(locale).cancel : null,
    },
  });
}
