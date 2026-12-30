// A rider's record on My Account, as the booking app's account page reads it (91816da, 2026-10-01):
// Your rides (_myrStats) and the two closest badges (bd-next in _mrBadgesRow), worked out from the
// account's own my_bookings rows with the booking app's rules (_mrBadges, _bdgRuns, _bdgSeason,
// _bdgPerfect, _mrStreak). Plain logic, so it can be tested; the data comes from lib/ride-record-data.ts.
import { rideCompleted, ticketRow, type TicketRow } from "./tickets";
import type { RideKind } from "./rides";
import { BIKE_KINDS, isNonBike } from "./bike-kinds";
import { FRI_GROUP_KM } from "./fri";
import { vlEdOf, type VlEd } from "./vlap";
import type { BadgeReq } from "./badge-request";

/** What the record needs of a session: its kind, and whether it costs nothing (_isFreeRide). */
export type RecordSession = { kind: RideKind; freeRide: boolean; approval?: boolean; groupKm?: { beg: number; int: number }; friGroupKm?: { f60: number; f80: number }; one?: boolean; km?: number;
  /** Victory Lap's edition when it is the 2nd (sessions.vl.ed; lib/vlap.ts vlEdOf); absent on the first and on any other kind. */
  vlEd?: VlEd;
  /** The route it followed (sessions.route_slug; My records' Routes ridden, lib/my-records.ts), null for none; absent when not read. */
  route?: string | null };
/** A night on a bike (lib/bike-kinds.ts BIKE_KINDS): the only nights Your rides and the ride badges count
 *  (the owner, 2026-10-18: the pool, the workshop, an event, a run and Victory Lap are not rides). A session
 *  that did not load counts unless its id names a kind without a bike. */
export const onBike = (sessionId: string, sessions: Map<string, RecordSession>): boolean => {
  const x = sessions.get(sessionId);
  return x ? BIKE_KINDS.has(x.kind) : !isNonBike(null, sessionId);
};
/** A badge as badge_catalog / badge_seasons / customer_my_badges hand it back. */
export type BadgeRow = {
  slug: string; note?: string | null; at?: string | null; icon?: string | null; color?: string | null; system?: boolean | null; auto?: boolean | null;
  name?: string | null; name_ar?: string | null; description?: string | null; description_ar?: string | null;
  /** badge_catalog: true when only its holders see it (staff's "Customers and members see it" switch, off) */
  held_only?: boolean | null;
  rule?: { rides?: number; windows?: { from?: string; to?: string }[] } | null;
};
export type BadgeData = { catalog: BadgeRow[]; weeks: { w: string; ids: string[] }[] | null; seasons: BadgeRow[]; mine: BadgeRow[];
  /** friends who rode with the account's invite (customer_referral's rode), for Recruiter; null or absent while unknown */
  referralRode?: number | null;
  /** the badges the account asked for (customer_my_badge_requests, lib/badge-request.ts); null or absent: none offered */
  requests?: BadgeReq[] | null };

/** The app's own badges by slug: [glyph, colour] (the booking app's BD_SYS). Their words are in
 *  RideRecord.text.ts under the same slug. Run for Her's pink ribbon is drawn on the 'pink' special
 *  medal, which the badges table cannot hold (it stores the badge as 'red'). */
/** The Saturday social rides with Defe that earn Rode with Defe (session ids; the booking app's DEFE_RIDE_IDS). */
export const DEFE_RIDE_IDS = ["2026-10-24"];
/** A Farm House Night's session id ('<date>-fh', lib/farm.ts): the Farmhouse Night badge reads it when the session itself did not load. */
const FARM_ID = /^\d{4}-\d\d-\d\d-fh(-|$)/;
/** A Tee Painting Workshop's session id ('<date>-tp', lib/paint.ts): its badge reads it when the session itself did not load. */
const PAINT_ID = /^\d{4}-\d\d-\d\d-tp(-|$)/;
/** A KAUST Triathlon's session id ('<date>-kt', lib/ktri.ts): its Visitor badge reads it when the session itself did not load. */
const KTRI_ID = /^\d{4}-\d\d-\d\d-kt(-|$)/;
/** A Riyadh Marathon Build Up Race's session id ('<date>-rm', lib/rm10k.ts): its badge reads it when the session itself did not load. */
const RM_ID = /^\d{4}-\d\d-\d\d-rm(-|$)/;
/** An AlUla Trail Race Trip's session id ('<date>-al', lib/alula.ts): its badge reads it when the session itself did not load. */
const AL_ID = /^\d{4}-\d\d-\d\d-al(-|$)/;
/** A Friday Ride's session id ('<date>-fr', lib/fri.ts): its ladder reads it when the session itself did not load. */
const FRI_ID = /^\d{4}-\d\d-\d\d-fr(-|$)/;
const VL_ID = /^\d{4}-\d\d-\d\d-vl(-|$)/;
/** Which Victory Lap a booking's date was (the booking app's fVl, fVl2): 0 for no Victory Lap, else its edition. The
 *  session's kind, else its id's -vl, as a race over is not always among the sessions read; the edition by the
 *  session's mark, else by the date's id (lib/vlap.ts VL_ED2_IDS). */
export function vlEdition(sessionId: string, sessions: Map<string, RecordSession>): 0 | VlEd {
  const x = sessions.get(sessionId);
  if (x ? x.kind !== "vlap" : !VL_ID.test(sessionId)) return 0;
  return x?.vlEd === 2 ? 2 : vlEdOf(null, sessionId);
}

