import { fill } from "@/i18n/tx";
import { ENTRY_ID } from "./rating";

// The KAUST Triathlon (the user, 2026-11-22: "create a new featured session that shows for everyone but non community
// members gets sent to the registration link directly and for our members put the registration link as the last step
// needed to complete booking the same way we did before"; rentals migration 20261122150000): ride_kind 'ktri', event_kind
// 'community', session id '<date>-kt'. The first is on Friday 4 December 2026 at KAUST Urban Beach (report 6 AM; Olympic
// 6:30, Sprint 7:30, Future Champs 9:00). The race itself is Coastline Recreation's, entered and paid on its own
// registration website (KTRI_REG_URL). A date inside MicroMobility Experiences (the community card), never a card of its
// own, featured as made and shown to every visitor: a community member books a free place in the MicroMobility group in
// the booking app (which asks which race, queue_entries.tri_race), anyone else, signed in or not, is sent to the race's
// registration website instead of the members' note. No bike anywhere, so session and participant words; the activity
// waiver; one place per account. After booking, and on every visit until Yes, the DEFE run's pop-up asks "Have you
// registered through the KAUST Triathlon registration website?" (queue_entries.race_reg; lib/race-reg.ts).
// Its look is the booking app's "Red Sea Dawn", from the race's poster: a sky going pale to white, two sea swells along
// the foot, the sun rising over the water (public/site/ktri-mark.svg, the booking app's assets/ktri-mark.svg), KAUST in
// a heavy blue (Rubik 900) and Triathlon in navy, "SWIM · BIKE · RUN" between two thin blue rules. Plain logic, so it can
// be tested (the booking app's _isKtri, KTRI_RACES, _ktRace, _ktRaceDist, _ktTitleHtml).

/** Where the race itself is entered and paid (the booking app's KTRI_REG_URL, word for word). */
export const KTRI_REG_URL = "https://rec.coastline-fm.com/events/kaust-triathlon-2026/register";
/** The mark: the sun rising over two sea swells (64 by 40). */
export const KTRI_MARK = "/site/ktri-mark.svg";
export const KTRI_MARK_SIZE = { width: 64, height: 40 } as const;
/** When everyone reports at the beach (the booking app's KTRI_REPORT). */
export const KTRI_REPORT = "06:00";
/** Where it is when staff named no place (the booking app's _sessLoc). */
export const KTRI_VENUE = "KAUST Urban Beach";

/** A KAUST Triathlon date, by the session's kind. */
export const isKtri = (s: { kind?: string | null } | null | undefined): boolean => s?.kind === "ktri";

/** The races a member picks from (the booking app's KTRI_RACES, the organiser's own figures): its key, when it starts, its
 *  entry fee in SAR on the organiser's site, and whom that fee is for (one athlete, a relay team, a child). */
export type TriRace = "oly" | "spr" | "oly_team" | "spr_team" | "champs";
export type TriFee = "ind" | "team" | "kid";
export const KTRI_RACES: readonly { key: TriRace; start: string; fee: number; per: TriFee }[] = [
  { key: "oly", start: "06:30", fee: 250, per: "ind" },
  { key: "spr", start: "07:30", fee: 250, per: "ind" },
  { key: "oly_team", start: "06:30", fee: 600, per: "team" },
  { key: "spr_team", start: "07:30", fee: 600, per: "team" },
  { key: "champs", start: "09:00", fee: 30, per: "kid" },
];
export const TRI_RACES: readonly TriRace[] = KTRI_RACES.map((r) => r.key);

/** A race as stored (queue_entries.tri_race), read safely: one of the five, else null. */
export const triRaceOf = (v: unknown): TriRace | null => (typeof v === "string" && (TRI_RACES as readonly string[]).includes(v) ? (v as TriRace) : null);
/** A race's own row, or null. */
export const triRace = (k: unknown) => KTRI_RACES.find((r) => r.key === k) ?? null;

