import { stayWords } from "@/content/alula-words";
import { cache } from "react";
import { cookies } from "next/headers";
import { BLOOD_NAME, bloodName } from "@/content/blood-words";
import { FARM_NAME, farmName } from "@/content/farm-words";
import { FRI_NAME, friName } from "@/content/fri-words";
import { T100_NAME, t100Name } from "@/content/t100-words";
import { TYOUTH_NAME, tyouthName } from "@/content/tyouth-words";
import { experiencesSchema } from "@/content/pages/experiences";
import { siteSchema } from "@/content/pages/site";
import { communityApplied, communityMember, readBookings, rpcServer } from "@/lib/account";
import { ACCOUNT_COOKIE, decodeSession, type BookingRow } from "@/lib/account-core";
import { siteBookingWindow } from "@/lib/booking-window";
import { asLocale, resolvePage, type Locale } from "@/lib/content";
import { heldRows } from "@/lib/held";
import { pageState } from "@/lib/page-state";
import { kindNames, loadPastRides, loadRides, type RideKind } from "@/lib/rides";
import { ridesForViewer } from "@/lib/rides-viewer";
import type { Season } from "@/lib/season";
import { viewerSeason } from "@/lib/season-server";
import type { SiteContent } from "@/lib/site";
import { riyadhClock } from "@/lib/workshop-days";
import { serverL } from "@/i18n/dicts";
import { xpFacts, type XpFacts } from "./facts";
import { buildXpSessions, xpCalledOff, xpKindShown, xpOffListed, type XpBuildInput, type XpSession, type XpViewer } from "./session";
import { xpKindOf } from "./kinds";
import { xpOwnNext, type XpOwn } from "./home";
import { xpWeekly, type XpWeekly } from "./weekly";
import { xpOn } from "./switch-server";

// Everything a page of the rebuilt Experiences starts from, read once for the request: the switch, the staff content,
// who is looking, what staff say of each kind, and the session records the visitor is listed (lib/xp/session.ts). Every
// read is one the old page already makes, through the same readers: the sessions and prices (loadRides, kept a minute
// for everyone), the staff content (pageState), and for a signed-in visitor alone their membership, their tags and
// their bookings, and the tag-gated dates their token is given (lib/rides-viewer.ts: the Triathlon Youth Session's, to its holders).

export type XpPage = {
  locale: Locale;
  content: SiteContent | null;
  /** The site's own content (the header, the footer, the circuit's map link), for PageShell. */
  site: ReturnType<typeof resolvePage<typeof siteSchema>>;
  /** As lib/page-state.ts gives them: the page closed to visitors, a staff member previewing it, the pages left out of
   *  the menus. */
  closed: boolean;
  previewing: boolean;
  hidden: string[];
  /** The moment the page is drawn: Riyadh's "YYYY-MM-DDTHH:MM", its day, and epoch ms. */
  now: string;
  today: string;
  nowMs: number;
  viewer: XpViewer & { signedIn: boolean };
  facts: XpFacts;
  /** Each kind's name in the page's language. A page says one only for a kind this visitor is shown
   *  (lib/xp/session.ts xpKindShown): the Farm House Night's and the Blood Donation event's are in here too. */
  names: Record<RideKind, string>;
  /** The sessions this visitor is listed, soonest first. */
  sessions: XpSession[];
  /** The public dates ahead staff called off, for their own addresses' Event data alone (lib/xp/session.ts xpCalledOff). */
  calledOff?: XpSession[];
  /** The dates called off that this visitor would be listed, in their place until they were to start (xpOffListed). */
  off?: XpSession[];
  /** The account's bookings as read, or null when nobody is signed in or they could not be read. */
  mine: BookingRow[] | null;
  /** The rider's next booking, whatever its day (lib/xp/home.ts), or null. */
  own: XpOwn | null;
  /** The weekly rides with no date now (lib/xp/weekly.ts). */
  weekly: XpWeekly[];
  /** This year's Ramadan, told to a signed-in rider, and to everyone once staff make it public (lib/season-server.ts), or null. */
  season: Season | null;
};

// The visitor's tags and bookings, each the booking app's own answer for the account's cookie (as the old page asks
// them, app/[locale]/experiences/page.tsx): any failure, or a database without the function, reads as no.
async function flag(fn: "petromin_member" | "vlap_member"): Promise<boolean> {
  const s = decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value);
  if (!s) return false;
  return (await rpcServer<boolean>(fn, { p_id: s.id, p_token: s.token })).data === true;
}
async function ownRows(): Promise<BookingRow[] | null> {
  const s = decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value);
  return s ? readBookings(s) : null;
}

/** `anyone`: as a visitor who is not signed in is given them, whoever is asking: no account's membership, tags, bookings,
 *  season nor the weeks behind (loadXpAnyone). */