export const BADGE_SYS: Record<string, [string, string]> = {
  first_lap: ["flag", "green"], regular: ["wheel", "teal"], podium: ["podium", "purple"], front_row: ["one", "gold"], carbon: ["bike", "silver"],
  alvas_tt: ["alvas_tt", "purple"], // Rode the ALVAS TT Bike: the bike itself (Medal.tsx), given by staff, the level over Carbon Club (2026-12-30)
  streak: ["flame", "orange"], squad: ["people", "blue"], fuel: ["bottle", "red"], corniche25: ["wave", "blue"],
  marshal: ["shield", "orange"], pit_crew: ["wrench", "silver"], green_flag: ["wflag", "green"], super_licence: ["card", "purple"],
  scrutineer: ["search", "teal"], champion: ["trophy", "gold"], spirit: ["heart", "red"], t100: ["t100", "gold"], t100_sprint: ["t100_sprint", "blue"], t100_run: ["t100_run", "silver"], ironman_703: ["ironman_703", "silver"], ironman_1406: ["ironman_1406", "gold"], kaust_triathlon: ["kaust_triathlon", "blue"], kaust_triathlon_visitor: ["kaust_tri_vis", "teal"],
  // Summer Splash Jeddah 2026 (the booking app, 2026-12-08): given when staff link a rider's 5 KM or 2 KM result, held only
  summer_splash: ["summer_splash", "blue"],
  // Longest Ride Gold, Silver and Bronze: given and taken by the database as the Longest ride leaderboard moves (the booking
  // app, 2026-11-27, rentals 20261127180000), held only and never requested
  lr_gold: ["lr1", "gold"], lr_silver: ["lr2", "silver"], lr_bronze: ["lr3", "orange"],
  complete_profile: ["profile", "special"],
  national_day_96: ["n96", "national"], back_on_track: ["return", "teal"], safety_car: ["beacon", "orange"], endurance: ["clock", "purple"],
  triple_crown: ["crown", "gold"], slipstream: ["wind", "green"], paceline: ["wind", "blue"], peloton: ["wind", "gold"],
  rolling_start: ["wind", "teal"], grand_tour: ["wind", "purple"], hall_of_fame: ["wind", "special"],
  tailwind: ["wind", "silver"], momentum: ["wind", "orange"], // the Saturday ladder's 2- and 3-ride steps (the booking app, 2026-11-13)
  // the Friday Ride ladder: 1, 2, 3, 5, 10, 25, 50, 100 Friday Rides, the sun over the road (the booking app, 2026-12-30)
  first_light: ["sunrise", "teal"], second_wind: ["sunrise", "silver"], breakaway: ["sunrise", "orange"], tempo: ["sunrise", "green"], echelon: ["sunrise", "blue"], road_captain: ["sunrise", "gold"], queen_stage: ["sunrise", "purple"], monument: ["sunrise", "special"],
  km20: ["road", "green"], km40: ["road", "blue"], km70: ["road", "purple"], km100: ["road", "gold"], // the distance ladder (2026-10-16)
  clean_sheet: ["calcheck", "green"], works_team: ["briefcase", "teal"],
  company_challenge: ["briefcase", "blue"], // Company Challenge: given by the database after the challenge's last day (the booking app, 2026-11-13)
  perfect_week: ["calstar", "purple"], perfect_month: ["calcrown", "gold"],
  run_for_her: ["ribbon", "pink"],
  victory_lap: ["lapring", "vlap"], // Victory Lap's lap ring, on its own special medal, purple into black (2026-10-17)
  victory_lap_2: ["lapring2", "vlap"], // Victory Lap 2nd Edition (the booking app, 2026-12-27): the same lap ring, a 2 inside it, on the same medal
  defe_ride: ["defewheel", "defe"], // Rode with Defe: the ribbon wheel, rose into berry (2026-10-18)
  defe_5k: ["defe", "defe"], // the DEFE 5KM Run: Defe's ribbon inside the finisher's ring, rose into berry (2026-10-18)
  // Build Up 10K (the booking app, 2026-12-24): the race medal, 10K struck on the race's orange, on a charcoal ribbon (Medal's RACE)
  rm_buildup: ["rm10k", "orange"],
  blood_donor: ["drop", "red"], // Blood Donor: a drop with a heart, on the ordinary red medal (2026-11-05)
  blood_visitor: ["dropo", "teal"], // Blood Donation Visitor: the drop's outline with a heart inside, on the teal medal (2026-11-06)
  alula_trip: ["alula", "alula"], // AlUla Trail Race Trip: Elephant Rock under the sun, on its own medal, sand into clay into rock (2026-12-28)
  tee_painting: ["tee", "paint"], // Tee Painting Workshop: a T-shirt with brush strokes and paint drops, on its own Paint Splash medal (2026-11-24)
  farmhouse_night: ["barn", "farm"], // Farmhouse Night: a barn under a crescent moon, on its own special medal, peach into rust and wine (2026-11-14)
  volunteer: ["hand", "volunteer"], // Volunteer: a raised hand on its own blue special medal, given by staff (2026-11-05)
  // the hours ladder's levels: the database gives each with the volunteer's hours (the booking app, 2026-11-06 review, VL14)
  volunteer_10: ["hand", "teal"], volunteer_25: ["hand", "purple"], volunteer_50: ["hand", "gold"], volunteer_100: ["hand", "blue"],
  microvan: ["microvan", "green"], // Drove the MicroVan: the van itself on a green medal (Medal.tsx), given by staff for driving it, held only (2026-12-30)
  goal_reached: ["target", "green"], // Goal reached: the rider's own goal on Stats (lib/goal.ts, 2026-12-30), given by the database, held only
  swim_instructor: ["swim", "blue"], // Swimming Instructor: a swimmer's front crawl above the water, on the blue medal, given by staff (2026-11-12)
  talent_scout: ["pass", "gold"], // Talent Scout: a work pass on its lanyard, on the gold medal, given by staff for helping a member get a job (2026-11-12)
  // Recruiter (the booking app, 2026-11-08): friends who made an account with the rider's invite and finished a paid ride
  recruiter: ["people", "green"], recruiter_3: ["people", "teal"], recruiter_5: ["people", "purple"], recruiter_10: ["people", "gold"],
  // the staff ladders' higher levels and Front Row's (the booking app, 2026-10-12)
  senior_marshal: ["shield", "blue"], chief_marshal: ["shield", "gold"], pit_boss: ["wrench", "teal"], crew_chief: ["wrench", "gold"],
  clear_track: ["wflag", "teal"], track_guardian: ["wflag", "gold"], tech_inspector: ["search", "blue"], chief_scrutineer: ["search", "gold"],
  hat_trick: ["trophy", "purple"], grand_champion: ["trophy", "red"], fair_play: ["heart", "purple"], heart_of_race: ["heart", "gold"],
  bike_owner: ["bike", "green"], road_owner: ["bike", "blue"], carbon_owner: ["bike", "special"], pole_position: ["one", "purple"], pole_master: ["one", "red"],
  // levels 4 and 5 of the seven ladders (2026-10-12: "1 5 10 are too low even if you need to increase the number of levels")
  clerk_of_course: ["shield", "red"], race_director: ["shield", "special"], team_manager: ["wrench", "red"], team_principal: ["wrench", "special"],
  flag_bearer: ["wflag", "red"], track_legend: ["wflag", "special"], tech_delegate: ["search", "red"], chief_engineer: ["search", "special"],
  dynasty: ["trophy", "blue"], world_champion: ["trophy", "special"], ride_ambassador: ["heart", "red"], soul_of_ride: ["heart", "special"],
  grid_leader: ["one", "blue"], pole_legend: ["one", "special"],
  winter_series: ["snow", "blue"], ramadan_nights: ["lantern", "purple"], founding_day: ["fort", "orange"],
};
/** The badges staff give by hand that the app knows itself (BDG_GIVEN_SYS): shown where the
 *  database has no catalogue. */