/** Which distances a race says (the booking app's _ktRaceDist): a relay team swims, rides and runs its race's. */
export function triDistKey(k: TriRace): "oly" | "spr" | "champs" {
  return k === "oly" || k === "oly_team" ? "oly" : k === "spr" || k === "spr_team" ? "spr" : "champs";
}

/** The races' words in the page's language (the booking app's ktOly, ktSpr, ktOlyTeam, ktSprTeam, ktChamps, ktOlyD, ktSprD,
 *  ktChampsD, ktStarts, ktFeeInd, ktFeeTeam, ktFeeKid). */
export type KtriRaceWords = {
  ktOly: string; ktSpr: string; ktOlyTeam: string; ktSprTeam: string; ktChamps: string;
  ktOlyD: string; ktSprD: string; ktChampsD: string; ktStarts: string; ktFeeInd: string; ktFeeTeam: string; ktFeeKid: string;
};
/** One race as a page offers it: its name, distances, "Starts 6:30 AM" and "Race entry SAR 250 per team". */
export type KtriRaceOpt = { key: TriRace; name: string; dist: string; start: string; fee: string };
/** The five races in the page's words (the booking app's _ktRaceOptsHtml), `clock` writing a time and `money` an amount. */
export function ktriRaceOpts(w: KtriRaceWords, clock: (hhmm: string) => string, money: (n: number) => string): KtriRaceOpt[] {
  const name: Record<TriRace, string> = { oly: w.ktOly, spr: w.ktSpr, oly_team: w.ktOlyTeam, spr_team: w.ktSprTeam, champs: w.ktChamps };
  const dist = { oly: w.ktOlyD, spr: w.ktSprD, champs: w.ktChampsD };
  const fee: Record<TriFee, string> = { ind: w.ktFeeInd, team: w.ktFeeTeam, kid: w.ktFeeKid };
  return KTRI_RACES.map((r) => ({ key: r.key, name: name[r.key], dist: dist[triDistKey(r.key)], start: fill(w.ktStarts, clock(r.start)), fee: fill(fee[r.per], money(r.fee)) }));
}

/** The race a ticket posts, read safely: {entryId, race} with a booking id and one of the five, else null. */
export function triRaceBody(body: unknown): { entryId: string; race: TriRace } | null {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (!b || typeof b.entryId !== "string" || !ENTRY_ID.test(b.entryId)) return null;
  const race = triRaceOf(b.race);
  return race ? { entryId: b.entryId, race } : null;
}

/** The name as the poster sets it (the booking app's _ktTitleHtml): "KAUST" heavy and blue, the rest after it; a title
 *  staff changed so that it no longer starts with KAUST is said as written (`k` null). */
export function ktriTitle(name: string): { k: string | null; rest: string } {
  const m = /^KAUST\s+(.+)$/.exec(name.trim());
  return m ? { k: "KAUST", rest: m[1] } : { k: null, rest: name };
}

/** The bike a KAUST Triathlon member races on (the booking app's _ktRent, _ktBikeTxt; the user, 2026-11-22): the booking
 *  app asks every member but Future Champs to rent a MicroMobility bike (its type on the row's type_preference, paid at
 *  the Sharafeyah branch at the type's usual price) or bring their own ('Own'); 'None' (Future Champs) or nothing: no bike. */
export const ktriBike = (type: string | null | undefined): "rent" | "own" | null =>
  !type || type === "None" || type === "Any" ? null : type === "Own" ? "own" : "rent";
/** "Your bike" on the ticket: a rental's type, its size, and its price paid at the Sharafeyah branch (`pay`, "{0}, paid at
 *  the Sharafeyah branch", with the type's fare when the site has one, else the type and size alone); "Own bike"; else "". */