async function read(locale: string, anyone = false): Promise<XpPage | null> {
  const state = await pageState("experiences");
  if (!(await xpOn(state.content))) return null;
  const L = asLocale(locale);
  const tx = serverL(locale);
  const [rides, member, petromin, mine, past, season] = await Promise.all(anyone ? [loadRides(), false, false, null, [], null]
    : [ridesForViewer(), communityMember(), flag("petromin_member"), ownRows(), loadPastRides(), viewerSeason()]);
  const held = heldRows(mine);
  const all = rides?.sessions ?? [];
  // asked only while such a date is on the books, as the old page does, and for a Saturday ride staff called off: while the
  // rides are taken by code it was open to everyone, so it is told as cancelled (lib/xp/session.ts xpCalledOff)
  const sat = all.some((s) => s.kind === "saturday") || rides?.others?.some((o) => o.off && o.kind === "saturday");
  const signedIn = !anyone && !!decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value);
  const [vlap, satLink, applied] = await Promise.all([
    !anyone && all.some((s) => s.kind === "vlap") ? flag("vlap_member") : false,
    sat ? rpcServer<boolean>("saturday_link_only", {}).then((r) => r.data === true) : false,
    signedIn && !member && all.some((s) => s.members) ? communityApplied() : null, // asked only where Join the Community could show
  ]);
  const { content } = state;
  const site = resolvePage(siteSchema, content, L);
  const drawn = new Date();
  const now = riyadhClock(drawn);
  // the kinds listed to this visitor are known once the records are made; what ran weekly until lately, from every date read
  const ran = xpWeekly(past, [], rides?.others, { member }, now.slice(0, 10));
  // the Friday Ride's words with a date of it, which every visitor is listed since 2026-12-10 (lib/fri.ts), and in a week
  // between two
  const fri = all.some((s) => s.kind === "fri") || ran.some((w) => w.kind === "fri");
  // the Saudi Arabia T100 race's only with a date of it, which is read only while staff have it switched on (lib/t100.ts)
  const t100 = all.some((s) => s.kind === "t100r");
  // the Triathlon Youth Session's only to a visitor listed a date of it: its tag's holders (lib/tyouth.ts, lib/rides-viewer.ts)
  const tyouth = all.some((s) => s.kind === "tyouth");
  const facts = xpFacts(content, L, { member, fri, t100, tyouth });
  // each kind's name, the three the public schema does not hold added here (the old page's kindName and enName)
  const names: Record<RideKind, string> = { ...kindNames(resolvePage(experiencesSchema, content, L).dates), petromin: tx("Petromin", "بترومين"), blood: bloodName(tx), farm: farmName(tx), fri: fri ? friName(tx) : "", t100r: t100 ? t100Name(tx) : "", tyouth: tyouth ? tyouthName(tx) : "" };
  const enNames: Record<RideKind, string> = L === "en" ? names : { ...kindNames(resolvePage(experiencesSchema, content, "en").dates), petromin: "Petromin", blood: BLOOD_NAME, farm: FARM_NAME, fri: fri ? FRI_NAME : "", t100r: t100 ? T100_NAME : "", tyouth: tyouth ? TYOUTH_NAME : "" };
  const viewer: XpPage["viewer"] = { member, petromin, vlap, held, signedIn, ...(applied ? { applied } : {}) };
  const input: XpBuildInput = {
    sessions: all, others: rides?.others, prices: rides?.prices ?? [], facts: facts.kinds, locale: L, now, nowMs: drawn.getTime(), viewer, window: siteBookingWindow(content), satLink, names, enNames,
    venue: { meetingPoint: tx("Meeting point", "نقطة التجمع"), venueCircuit: tx("Jeddah Corniche Circuit", "حلبة كورنيش جدة"), venueJyc: tx("Jeddah Yacht Club", "نادي جدة لليخوت"), venueGymnation: tx("Gymnation, Tahlia Street", "Gymnation، شارع التحلية"), venueProm: tx("Jeddah Promenade", "بروميناد جدة"),
      venueJed: tx("Jeddah", "جدة"), venueAlu: tx("AlUla", "العلا"), venueKub: tx("KAUST Urban Beach", "الشاطئ الحضري في كاوست") },
    circuitMap: site.contact.jccHref,
    stay: stayWords(tx),
    payThere: tx("Registration and payment are completed on Kamin Sports’ website, as the last step.", "التسجيل والدفع يتمّان في موقع كامن سبورتس، كخطوة أخيرة."),
  };
  const sessions = buildXpSessions(input);
  const weekly = ran.filter((w) => !sessions.some((s) => s.kind === w.kind));
  viewer.weekly = new Set(weekly.map((w) => w.kind));
  return { mine, own: xpOwnNext(sessions, rides?.others, held, names, now), weekly, season, locale: L, content, site, closed: state.closed, previewing: state.previewing, hidden: state.hidden, now, today: now.slice(0, 10), nowMs: drawn.getTime(), viewer, facts, names, sessions, calledOff: xpCalledOff(input), off: xpOffListed(input) };
}

/** Whether a signed-in rider's page of a kind may be sent before their own reads are in (lib/soon.ts): the address is a page
 *  for anyone, whatever those say - the switch is on, and the kind is everyone's and keeps its page between dates
 *  (xpKindShown, with no date and nobody signed in). Not a kind only some may see: that page is not found for the rest, and
 *  must be before anything is sent. Nor a visitor's page, which the edge keeps for the next one and so goes out whole. */
export async function xpMaySend(slug: string): Promise<boolean> {
  const kind = xpKindOf(slug);
  if (!kind || !xpKindShown({ kind, dates: [] }, { member: false, petromin: false })) return false;
  if (!decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value)) return false;
  return xpOn((await pageState("experiences")).content);
}

/** The rebuilt Experiences for this request, or null while the switch is off for it (lib/xp/switch.ts): the caller
 *  then answers as the site does today (not found, or the old page). Read once a request, however many parts of the
 *  page ask (its metadata and its body). */
export const loadXp: (locale: string) => Promise<XpPage | null> = cache((locale: string) => read(locale));

/** The same as anyone is given them, for a page that is one for every visitor (Home's Coming up, lib/xp/coming-up.ts). */
export const loadXpAnyone: (locale: string) => Promise<XpPage | null> = cache((locale: string) => read(locale, true));