const GIVEN_SYS = ["marshal", "senior_marshal", "chief_marshal", "clerk_of_course", "race_director",
  "pit_crew", "pit_boss", "crew_chief", "team_manager", "team_principal",
  "green_flag", "clear_track", "track_guardian", "flag_bearer", "track_legend",
  "scrutineer", "tech_inspector", "chief_scrutineer", "tech_delegate", "chief_engineer",
  "champion", "hat_trick", "grand_champion", "dynasty", "world_champion",
  "spirit", "fair_play", "heart_of_race", "ride_ambassador", "soul_of_ride", "t100", "t100_sprint", "t100_run",
  "alvas_tt", "bike_owner", "road_owner", "carbon_owner", "volunteer", "volunteer_10", "volunteer_25", "volunteer_50", "volunteer_100"];
/** Badges staff give that a rider sees only once they hold one (BDG_HELD_ONLY): never greyed under Badges to earn,
 *  never offered to request (the booking app, 2026-11-12: Talent Scout, for helping someone from the community get a job anywhere,
 *  "only visible for its holders"; 2026-12-30: Super Licence, Learn to ride's badge, "only for its earners show it"). */
export const HELD_ONLY = new Set(["lr_gold", "lr_silver", "lr_bronze", "kaust_triathlon", "kaust_triathlon_visitor", "summer_splash", "company_challenge", "talent_scout", "swim_instructor", "national_day_96", "run_for_her", "defe_5k", "victory_lap", "victory_lap_2", "defe_ride", "blood_donor", "blood_visitor", "farmhouse_night", "tee_painting", "alula_trip", "rm_buildup", "back_on_track", "microvan", "super_licence", "goal_reached"]);
/** Badges the database gives for what the rider did alone: never said to be given by the team. */
export const OWN_DOING = new Set(["goal_reached"]);
/** Whether only a badge's holders see it (the booking app's _bdgHeldOnly, 2026-11-12: "add a switch to all badges that has
 *  to do with the visibility of the badges to customers and members"): the catalogue's held_only, staff's switch in
 *  Community > Badges, else the start the app keeps (def): HELD_ONLY, the ride badges rideBadges marks hide. */
export const heldOnly = (row: BadgeRow | null | undefined, def: boolean): boolean => (row && typeof row.held_only === "boolean" ? row.held_only : def);

/** Badge ladders (the booking app's BDG_LADDERS, 2026-10-09: "the same way it's done in clash of clans
 *  achievements"): badges that count the same thing to a higher number are the levels of one badge,
 *  lowest first. A level reached brings every level under it, given by staff or earned by riding
 *  ("getting the t100 automatically gives the ones before"). The badges staff give have levels too
 *  (2026-10-12: "put levels and multiple badges in each one"), and so does Front Row; Bike Owner climbs
 *  from any bike bought from us to a road bike, then a carbon road bike. */
export const LADDERS: string[][] = [
  ["first_lap", "regular", "podium", "corniche25"], ["streak", "safety_car", "endurance"],
  ["rolling_start", "tailwind", "momentum", "slipstream", "paceline", "peloton", "grand_tour", "hall_of_fame"],
  ["first_light", "second_wind", "breakaway", "tempo", "echelon", "road_captain", "queen_stage", "monument"], // the Friday Ride ladder (the booking app, 2026-12-30)
  ["perfect_week", "perfect_month"], ["t100_sprint", "t100"],
  ["ironman_703", "ironman_1406"], // Ironman 70.3 and 140.6, staff-given (the booking app, 2026-11-13)
  ["km20", "km40", "km70", "km100"], // the distance ladder (the booking app, 2026-10-16)
  // five levels each since 2026-10-12: 1/10/25/50/100, Champion's and Front Row's 1/5/10/25/50
  ["marshal", "senior_marshal", "chief_marshal", "clerk_of_course", "race_director"], ["pit_crew", "pit_boss", "crew_chief", "team_manager", "team_principal"],
  ["green_flag", "clear_track", "track_guardian", "flag_bearer", "track_legend"], ["scrutineer", "tech_inspector", "chief_scrutineer", "tech_delegate", "chief_engineer"],
  ["champion", "hat_trick", "grand_champion", "dynasty", "world_champion"], ["spirit", "fair_play", "heart_of_race", "ride_ambassador", "soul_of_ride"],
  ["front_row", "pole_position", "pole_master", "grid_leader", "pole_legend"], ["bike_owner", "road_owner", "carbon_owner"], ["carbon", "alvas_tt"],
  // the hours ladder (the booking app, 2026-11-06 review, VL14): Volunteer, then 10 / 25 / 50 / 100 hours
  ["volunteer", "volunteer_10", "volunteer_25", "volunteer_50", "volunteer_100"],
  // friends who rode with the rider's invite (the booking app, 2026-11-08): 1 / 3 / 5 / 10
  ["recruiter", "recruiter_3", "recruiter_5", "recruiter_10"],
  // the monthly challenge met, and the club goal helped reach (the booking app, 2026-11-11): 1 / 3 / 6 / 12 months
  ["challenge_1", "challenge_3", "challenge_6", "challenge_12"], ["club_goal_1", "club_goal_3", "club_goal_6", "club_goal_12"],
];
const LADDER_OF = new Map(LADDERS.flatMap((L) => L.map((s, i) => [s, [L, i]] as const)));
/** A set of slugs held, with every level under each one (_bdgClimb). */
/** A slug's place on its ladder, [level, levels]; null off any ladder (a badge request's "Level 2 of 5"). */
export function ladderLevel(slug: string): [number, number] | null {
  const l = LADDERS.find((L) => L.includes(slug));
  return l ? [l.indexOf(slug) + 1, l.length] : null;
}
export function climb(on: Iterable<string>): Set<string> {
  const o = new Set(on);
  for (const s of [...o]) { const l = LADDER_OF.get(s); if (l) for (const x of l[0].slice(0, l[1])) o.add(x); }
  return o;
}

/** Weeks since 1970 on the rides' calendar, Sunday first (_bdgWk), from a YYYY-MM-DD. */
export const weekOf = (ds: string) => Math.floor((Date.parse(`${ds.slice(0, 10)}T00:00:00Z`) / 864e5 + 4) / 7);

/** The Saturday ride of 26 December 2026 was called off, and whoever rides on 2 January 2027 keeps their weeks in a row
 *  (the booking app's _wkKept, 2026-12-25). From a rider's ridden days, how to number them: that week, when nothing was
 *  ridden in it, is taken out (the weeks before it move up by one) until 2 January is over, and for good for those who
 *  rode that day. */