export function ktriBikeText(type: string | null | undefined, size: string | null | undefined, w: { typeName: (t: string) => string; pay: string; own: string; price: string | null }): string {
  const b = ktriBike(type);
  if (b === "own") return w.own;
  if (b !== "rent") return "";
  const head = `${w.typeName(type as string)}${size ? ` · ${size}` : ""}`;
  return w.price ? `${head} · ${fill(w.pay, w.price)}` : head;
}

/** The day the bikes are collected at the Sharafeyah branch, which the Events list says as "Thursday 3 Dec" (the user,
 *  2026-11-22): the eve of the 2026 race. */
export const KTRI_BIKES_DAY = "2026-12-03";
/** Whether a KAUST Triathlon date's line on Events may still say that collection day: only the race it belongs to (a date
 *  within the week after it) and only until the day has passed (`today`, Riyadh's). A later date of the kind says none,
 *  never a day gone by. */
export const ktriBikesSaid = (date: string, today: string): boolean =>
  today <= KTRI_BIKES_DAY && date >= KTRI_BIKES_DAY && date <= "2026-12-10";

/** Whether a visitor is sent to the race's registration website in place of booking (the booking app's _ktGate): on a
 *  session for members alone (`members`: not open_to_all), anyone who is not a signed-in community member. A session open to
 *  everyone (the user, 2026-11-22: "allow everyone to be able to book it not only community"; open_to_all) sends nobody
 *  there: everyone books a place in the group, a visitor who is not signed in signing in in the booking app. */
export const ktriOut = (s: { members: boolean }, member: boolean): boolean => s.members && !member;

// ── Visitors and relay teams (the user, 2026-12-01: "add an option for people to book as visitors, add staff a way to join
// relay team members and let anyone participating in a relay join his team members"; rentals migration 20261201170000; the
// booking app's KT_LEGS, _ktVis, _ktLegsOf, _ktLegsToggle, _ktTeamTkHtml, _ktTeamCall, _ktTeamsLoad). A visitor is a community
// member coming to watch and cheer (queue_entries.tri_race 'visitor'): free, no bike, no race, never asked whether the race
// was entered. A relay racer (oly_team, spr_team) starts a team, whose code (KT-XXXX) teammates join with, as Victory Lap's
// doubles; each teammate does one or two of swim, bike and run, each leg once in the team (tri_team, tri_legs). Teammates
// see each other's first name and legs, nothing more (customer_tri_teams; the one exception to members seeing nobody).

/** The three legs, in the race's order (the booking app's KT_LEGS). */
export type TriLeg = "swim" | "bike" | "run";
export const KT_LEGS: readonly TriLeg[] = ["swim", "bike", "run"];

/** Whether a stored race is a visitor's place (the booking app's _ktVis). */
export const isTriVisitor = (v: unknown): boolean => v === "visitor";
/** Whether a race is a relay team's (the booking app's _ktIsTeam). */
export const isTriRelay = (k: unknown): boolean => k === "oly_team" || k === "spr_team";

/** Legs as stored ('bike,run') or as a list, read safely: the known ones, once each, in the race's order (_ktLegsOf). */
export function triLegsOf(v: unknown): TriLeg[] {
  const a = (Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : []).map((x) => (typeof x === "string" ? x.trim().toLowerCase() : ""));
  return KT_LEGS.filter((l) => a.includes(l));
}

/** A team's code as the database keeps it (KT-XXXX), else null. */
export const triTeamOf = (v: unknown): string | null => (typeof v === "string" && /^KT-[A-Z0-9]{2,12}$/.test(v) ? v : null);

/** A leg ticked or unticked (_ktLegsToggle): two at most, so a third tick is refused (null), never swapped silently. */
export function triLegsToggle(cur: readonly TriLeg[], l: TriLeg): TriLeg[] | null {
  const a = triLegsOf(cur);
  if (a.includes(l)) return a.filter((x) => x !== l);
  return a.length >= 2 ? null : triLegsOf([...a, l]);
}