export function keptWeek(days: string[], today: string): (ds: string) => number {
  const off = weekOf("2026-12-26"), back = "2027-01-02", d10 = days.map((d) => d.slice(0, 10));
  const on = weekOf(today) >= off && (today <= back || d10.includes(back)) && !d10.some((d) => weekOf(d) === off);
  return (ds) => { const w = weekOf(ds); return on && w < off ? w + 1 : w; };
}

/** The longest run of ridden weeks, strict (best) and with one quiet week in any four forgiven
 *  (bestS), and the forgiving run still going (curS); this week is never a miss (_bdgRuns). A second
 *  quiet week too soon after the first starts the run again the week after the first, with the second
 *  as its one forgiven week; two quiet weeks in a row end it. */
export function weekRuns(dates: string[], today: string): { best: number; bestS: number; curS: number } {
  const W = new Set(dates.map(keptWeek(dates, today)).filter(Number.isFinite)), now = weekOf(today);
  let best = 0, run = 0, bestS = 0, start: number | null = null, last: number | null = null, miss: number | null = null;
  for (let w = W.size ? Math.min(...W) : now + 1; w <= now; w++) {
    if (W.has(w)) { run++; best = Math.max(best, run); if (start == null) start = w; last = w; bestS = Math.max(bestS, last - start + 1); continue; }
    run = 0; if (w === now) break;
    if (start != null && (miss == null || w - miss >= 4)) miss = w;
    else if (start != null && miss != null && w - miss > 1) { start = miss + 1; miss = w; }
    else start = miss = null;
  }
  return { best, bestS, curS: start != null && last != null ? last - start + 1 : 0 };
}

/** Consecutive ridden weeks counted back from this week, or last week (_mrStreak). */
export function weekStreak(dates: string[], today: string): number {
  const W = new Set(dates.map(keptWeek(dates, today))), now = weekOf(today);
  let w = W.has(now) ? now : W.has(now - 1) ? now - 1 : null;
  if (w == null) return 0;
  let n = 0;
  while (W.has(w)) { n++; w--; }
  return n;
}

/** A dated badge's rule (_bdgSeason): YYYY-MM-DD windows once, MM-DD every year. */
export function seasonProgress(rule: BadgeRow["rule"], dates: string[], today: string): { on: boolean; rides: number; cur: number | null; curTo: string | null; next: string | null; near: boolean } {
  const rides = Math.min(99, Math.max(1, Number(rule?.rides) || 1)), inst: [string, string][] = [];
  const y1 = Number(today.slice(0, 4)), y0 = Math.min(y1, ...dates.map((d) => Number(d.slice(0, 4))).filter(Boolean)) - 1;
  for (const w of rule?.windows ?? []) {
    const f = String(w?.from ?? ""), to = String(w?.to ?? "");
    if (/^\d{4}-\d\d-\d\d$/.test(f) && /^\d{4}-\d\d-\d\d$/.test(to)) inst.push([f, to]);
    else if (/^\d\d-\d\d$/.test(f) && /^\d\d-\d\d$/.test(to)) for (let y = y0; y <= y1 + 1; y++) inst.push([`${y}-${f}`, `${to < f ? y + 1 : y}-${to}`]);
  }
  let best = 0, cur: number | null = null, curTo: string | null = null, next: string | null = null;
  for (const [f, to] of inst) {
    const n = dates.filter((d) => d >= f && d <= to).length;
    best = Math.max(best, n);
    if (today >= f && today <= to) { cur = n; curTo = to; } else if (f > today && (!next || f < next)) next = f;
  }
  // near: open, or a week or less from opening (the user, 2026-12-30: hide the seasonal badges "until before a week from their start")
  const wk = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 864e5).toISOString().slice(0, 10);
  return { on: best >= rides, rides, cur, curTo, next, near: cur != null || (!!next && next <= wk) };
}

/** Perfect Week and Perfect Month (_bdgPerfect): every session of a week (two or more) ridden. */
export function perfectWeeks(weeks: BadgeData["weeks"], rodeIds: Set<string>, today: string) {
  const W = weeks ? weeks.filter((w) => w && w.w && Array.isArray(w.ids) && w.ids.length >= 2) : null;
  if (!W) return { known: false, any: false, run: 0, best: 0, cur: null as { n: number; of: number } | null };
  const now = weekOf(today);
  let run = 0, best = 0, any = false, cur: { n: number; of: number } | null = null;
  for (const w of W.map((x) => ({ k: weekOf(x.w), ids: x.ids })).filter((x) => x.k <= now).sort((a, b) => a.k - b.k)) {
    const n = w.ids.filter((id) => rodeIds.has(id)).length, full = n === w.ids.length;
    if (w.k === now) cur = { n, of: w.ids.length };
    if (full) { any = true; run++; best = Math.max(best, run); } else if (w.k < now) run = 0;
  }
  return { known: true, any, run, best, cur };
}

/** The two badges already begun with the least left (bd-next in _mrBadgesRow): a count n/of
 *  above zero and under its goal, fewest to go first, then the furthest along. */
/** A ladder's next level counts too, reached levels and all: it is the next badge that ladder gives
 *  (show: the badge to draw, the next level or the badge itself). */
export function closestBadges(list: BadgeItem[]): { item: BadgeItem; show: BadgeItem; n: number; of: number }[] {
  return list.filter((x) => !x.on || x.nx).map((item) => {
    const m = /^(\d+)\/(\d+)$/.exec(item.p ?? "");
    return m && +m[1] > 0 && +m[1] < +m[2] ? { item, show: item.nx ?? item, n: +m[1], of: +m[2] } : null;
  }).filter((x): x is { item: BadgeItem; show: BadgeItem; n: number; of: number } => !!x)
    .sort((x, y) => (x.of - x.n) - (y.of - y.n) || y.n / y.of - x.n / x.of)
    .slice(0, 2);
}

/** Your rides (_myrStats): counted in ride nights (a party is one night, read off the rider's own
 *  row, the lowest number), bike nights only (onBike). Null with no ride yet. */
export type RideStats = { weeks: boolean[]; nWeeks: number; year: number; fav: string | null; minutes: number; first: string | null };
export function rideStats(rows: TicketRow[], sessions: Map<string, RecordSession>, today: string): RideStats | null {
  const nights = new Map<string, TicketRow>();
  for (const r of rows) {
    if (!onBike(r.sessionId, sessions) || !rideCompleted(r, !!sessions.get(r.sessionId)?.freeRide)) continue;
    const c = nights.get(r.sessionId);
    if (!c || (r.queueNum ?? 0) < (c.queueNum ?? 0)) nights.set(r.sessionId, r);
  }
  const N = [...nights.values()];
  if (!N.length) return null;
  const wk = new Set(N.map((r) => weekOf(r.date))), now = weekOf(today);
  const weeks = Array.from({ length: 26 }, (_, i) => wk.has(now - 25 + i));
  const tc = new Map<string, number>();
  for (const r of N) if (r.type && !["Any", "None", "Own"].includes(r.type)) tc.set(r.type, (tc.get(r.type) ?? 0) + 1);
  const fav = [...tc.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return {
    weeks, nWeeks: weeks.filter(Boolean).length,
    year: N.filter((r) => r.date.startsWith(today.slice(0, 4))).length,
    fav, minutes: N.reduce((m, r) => m + (r.rideDuration ?? 0), 0),
    first: N.map((r) => r.date).sort()[0] ?? null,
  };
}

/** The nights the record counts: one row per session, the rider's own (the lowest number), completed
 *  (rideCompleted); bike nights only unless `all`. */
export function recordNights(rows: TicketRow[], sessions: Map<string, RecordSession>, all = false): TicketRow[] {
  const nights = new Map<string, TicketRow>();
  for (const r of rows) {
    if ((!all && !onBike(r.sessionId, sessions)) || !rideCompleted(r, !!sessions.get(r.sessionId)?.freeRide)) continue;
    const c = nights.get(r.sessionId);
    if (!c || (r.queueNum ?? 0) < (c.queueNum ?? 0)) nights.set(r.sessionId, r);
  }
  return [...nights.values()];
}

/** More of the record on Stats (the booking app's _myrMore, the owner, 2026-11-09: "add more stats"): rides by
 *  month over the last twelve months on the KSA calendar, this month last; rides by bike type (not Any or None, an
 *  own bike by its name); and sessions by kind, bike-free ones too (a pool session counts there, never as a ride),
 *  a session the page could not read left out. Counted in nights, as Your rides is. Each list runs most first, a
 *  tie by its name (`name`, in the reader's language). */
export type RideMore = { months: { ym: string; n: number }[]; byType: [string, number][]; byKind: [RideKind, number][] };
export function rideMore(rows: TicketRow[], sessions: Map<string, RecordSession>, today: string,
  name: { type: (t: string) => string; kind: (k: RideKind) => string; locale?: string }): RideMore {
  const N = recordNights(rows, sessions), y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)) - 1;
  const per = new Map<string, number>();
  for (const r of N) per.set(r.date.slice(0, 7), (per.get(r.date.slice(0, 7)) ?? 0) + 1);
  const months = Array.from({ length: 12 }, (_, i) => {
    const ym = new Date(Date.UTC(y, m - 11 + i, 1)).toISOString().slice(0, 7);
    return { ym, n: per.get(ym) ?? 0 };
  });
  const count = <K extends string>(keys: K[], label: (k: K) => string): [K, number][] => {
    const c = new Map<K, number>();
    for (const k of keys) c.set(k, (c.get(k) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1] || label(a[0]).localeCompare(label(b[0]), name.locale));
  };
  const byType = count(N.map((r) => r.type).filter((t): t is string => !!t && t !== "Any" && t !== "None"), name.type);
  const byKind = count(recordNights(rows, sessions, true).map((r) => sessions.get(r.sessionId)?.kind).filter((k): k is RideKind => !!k), name.kind);
  return { months, byType, byKind };
}

/** Rides led (the booking app's _ledN, 2026-11-06): the bike nights staff marked the rider as the ride's
 *  lead (led_at) and the rider was checked in, on the bike or done; a no-show, or a lead still waiting,
 *  never counts. One night counts once. */
export function ledRides(rows: TicketRow[], sessions: Map<string, RecordSession>): number {
  return new Set(rows.filter((r) => r.ledAt && (r.status === "done" || r.status === "active") && onBike(r.sessionId, sessions)).map((r) => r.sessionId)).size;
}

/** The account's rows as the record reads them (every status the ticket knows, plus no-shows,
 *  which break a Clean Sheet). `addons`: the booking carries an add-on the rider paid for (Fuel Stop,
 *  the booking app's 2026-10-07 rule): the booking paid, on a bike or done, a line sold above zero (a
 *  line without its price counts as charged, as the booking app counts one it cannot price), and not
 *  a booking on the house (marked paid at SAR 0 with no promo code, not an own bike). */
export function recordRows(rows: Record<string, unknown>[]): (TicketRow & { addons: boolean; donated: boolean })[] {
  return rows.map((r) => {
    const x = r.status === "noshow" ? ticketRow({ ...r, status: "waiting" }) : ticketRow(r);
    if (!x) return null;
    const house = (typeof r.price === "number" || (typeof r.price === "string" && r.price.trim() !== "")) && Number(r.price) === 0
      && !(typeof r.promo_code === "string" && r.promo_code.trim()) && x.type !== "Own";
    const addons = x.paid && (x.status === "active" || x.status === "done") && !house && x.addonLines.some((a) => a.p === null || a.p > 0);
    return { ...x, ...(r.status === "noshow" ? { status: "noshow" as unknown as TicketRow["status"] } : {}), addons, donated: !!r.donated_at };
  }).filter((r): r is TicketRow & { addons: boolean; donated: boolean } => !!r);
}

// ── Every badge, as the account page lists them (_mrBadges, _mrBadgeList) ─────────────────────

/** The account's profile fields Race Ready counts (_profPct). */
export type ProfileFields = Partial<Record<"name" | "email" | "phone" | "height" | "birth_date" | "country" | "city" | "photo" | "type_preference", unknown>>;
export const profilePct = (c: ProfileFields) => {
  const f = [c.name, c.email, c.phone, c.height, c.birth_date, c.country, c.city, c.photo, c.type_preference && c.type_preference !== "Any"];
  return Math.round((f.filter(Boolean).length / f.length) * 100);
};

/** One badge on the page: its slug, how it is drawn, whether it is earned, the progress the
 *  booking app prints ("4/5", "78%"), who gave it (a badge staff gave: their note and the day),
 *  a dated badge's window, whether only staff give it, and its catalogue row for the words of a
 *  badge the app does not know itself. A ladder is one item: the top level reached (else the first),
 *  with lv its levels, lowest first, lvN how many are reached, nx the next one, and p the next one's
 *  progress (null at the top); every other badge has lv null. */
export type BadgeItem = {
  slug: string; icon: string; color: string; on: boolean; p: string | null;
  given: { note: string | null; at: string | null } | null;
  season: { curTo: string | null; next: string | null } | null;
  manual: boolean; row: BadgeRow | null;
  lv: BadgeItem[] | null; lvN: number; nx: BadgeItem | null;
};

type RecordRow = TicketRow & { addons?: boolean; donated?: boolean };