/** The legs nobody in the team does yet ("Still needed: …"); none left: "Every leg is covered." */
export function triNeeded(mine: unknown, mates: readonly { legs?: unknown }[]): TriLeg[] {
  const all = [mine, ...mates.map((m) => m?.legs)].flatMap((v) => triLegsOf(v));
  return KT_LEGS.filter((l) => !all.includes(l));
}

/** A teammate as the rider sees them: their first name (null when the booking has none) and their legs. */
export type TriMate = { first: string | null; legs: TriLeg[] };
export type TriTeam = { team: string; legs: TriLeg[]; mates: TriMate[] };

/** The teammates read from customer_tri_teams, read safely: each mate's first name (one word, at most 40 letters) and legs. */
export function triMatesOf(v: unknown): TriMate[] {
  return (Array.isArray(v) ? v : []).filter((m): m is Record<string, unknown> => !!m && typeof m === "object").slice(0, 3).map((m) => {
    const f = typeof m.first === "string" ? m.first.trim().split(/\s+/)[0].slice(0, 40) : "";
    return { first: f || null, legs: triLegsOf(m.legs) };
  });
}

/** customer_tri_teams' rows, by booking: the team's code, the rider's legs and the teammates. */
export function triTeamsOf(rows: unknown): Map<string, TriTeam> {
  const out = new Map<string, TriTeam>();
  for (const x of Array.isArray(rows) ? rows : []) {
    if (!x || typeof x !== "object") continue;
    const r = x as Record<string, unknown>, team = triTeamOf(r.team);
    if (typeof r.entry_id !== "string" || !ENTRY_ID.test(r.entry_id) || !team) continue;
    out.set(r.entry_id, { team, legs: triLegsOf(r.legs), mates: triMatesOf(r.mates) });
  }
  return out;
}

export type TriTeamOp = "new" | "join" | "legs" | "leave";
/** What a ticket's team box posts, read safely (the booking app's _ktTkSave checks): the op; a join's code, as a teammate
 *  types it ("kt-7qx4", "7QX4"), in capitals; one or two legs for every op but leave. Else null. */
export function triTeamBody(body: unknown): { entryId: string; op: TriTeamOp; code: string | null; legs: TriLeg[] } | null {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (!b || typeof b.entryId !== "string" || !ENTRY_ID.test(b.entryId)) return null;
  const op = b.op === "new" || b.op === "join" || b.op === "legs" || b.op === "leave" ? b.op : null;
  if (!op) return null;
  if (op === "leave") return { entryId: b.entryId, op, code: null, legs: [] };
  const raw = Array.isArray(b.legs) ? b.legs : typeof b.legs === "string" ? b.legs.split(",") : [];
  if (raw.length > 2 || raw.some((x) => typeof x !== "string" || !(KT_LEGS as readonly string[]).includes(x.trim().toLowerCase()))) return null;
  const legs = triLegsOf(raw);
  if (!legs.length || legs.length !== raw.length) return null;
  let code: string | null = null;
  if (op === "join") {
    code = typeof b.code === "string" ? b.code.trim().toUpperCase() : "";
    if (!/^(KT-?)?[A-Z0-9]{2,12}$/.test(code)) return null;
  }
  return { entryId: b.entryId, op, code, legs };
}

/** A team call's refusal, by the database's word (the booking app's _ktTeamErrKey). */
export type TriTeamErr = "noTeam" | "full" | "legTaken" | "notRelay" | "busy" | "signin" | "gone" | "generic";
export function triTeamErr(message: string): TriTeamErr {
  return /NO_TEAM/.test(message) ? "noTeam" : /TEAM_FULL/.test(message) ? "full" : /LEG_TAKEN/.test(message) ? "legTaken"
    : /NOT_RELAY/.test(message) ? "notRelay" : /THROTTLED|RATE_LIMITED/.test(message) ? "busy" : /STALE_SESSION/.test(message) ? "signin"
    : /NOT_FOUND/.test(message) ? "gone" : "generic";
}