/** The ride badges, earned or not, with the booking app's progress (_mrBadges). */
function rideBadges(all: RecordRow[], sessions: Map<string, RecordSession>, data: BadgeData, today: string, profile: ProfileFields | null) {
  const ses = (id: string) => sessions.get(id);
  // The ride badges count bike nights alone (onBike; the owner, 2026-10-18): First Lap, Regular, Podium,
  // Corniche 25, Front Row's ladder, Hot Streak, Safety Car, Endurance, Squad Captain, Fuel Stop, Triple Crown,
  // Clean Sheet, Back on Track and the dated ones. A session's own badge (Run for Her, Victory Lap, the DEFE
  // 5KM Run, National Day) and the Perfect Week, which counts every session the week held, read every row.
  const rows = all.filter((r) => onBike(r.sessionId, sessions));
  const done = (r: TicketRow) => rideCompleted(r, !!ses(r.sessionId)?.freeRide);
  // a ride that counts towards a badge (_bdgRode): done and paid, or free, or an own bike checked in;
  // the booking app counts every badge off these rows (_mrBadges(all, all.filter(_bdgRode)))
  const rode = (r: TicketRow) => done(r) || (r.type === "Own" && (r.status === "done" || r.status === "active"));
  // counted in nights, as the booking app's _mrBadges (bug hunt 2026-11-11) and Your rides: a party's rows are one night
  const completed = rows.filter(rode), rides = new Set(completed.map((r) => r.sessionId)).size;
  // Front Row's levels (2026-10-12): nights first in the queue and ridden ("make sure all badges go for
  // deserved holders"); a ride staff approve shows no number, so it never counts
  const p1 = new Set(rows.filter((r) => r.queueNum === 1 && rode(r) && !ses(r.sessionId)?.approval).map((r) => r.sessionId)).size;
  const carbon = rows.some((r) => r.type === "Road Carbon" && (r.status === "done" || r.status === "active") && (r.paid || !!ses(r.sessionId)?.freeRide));
  // Squad Captain (the booking app, 2026-10-07): three or more riders on one night, every one of them
  // checked in (on the bike or done) and paid (free ride, own bike): a party with a no-show, a rider
  // still waiting or one still owing earns nothing that night
  const per = new Map<string, { n: number; ok: boolean }>();
  for (const r of rows) {
    const p = per.get(r.sessionId) ?? { n: 0, ok: true };
    p.n++;
    if (!((r.status === "active" || r.status === "done") && (r.paid || !!ses(r.sessionId)?.freeRide || r.type === "Own"))) p.ok = false;
    per.set(r.sessionId, p);
  }
  const squad = [...per.values()].reduce((m, p) => (p.ok ? Math.max(m, p.n) : m), 0);
  const fuel = rows.some((r) => r.addons);
  const night = new Map<string, { d: string; done: boolean; noshow: boolean }>();
  for (const r of rows) {
    const n = night.get(r.sessionId) ?? { d: r.date, done: false, noshow: false };
    if (rode(r)) n.done = true; else if (String(r.status) === "noshow") n.noshow = true;
    night.set(r.sessionId, n);
  }
  const nights = [...night.entries()].sort((a, b) => a[1].d.localeCompare(b[1].d)), doneN = nights.filter(([, n]) => n.done);
  const dates = doneN.map(([, n]) => n.d), kinds = new Set<string>();
  let comm = 0, corp = 0, gap = false, clean = 0, cleanBest = 0;
  // the Saturday ladder (Slipstream, Paceline, Peloton) counts Saturday rides alone: a run (kind
  // 'runher') or any other community event is a kind of its own, never a Saturday ride
  for (const [id] of doneN) { const x = ses(id); if (!x) continue; kinds.add(x.kind); if (x.kind === "saturday") comm++; if (x.kind === "petromin") corp++; }
  // the Friday Ride ladder (the booking app, 2026-12-30): Friday Rides ridden, each day once; one whose session did not load
  // counts by its id's -fr once done, as the ride is free and only the session says so
  const fri = new Set(rows.filter((r) => { const x = ses(r.sessionId); return x ? x.kind === "fri" && rode(r) : r.status === "done" && FRI_ID.test(r.sessionId); }).map((r) => r.sessionId)).size;
  for (let i = 1; i < dates.length; i++) if (Date.parse(dates[i]) - Date.parse(dates[i - 1]) >= 60 * 864e5) gap = true;
  // the distance ladder (the booking app, 2026-10-16: "a badge for the distance in one ride not the total of kilometers"):
  // the longest single bike ride ridden, any ride any day (the booking app's _rideKm, the owner 2026-10-17: "open for
  // all sessions or anytime"). A Saturday ride is its group's distance, the ride's own, else 20 km Beginners, 40 km
  // Intermediates (no group: the Beginners'); any other bike ride the one distance staff gave it, none if none was
  // given. Runs, swims and other sessions without a bike never count.
  const kmN = new Map<string, number>();
  for (const r of completed) {
    const x = ses(r.sessionId); if (!x || !BIKE_KINDS.has(x.kind)) continue;
    const g = x.groupKm ?? { beg: 20, int: 40 };
    // a Friday Ride is its option's distance (2026-12-20: 60 km or 80 km, the ride's own), one booked before the options
    // the one distance staff gave it, else the first option's as the booking app counts it (_rideKm: a booking with no
    // option on a date that has them); a one-ride date (2026-12-21) its one distance alone
    const f = x.friGroupKm ?? FRI_GROUP_KM;
    const v = x.kind === "saturday" ? (r.rideGroup === "int" ? g.int : g.beg)
      : x.kind === "fri" && !x.one ? (r.rideGroup === "f60" || r.rideGroup === "f80" ? f[r.rideGroup] : x.km && x.km > 0 ? x.km : f.f60) : (x.km ?? 0);
    if (v > 0) kmN.set(r.sessionId, Math.max(kmN.get(r.sessionId) ?? 0, v));
  }
  const km = Math.max(0, ...kmN.values());
  for (const [, n] of nights) { if (n.done) cleanBest = Math.max(cleanBest, ++clean); else if (n.noshow) clean = 0; }
  const R = weekRuns(dates, today), streak = weekStreak(completed.map((r) => r.date), today);
  const PW = perfectWeeks(data.weeks, new Set(all.filter(rode).map((r) => r.sessionId)), today);
  const nd96 = rows.some((r) => (r.status === "done" || r.status === "active") && ses(r.sessionId)?.kind === "snd96");
  // Run for Her: finished, i.e. marked done at the end of the run (the owner, 2026-10-05: "who completes this event")
  const rfh = all.some((r) => r.status === "done" && ses(r.sessionId)?.kind === "runher");
  // Victory Lap: checked out, or the session closed out - both leave the booking done (the owner, 2026-10-17)
  // each edition has a badge of its own (the booking app, 2026-12-27): the first's for a date that is not the 2nd edition's
  const vlp = all.some((r) => r.status === "done" && vlEdition(r.sessionId, sessions) === 1);
  const vl2 = all.some((r) => r.status === "done" && vlEdition(r.sessionId, sessions) === 2);
  // the DEFE 5KM Run: finished, i.e. a done row on a Defe run (the booking app, 2026-10-18), as Run for Her
  const dfe = all.some((r) => r.status === "done" && ses(r.sessionId)?.kind === "defe5k");
  // the Riyadh Marathon Build Up Race (the booking app's fBu, 2026-12-24): finished, as the runs before it; the session's
  // kind, else its id's -rm
  const rmb = all.some((r) => r.status === "done" && (ses(r.sessionId)?.kind === "rm10k" || RM_ID.test(r.sessionId)));
  // Rode with Defe: checked in (on the bike or done) on the Saturday ride with Defe, members and Defe's riders alike
  const dfr = rows.some((r) => (r.status === "done" || r.status === "active") && DEFE_RIDE_IDS.includes(r.sessionId));
  // Blood Donor: staff's Donated mark (the booking app, 2026-11-05), so taking the mark back takes the badge back with it
  const bld = all.some((r) => r.donated);
  // Blood Donation Visitor (the booking app, 2026-11-06): everyone who came, donors and visitors alike: a booking on a Blood
  // Donation session that staff checked out (done), or one marked Donated. Blood Donor stays with those who donated.
  const bvs = bld || all.some((r) => r.status === "done" && ses(r.sessionId)?.kind === "blood");
  // Farmhouse Night (the booking app, 2026-11-14): checked in (at the farm or checked out) on a Farm House Night, read from every
  // row, as the night has no bike; a session that did not load counts by its id's -fh
  const farmNight = (id: string) => { const x = ses(id); return x ? x.kind === "farm" : FARM_ID.test(id); };
  const fhn = all.some((r) => (r.status === "done" || r.status === "active") && farmNight(r.sessionId));
  // Tee Painting Workshop (2026-11-24): checked in or checked out on a Tee Painting Workshop, read from every row (no bike); a
  // session that did not load counts by its id's -tp
  const paintDay = (id: string) => { const x = ses(id); return x ? x.kind === "paint" : PAINT_ID.test(id); };
  const tpw = all.some((r) => (r.status === "done" || r.status === "active") && paintDay(r.sessionId));
  // AlUla Trail Race Trip (the booking app's fAl, 2026-12-28): a place checked in or finished on the trip, read from every
  // row (no bike); the session's kind, else its id's -al
  const alTrip = all.some((r) => (r.status === "done" || r.status === "active") && (ses(r.sessionId)?.kind === "alula" || AL_ID.test(r.sessionId)));
  // KAUST Triathlon Visitor (the user, 2026-12-01; the booking app's _mrBadges fKv): a visitor's place (tri_race 'visitor')
  // checked in or checked out on a KAUST Triathlon, read from every row (no bike); a session that did not load counts by its
  // id's -kt. Staff's own gift stays among the given ones (gv).
  const ktDay = (id: string) => { const x = ses(id); return x ? x.kind === "ktri" : KTRI_ID.test(id); };
  const ktv = all.some((r) => (r.status === "done" || r.status === "active") && !!r.triVisitor && ktDay(r.sessionId));
  // the Marshal ladder is earned by leading rides too (the booking app, 2026-11-06); staff still give it by hand
  const led = ledRides(all, sessions);
  const P = (n: number, of: number) => `${Math.min(n, of)}/${of}`, pct = profile ? profilePct(profile) : 0;
  type B = { s: string; on: boolean; p?: string | null; hide?: boolean; /** a dated badge out of its season */ off?: boolean; row?: BadgeRow; season?: BadgeItem["season"]; gv?: boolean };
  const list: B[] = [
    ...(profile ? [{ s: "complete_profile", on: pct >= 100, p: `${pct}%` }] : []),
    { s: "national_day_96", on: nd96, hide: true },
    { s: "run_for_her", on: rfh, hide: true }, // the pink ribbon: shown to those who finished it
    { s: "defe_5k", on: dfe, hide: true }, // Defe's ribbon medal: shown to those who finished the Defe run
    { s: "rm_buildup", on: rmb, hide: true }, // the 10K medal: shown to those who finished the Riyadh Marathon Build Up Race
    { s: "victory_lap", on: vlp, hide: true }, // the lap ring: shown to those who finished it
    { s: "victory_lap_2", on: vl2, hide: true }, // the lap ring with a 2: shown to those who finished the 2nd edition
    { s: "defe_ride", on: dfr, hide: true }, // the ribbon wheel: shown to those who rode it
    { s: "blood_donor", on: bld, hide: true }, // the drop: shown to those who gave blood
    { s: "blood_visitor", on: bvs, hide: true }, // the drop's outline: shown to everyone who came, donors and visitors
    { s: "farmhouse_night", on: fhn, hide: true }, // the barn under the moon: shown to those who came to a farm night
    { s: "tee_painting", on: tpw, hide: true }, // the painted T-shirt: shown to those who came to a Tee Painting Workshop
    { s: "alula_trip", on: alTrip, hide: true }, // Elephant Rock under the sun: shown to those who went on the AlUla Trail Race Trip
    { s: "kaust_triathlon_visitor", on: ktv, hide: true, gv: true }, // the teal KAUST medal: a visitor checked in, or staff's gift
    { s: "first_lap", on: rides >= 1, p: `${rides}/1` }, { s: "regular", on: rides >= 5, p: P(rides, 5) }, { s: "podium", on: rides >= 10, p: P(rides, 10) },
    { s: "front_row", on: p1 >= 1, p: P(p1, 1) }, { s: "pole_position", on: p1 >= 5, p: P(p1, 5) }, { s: "pole_master", on: p1 >= 10, p: P(p1, 10) },
    { s: "grid_leader", on: p1 >= 25, p: P(p1, 25) }, { s: "pole_legend", on: p1 >= 50, p: P(p1, 50) },
    { s: "carbon", on: carbon }, { s: "streak", on: streak >= 3 || R.best >= 3, p: P(streak, 3) },
    { s: "squad", on: squad >= 3 }, { s: "fuel", on: fuel }, { s: "corniche25", on: rides >= 25, p: P(rides, 25) },
    { s: "safety_car", on: R.bestS >= 6, p: P(R.curS, 6) }, { s: "endurance", on: R.bestS >= 12, p: P(R.curS, 12) },
    { s: "triple_crown", on: kinds.size >= 3, p: P(kinds.size, 3) }, { s: "clean_sheet", on: cleanBest >= 10, p: P(clean, 10) },
    // the Saturday social ride ladder (the booking app, 2026-10-03; 2 and 3 added 2026-11-13): 1, 2, 3, 5, 10, 25, 50, 100 ride days
    { s: "rolling_start", on: comm >= 1, p: P(comm, 1) },
    { s: "tailwind", on: comm >= 2, p: P(comm, 2) }, { s: "momentum", on: comm >= 3, p: P(comm, 3) }, // the 2nd and 3rd Saturday rides (new features build F1)
    { s: "slipstream", on: comm >= 5, p: P(comm, 5) }, { s: "paceline", on: comm >= 10, p: P(comm, 10) },
    { s: "peloton", on: comm >= 25, p: P(comm, 25) }, { s: "grand_tour", on: comm >= 50, p: P(comm, 50) }, { s: "hall_of_fame", on: comm >= 100, p: P(comm, 100) },
    // the Friday Ride ladder (2026-12-30), the Saturday ladder's steps
    ...([["first_light", 1], ["second_wind", 2], ["breakaway", 3], ["tempo", 5], ["echelon", 10], ["road_captain", 25], ["queen_stage", 50], ["monument", 100]] as const).map(([s, n]) => ({ s, on: fri >= n, p: P(fri, n) })),
    // the longest Saturday social ride ridden: 20 / 40 / 70 / 100 km (2026-10-16)
    ...[20, 40, 70, 100].map((n) => ({ s: `km${n}`, on: km >= n, p: P(Math.floor(km), n) })),
    { s: "works_team", on: corp >= 3, p: P(corp, 3) },
    // gv: a level staff gave stays among the given ones
    ...([["marshal", 1], ["senior_marshal", 10], ["chief_marshal", 25], ["clerk_of_course", 50], ["race_director", 100]] as const)
      .map(([s, n]) => ({ s, on: led >= n, p: P(led, n), gv: true })),
    { s: "perfect_week", on: PW.any, p: PW.cur ? P(PW.cur.n, PW.cur.of) : null },
    { s: "perfect_month", on: PW.best >= 4, p: PW.known ? P(PW.run, 4) : null },
    { s: "back_on_track", on: gap, hide: true },
    // Recruiter (the booking app's _mrBadges, 2026-11-08): only while the page knows the friends who rode
    ...(data.referralRode == null ? [] : ([[1, "recruiter"], [3, "recruiter_3"], [5, "recruiter_5"], [10, "recruiter_10"]] as const)
      .map(([k, s]) => ({ s, on: (data.referralRode as number) >= k, p: P(data.referralRode as number, k) }))),
    ...data.seasons.filter((b) => b && b.slug && b.rule).map((b) => {
      const r = seasonProgress(b.rule, dates, today);
      return { s: b.slug, on: r.on, p: P(r.cur ?? 0, r.rides), row: b, off: !r.near, season: { curTo: r.cur != null ? r.curTo : null, next: r.next } };
    }),
  ];
  return list;
}

/** Every badge on the page, sorted as the booking app sorts them: earned first, then those a ride
 *  earns, the dated ones and the ones staff give, each group in its own order. National Day 96,
 *  Run for Her and Back on Track stay out until earned; a badge the catalogue no longer lists shows
 *  only to a rider who holds it. */
export function badgeList(rows: RecordRow[], sessions: Map<string, RecordSession>, data: BadgeData, today: string, profile: ProfileFields | null): BadgeItem[] {
  const given = new Map(data.mine.map((g) => [g.slug, g]));
  const cat = data.catalog.length ? new Map(data.catalog.map((b) => [b.slug, b])) : null;
  const draw = (slug: string, row: BadgeRow | null): [string, string] => {
    const sys = BADGE_SYS[slug];
    return sys && (!row || row.system !== false) ? sys : [row?.icon || "medal", row?.color || "green"];
  };
  const item = (slug: string, on: boolean, o: Partial<BadgeItem> = {}): BadgeItem => {
    const row = o.row ?? cat?.get(slug) ?? null, [icon, color] = draw(slug, row);
    return { slug, icon, color, on, p: null, given: null, season: null, manual: false, lv: null, lvN: 0, nx: null, ...o, row };
  };
  const ride = rideBadges(rows, sessions, data, today, profile).map((r) => {
    const g = given.get(r.s);
    if (!(r.gv && g)) given.delete(r.s); // a Marshal level staff gave stays among the given ones, sorted first
    return { x: item(r.s, r.on || !!g, { p: r.p ?? null, given: g ? { note: g.note ?? null, at: g.at ?? null } : null, season: r.season ?? null, row: g ?? r.row ?? null }), hide: (heldOnly(cat?.get(r.s), !!r.hide || HELD_ONLY.has(r.s)) || !!r.off) && !r.on && !g };
  });
  const manual = (cat ? [...cat.values()].filter((b) => !b.auto && !heldOnly(b, HELD_ONLY.has(b.slug))).map((b) => b.slug) : GIVEN_SYS).map((s) => ({ x: item(s, false, { manual: true }), hide: false }));
  const staffGiven = [...given.values()].map((g) => ({ x: item(g.slug, true, { given: { note: g.note ?? null, at: g.at ?? null }, row: g }), hide: false }));
  const seen = new Set<string>(), out: BadgeItem[] = [];
  for (const { x, hide } of [...staffGiven, ...ride, ...manual]) {
    if (!x.slug || seen.has(x.slug) || hide || (!x.on && cat && !cat.has(x.slug))) continue;
    seen.add(x.slug);
    out.push(x);
  }
  const rank = (x: BadgeItem) => (x.on ? 0 : x.manual ? 3 : x.season ? 2 : 1);
  return foldLadders(out).map((x, i) => [x, i] as const).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((a) => a[0]);
}

/** The badge list with each ladder folded into one item, where its first level stood (_bdgFold):
 *  the top level reached (else the first), lv its levels, lvN how many are reached, nx the next
 *  one, p the next one's progress. Every level under the top one is reached too. A level the list
 *  leaves out (one the catalogue no longer has) is left out of its ladder. */
export function foldLadders(list: BadgeItem[]): BadgeItem[] {
  const by = new Map(list.map((x) => [x.slug, x])), done = new Set<string[]>(), out: BadgeItem[] = [];
  for (const x of list) {
    const l = LADDER_OF.get(x.slug);
    if (!l) { out.push(x); continue; }
    if (done.has(l[0])) continue;
    done.add(l[0]);
    const found = l[0].map((s) => by.get(s)).filter((y): y is BadgeItem => !!y);
    const top = found.reduce((t, y, i) => (y.on ? i : t), -1);
    const lv = found.map((y, i) => (i < top && !y.on ? { ...y, on: true } : y));
    const nx = lv[top + 1] ?? null;
    out.push({ ...lv[Math.max(top, 0)], lv, lvN: top + 1, nx, p: nx ? nx.p : null });
  }
  return out;
}
