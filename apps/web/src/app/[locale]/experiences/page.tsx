import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import PageShell, { navFrom } from "@/components/site/PageShell";
import "@/components/experiences/experiences.css";
import "@/components/booking/booking.css";
import "@/components/account/account.css";
import { experiencesSchema } from "@/content/pages/experiences";
import { siteSchema } from "@/content/pages/site";
import { termsSchema } from "@/content/pages/terms";
import { parseBody } from "@/lib/journal";
import { asLocale, resolvePage } from "@/lib/content";
import { bookingLink, localHref } from "@/lib/links";
import { pageState } from "@/lib/page-state";
import { kindNames, loadRides, sessionName, upcoming, type RideKind, type RideSession } from "@/lib/rides";
import { routeItems } from "@/lib/route-names";
import { notOpenYet, opensText, siteBookingWindow } from "@/lib/booking-window";
import BookingFlow, { type FlowEvent } from "@/components/experiences/BookingFlow";
import LearnTeaser, { learnTeaser } from "@/components/learn/LearnTeaser";
import { riyadhClock } from "@/lib/workshop-days";
import { dayWord, fmtClock, fmtDayDate, revealWhen, ticketRoute, type TicketRoute } from "@/lib/tickets";
import { getAccount, rpcServer } from "@/lib/account";
import { bookingAccount } from "@/lib/booking-server";
import { bizOf, faresOf } from "@/lib/biz";
import { priceMap, type AddonItem, type BookAccount, type BookSession } from "@/lib/booking";
import { serverL } from "@/i18n/dicts";
import { fill as fillNamed, fmtNum } from "@/lib/fill";
import { fill as fillAt, phrase } from "@/i18n/tx";
import { payReady } from "@/lib/pay/config";
import { paySettings } from "@/lib/pay/settings";
import { isBoothCard } from "@/lib/pay/booth";
import { bookingAt } from "@/lib/event-info";
import { farmForMembers } from "@/lib/farm";
import { BLOOD_NAME, bloodName } from "@/content/blood-words";
import { FARM_NAME, farmWords } from "@/content/farm-words";
import { mfAt } from "@/lib/members-first";
import { membersFirstWords } from "@/components/experiences/MembersFirst.words";
import XpList from "@/components/experiences/XpList";
import { sized, srcSet } from "@/lib/img";
import { bikeTypeOf, filterFromQuery, waNumber } from "@/lib/sx-B5";
import { withWeather, xpExtras, xpItems, xpRatings, xpSettings } from "@/lib/sx-B5-server";
import { sxFlow } from "@/lib/sx-b6-server";

// micromobility.sa/experiences - booking a ride on the website (the owner, 2026-10-03: "full
// booking on the website"), as the booking app's own wizard books one (BookingFlow): the event,
// its dates as the app's session cards, the riders, the waiver, the review, and the tickets. The
// events, dates and prices are read live from the booking system; the booking goes through the
// app's own customer_create_booking (app/api/booking), which prices every row itself. A session for men
// only or women only (the owner, 2026-10-27; lib/session-gender.ts) is listed to every visitor, signed in or not,
// of either gender, as a mixed one is (the owner, 2026-10-28: "make all pool sessions visible to all genders but
// only male can book male sessions and female can book female sessions"), and the booking refuses anyone else
// (BookingFlow).
type Sec = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v : "");
const N = (v: unknown) => (typeof v === "number" ? v : 0);
const list = (v: unknown) => (Array.isArray(v) ? (v as Sec[]) : []);

// The ticket's bike type names, as My Account says them.
const TYPE_NAME: Record<string, { en: string; ar: string }> = {
  Road: phrase("Road", "طريق"), Hybrid: phrase("Hybrid", "هجين"), Mountain: phrase("Mountain", "جبلي"), "Road Carbon": phrase("Road Carbon", "طريق كربون"),
  Kids: phrase("Kids", "أطفال"), Own: phrase("Own bike", "دراجتي الخاصة"),
};

/** The add-on items the listed sessions sell, read with the public key (the columns the booking
 *  app's customers read: never what the shop pays). */
async function loadAddonItems(ids: string[]): Promise<AddonItem[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const clean = [...new Set(ids)].filter((x) => /^[A-Za-z0-9_-]{1,64}$/.test(x)).slice(0, 60);
  if (!url || !key || !clean.length) return [];
  try {
    const res = await fetch(`${url}/rest/v1/inventory?select=id,name,brand,photo,price,qty,category,nutrition,flavour,volume_ml&id=in.(${clean.join(",")})`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Record<string, unknown>[];
    return rows.filter((r) => typeof r.id === "string").map((r) => ({
      id: r.id as string, name: S(r.name) || (r.id as string), brand: S(r.brand), photo: /^https:\/\//.test(S(r.photo)) ? S(r.photo) : "",
      price: Number(r.price) || 0, qty: Number(r.qty) || 0, category: S(r.category) || "Other", nutrition: !!(r.nutrition || r.flavour || r.volume_ml),
    }));
  } catch {
    return [];
  }
}

// Are Saturday rides booked at micromobility.sa/saturday, with a ride code (the owner, 2026-11-08)? Staff switch it on in
// the booking app (saturday_link_only, rentals 20261108120000); then a Saturday date's button goes to that page, for
// anyone with a code, member or not. Any failure, or a database without the function, reads as no: the booking app.
async function saturdayLinkOnly(): Promise<boolean> {
  const r = await rpcServer<boolean>("saturday_link_only", {});
  return r.data === true;
}

// Does the visitor hold the Petromin tag? Petromin Days, the Petromin nights' own card, shows to holders alone (the owner,
// 2026-10-12), as on main's page: the booking app's own answer (petromin_member, which checks the token); any failure reads
// as no.
async function petrominMember(s: { id: string; token: string }): Promise<boolean> {
  const r = await rpcServer<boolean>("petromin_member", { p_id: s.id, p_token: s.token });
  return r.data === true;
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const { content, closed } = await pageState("experiences");
  const c = resolvePage(experiencesSchema, content, asLocale(locale));
  return pageMeta({ path: "/experiences", locale, title: `${serverL(locale)("Experiences", "التجارب")} · MicroMobility`, description: S(c.hero.text), closed });
}

export default async function ExperiencesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale } = await params;
  const q = await searchParams;
  const L = asLocale(locale);
  const tx = serverL(locale);
  const [{ content, previewing, hidden }, rides, signed] = await Promise.all([pageState("experiences"), loadRides(), getAccount()]);
  // asked only while a Saturday date is on the books: whether it is booked at micromobility.sa/saturday with a code
  const satLink = (rides?.sessions ?? []).some((s) => s.kind === "saturday") ? await saturdayLinkOnly() : false;
  const site = resolvePage(siteSchema, content, L);
  const c = resolvePage(experiencesSchema, content, L);
  const d = c.dates, e = c.events;
  const prices = priceMap(rides?.prices ?? []);
  // The highest fares and the riders per account admins set in the booking app (Settings > Pricing
  // and > Business; lib/biz.ts): the review's ranges and the party's cap, as the database applies them.
  const maxPrices = faresOf(rides?.prices).max;
  const biz = bizOf(content);
  const jccCap = biz.jccAccountCap;
  // The cards' rules (jccNote, evNote) say the caps the database enforces through {riders} and {seats}, as main's
  // Experiences fills them; left as written they reached the rider as "{riders}" (bug hunt 2026-11-10).
  const caps = { riders: fmtNum(biz.jccAccountCap, locale), seats: fmtNum(biz.eventSeatMax, locale) };

  // a Petromin night without a title of its own is "Petromin", as main's page names one; the Farm House Night's words are
  // the server's (content/farm-words.ts) and reach the page only with a farm date it shows a member
  const kindName = { ...kindNames(d), petromin: tx("Petromin", "بترومين"), blood: bloodName(tx), farm: farmWords(tx).name };
  const enName = L !== "en" ? { ...kindNames(resolvePage(experiencesSchema, content, "en").dates), petromin: "Petromin", blood: BLOOD_NAME, farm: FARM_NAME } : kindName;
  const routeKm = routeItems(content, L);
  const now = riyadhClock(new Date());
  const today = now.slice(0, 10);
  const ahead = upcoming(rides?.sessions ?? [], now);
  const ps = paySettings(content);
  const paying = ps.enabled && ps.bookings !== "off" && payReady();
  const [acct, petromin, wallet] = await Promise.all([
    signed ? bookingAccount(signed).catch((): BookAccount | null => null) : Promise.resolve(null),
    // asked only while a Petromin night is ahead
    signed && ahead.some((s) => s.kind === "petromin") ? petrominMember(signed) : Promise.resolve(false),
    // the wallet's balance, for the review's Wallet switch when the ride is paid now (customer_wallet)
    paying && signed ? rpcServer<{ balance?: number } | null>("customer_wallet", { p_id: signed.id, p_token: signed.token }).then((r) => Number(r.data?.balance) || 0, () => 0) : Promise.resolve(0),
  ]);
  // every date ahead, men-only and women-only ones too, to every visitor (the owner, 2026-10-28); a Farm House Night to a
  // signed-in community member alone ("not to public", lib/farm.ts) and the Petromin nights to a Petromin tag holder alone.
  // A date staff closed as Full, no waitlist (lib/rides.ts fbkOf, the user, 2026-11-13) stays listed, said Fully booked,
  // and nothing books it (BookingFlow), so nobody takes it for called off.
  // A test ride (EF23, lib/rides.ts testRide) is never one of the booking's cards: the list alone shows it, while staff
  // switch test rides on (xp.general.testRides).
  const all = farmForMembers(ahead, !!acct?.member).filter((s) => (s.kind !== "petromin" || petromin) && !s.testRide);
  const app = navFrom(site).booking; // the booking app as staff set it
  const appBase = app.replace(/[?#].*$/, "");
  // The booking app's events (_evMatch) by card, as main's page shows them (lib/event-info.ts EVENT_OF): the circuit, the
  // community rides (with the pool, the DEFE 5KM Run, yoga and the Farm House Night inside them), Petromin Days, the
  // Blood Donation event, Victory Lap, Arena Heros, Run for Her, the National Day ride, the T100 workshop and the ticketed
  // events. HERE are the kinds this booking has steps for. Every other date (a run, a race, the donor, yoga or the farm,
  // and the Petromin nights) is listed under its card all the same and hands over to the booking app on that card and
  // date (?ev=&session=), which has their steps (the runner's, the athlete's, the donor's, the member's family).
  const EVENT_OF: Record<RideKind, string> = { jcc: "jcc", saturday: "community", swim: "community", petromin: "petromin", workshop: "workshop", snd96: "snd96", event: "event", runher: "runher", vlap: "vlap", defe5k: "community", arena: "arena", blood: "blood", yoga: "community", farm: "community", wed: "community", ktri: "", paint: "" }; // staging: the Wednesday ride is handed over on the community card; the KAUST Triathlon and the Tee Painting Workshop (main's Experiences features) are listed nowhere in this flow
  const HERE = new Set<RideKind>(["jcc", "saturday", "swim", "workshop", "snd96", "event"]);
  // The booking window (site_content booking.window): a date not open yet is shown greyed, never hidden.
  const window = siteBookingWindow(content);
  const clock = (x: string) => fmtClock(x, locale);
  // Members book first (lib/members-first.ts, 2026-11-18; the booking app's mfMark, mfStatus and mfEveryone), as main's page
  // has it: until sessions.public_at a member sees "Members first" and books; anyone else sees the date held, "Members book
  // first" and when everyone may, and cannot choose it (the booking window's path, so a window not open yet is said first).
  // The database refuses anyone else's place before then (MEMBERS_FIRST).
  const mfW = membersFirstWords(locale);
  const drawn = new Date().getTime();
  const nearWords = { today: tx("Today", "اليوم"), tomorrow: tx("Tomorrow", "غداً") };
  const toBook = (s: RideSession): BookSession => {
    const community = s.kind !== "jcc" && s.kind !== "snd96"; // rideKind: anything but these is a community row
    const approval = !!s.approval;
    const places = (approval ? s.spots || s.capacity : s.capacity) || 12;
    const win = window && notOpenYet(s.date, window, now, s.kind) ? opensText(s.date, window, locale, tx) : null;
    const mfMs = s.fbk ? 0 : mfAt(s, drawn);
    const mfLine = mfMs ? fillAt(mfW.everyone, revealWhen(s.publicAt, locale, today, nearWords)) : "";
    const mfHold = !!mfMs && !acct?.member;
    return {
      id: s.id, date: s.date, kind: s.kind, name: s.kind === "jcc" ? "" : sessionName(s, kindName, enName, L !== "en", L === "ar"), // by its Arabic name on the Arabic page (title_ar, 2026-11-13), as main's page and Events name it
      full: s.full, community, members: s.members, free: s.free, approval,
      seat: s.kind === "event" ? s.price ?? 0 : null,
      capacity: places, left: s.left ?? null, wlCap: s.wlCap ?? null, km: s.km ?? { beg: 20, int: 40 }, addons: s.addons ?? [],
      meetUrl: s.meetUrl ?? null, location: s.location ?? null, routeSlug: s.routeSlug,
      day: fmtDayDate(s.date, locale),
      near: ((w) => (w === "today" ? tx("Today", "اليوم") : w === "tomorrow" ? tx("Tomorrow", "غداً") : null))(dayWord(s.date, today)),
      time: s.times ? (s.gather ? `${S(d.gather)} ${clock(s.times[0])} · ${S(d.start)} ${clock(s.times[1])}` : `${clock(s.times[0])} – ${clock(s.times[1])}`) : "",
      collect: s.collect ? fillAt(tx("Collect bikes from {0}", "استلام الدراجات من {0}"), clock(s.collect)) : null,
      // a Saturday ride booked with a ride code (2026-11-08): anyone with a code, member or not, books it on its own page
      ...(satLink && s.kind === "saturday" ? { members: false, satLink: `/saturday?lang=${locale}` } : {}),
      opens: win ?? (mfHold ? mfLine : null),
      // members book first while it lasts: held from a visitor who is not a member, behind a lock, unless its window says first
      ...(mfMs ? { mf: { held: mfHold && !win, label: mfHold ? mfW.status : mfW.mark, everyone: mfLine } } : {}),
      // Few spots left where staff say so, or once the places left reach the number they set (lib/rides.ts fewOf, withPlacesLeft)
      ...(s.few ? { few: true as const } : {}),
      description: s.kind === "event" ? s.description ?? null : null,
      gender: s.gender ?? null, // men only, women only or mixed (2026-10-27): its chip, and who may book it
      closedTypes: s.closedTypes ?? [], // the bike types staff closed on it (2026-11-03): neither picked nor priced
      fbk: !!s.fbk, // Full, no waitlist: listed as Fully booked, never chosen
      // a kind this booking has no steps for is handed to the booking app on its card and that date, as main's page does
      ...(HERE.has(s.kind) ? {} : { handoff: bookingAt(bookingLink(appBase, locale), EVENT_OF[s.kind], s.id) }),
    };
  };
  // The route on a booking's ticket (ticketRoute): the Routes page's, or the circuit drawn.
  const routeOf = (s: RideSession): TicketRoute | null => ticketRoute({
    id: s.id, date: s.date, kind: s.kind, title: s.title, approval: !!s.approval, published: false, times: s.times, gathers: s.gather, collect: s.collect,
    meetUrl: s.meetUrl ?? null, free: s.free, freeRide: s.free, bikes: s.kind !== "swim" && s.kind !== "workshop" && s.kind !== "event" && s.kind !== "runher" && s.kind !== "vlap" && s.kind !== "arena", routeSlug: s.routeSlug, location: s.location ?? null, breakfast: null,
    revealAt: s.revealAt ?? null, // a Saturday ride whose meeting point is told later draws no route yet (spotHeld)
  }, routeKm);
  const sessionsOf = (key: string) => all.filter((s) => EVENT_OF[s.kind] === key).slice(0, Math.max(1, N(d.count)));
  // the dates booked here, for their add-ons and their tickets' routes
  const listed: RideSession[] = [];
  const ev: Sec = e; // the cards' texts by prefix: the Blood Donation event has no fields here, and its card is named by the server
  const card = (key: string, p: string, always: boolean): FlowEvent | null => {
    const ss = sessionsOf(key);
    // a card that shows only while it has dates needs one that may be booked: a date closed as Full, no waitlist is listed
    // under a card that shows, and never brings one back (lib/event-info.ts eventCards)
    if (!always && !ss.some((s) => !s.fbk)) return null;
    listed.push(...ss.filter((s) => !s.fbk && HERE.has(s.kind)));
    return { key, title: S(ev[`${p}Title`]) || (key === "blood" ? bloodName(tx) : ""), meta: S(ev[`${p}Meta`]), logo: S(ev[`${p}Logo`]), note: fillNamed(S(ev[`${p}Note`]), caps), sessions: ss.map(toBook) };
  };
  const events = [
    card("snd96", "snd", false), card("event", "ev", false), card("jcc", "jcc", true), card("community", "comm", true),
    card("petromin", "pm", false), card("blood", "bld", false), card("vlap", "vl", false), card("arena", "ar", false), card("runher", "rh", false),
    card("workshop", "ws", false),
  ].filter((x): x is FlowEvent => !!x);
  // the 2026-11-18 build's settings and each kind of ride's kit from the store (builder B6, lib/sx-b6-server.ts)
  const [items, sx] = await Promise.all([loadAddonItems(listed.flatMap((s) => (s.free ? [] : s.addons ?? []))), sxFlow(content, locale)]);
  const one = (v: string | string[] | undefined) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : null);

  // While paid rides are paid when booking (pay.bookings 'required'), the card saying payment is collected at the booth
  // is left out (2026-11-14): it would tell the payer the opposite of the review step (lib/pay/booth.ts).
  const good = list(c.good.items).filter((g) => S(g.title) && !(paying && ps.bookings === "required" && isBoothCard(S(g.title))));
  const learn = learnTeaser(c.learn); // Learn to ride: the lessons sign-up, while staff offer lessons
  const directions = S(site.contact.jccHref);
  const whatsapp = S(site.social.whatsapp);
  // The cancellation terms a booking paid online links to from its review (the owner's answer to question 3, 2026-11-10):
  // the Terms' refunds clause as staff keep it (Website > Terms; found by its English title, in English and Arabic only,
  // as the Terms page shows it), under the refund rule the wizard words from staff's pay settings.
  const refundAt = list(resolvePage(termsSchema, content, "en").clauses.items).findIndex((x) => /refund/i.test(S(x.title)));
  const refundClause = paying && refundAt >= 0 ? list(resolvePage(termsSchema, content, L).clauses.items)[refundAt] : null;
  const cancelTerms = refundClause ? { lang: L === "ar" ? "ar" : "en", title: S(refundClause.title), blocks: parseBody(S(refundClause.body)) } : null;

  // The booking steps (BookingFlow) open on a date picked from the list or a session's page (?ev=&session=, also the
  // address SignIn comes back to); every other visit is the list of every session (EM03-B, lib/sx-B5.ts), its rows the
  // dates the cards above would list, and a test ride while staff list them.
  const flowEv = one(q.ev);
  const flow = !!flowEv && events.some((x) => x.key === flowEv);
  const xs = xpSettings(content, L);
  const listIds = new Set(events.flatMap((x) => x.sessions.map((s) => s.id)));
  const listSrc = [...all.filter((s) => listIds.has(s.id)), ...(xs.general.testRides ? ahead.filter((s) => s.testRide) : [])];
  const xpCtx = { locale, content, now, nowMs: drawn, member: !!acct?.member, satLink, prices, window, appBase, bookBase: localHref("/experiences", locale), facts: xs.facts };
  const [xpRows, ratings] = flow ? [[], new Map()] : await Promise.all([withWeather(xpItems(listSrc, xpCtx), xs.general.weatherDays, drawn), xpRatings(xs.general.ratingMin)]);
  const xpX = xpExtras(xpRows, { content, locale, calendars: xs.general.calendars, ratings, wa: xs.general.privateOn ? waNumber(S(site.social.whatsapp)) : null, gatherWord: S(d.gather), startWord: S(d.start) });
  const heroImg = S(c.hero.image);
  const flowBox = (
    <BookingFlow locale={locale} events={events} prices={prices} maxPrices={maxPrices} jccCap={jccCap} seatMax={biz.eventSeatMax} acct={acct} items={items}
      pay={paying ? { mode: ps.bookings, holdMinutes: ps.holdMinutes, refundDays: ps.refundDays, wallet, terms: cancelTerms } : undefined} sx={sx}
      start={{ ev: one(q.ev), session: one(q.session), type: bikeTypeOf(q.bike_type) }}
      text={{ eventTitle: S(c.steps.eventTitle), dateTitle: S(c.steps.dateTitle), noDates: S(c.steps.noDates), membersNote: S(d.membersNote), clubLink: S(d.clubLink), gather: S(d.gather), start: S(d.start) }}
      links={{
        apply: localHref("/community/registration", locale), account: localHref("/account", locale), club: hidden.includes("club") ? "" : localHref("/club", locale),
        signup: bookingLink(`${appBase}?handoff=site&auth=signup`, locale), app: bookingLink(app, locale), place: directions || null,
        instagram: S(site.social.instagram),
      }}
      today={today} now={new Date().getTime()}
      typeNames={Object.fromEntries(Object.entries(TYPE_NAME).map(([k, v]) => [k, tx(v.en, v.ar)]))}
      routes={Object.fromEntries(listed.map((s) => [s.id, routeOf(s)]))} exit={localHref("/experiences", locale)} />
  );

  return (
    <PageShell locale={locale} site={site} preview={previewing} hidden={hidden}>
      <div className="xp">
        {flow ? (
          <div className="xp-wrap xq-flow"><section className="xp-sec" id="book">{flowBox}</section></div>
        ) : (
          <>
            {/* EM02-B: the heading, and from 768px a short photo band beside it (never under its words: E03), an <img> with
                srcset and fetchpriority high (E09); a phone takes a 1px picture instead and loads no photo at all */}
            <div className="xq-top">
              <h1>{S(c.hero.title)}</h1>
              {heroImg && (
                <picture className="xq-band">
                  <source media="(max-width: 767px)" srcSet="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" />
                  <img src={sized(heroImg, 800)} srcSet={srcSet(heroImg)} sizes="(min-width: 1200px) 480px, 42vw" alt="" fetchPriority="high" decoding="async" />
                </picture>
              )}
            </div>
            <div className="xq-wrap">
              <section id="book" aria-labelledby="xq-h">
                <h2 id="xq-h" className="mm-sr">{S(c.steps.dateTitle) || S(c.hero.title)}</h2>
                <XpList locale={locale} items={xpRows} order={xpX.order} x={xpX.x} today={today} start={filterFromQuery(q)} pageBase={`${localHref("/experiences", locale)}/s/`} empty={S(d.empty)}
                  typeNames={Object.fromEntries(Object.entries(TYPE_NAME).map(([k, v]) => [k, tx(v.en, v.ar)]))} />
              </section>
            </div>
          </>
        )}

        <div className="xp-wrap xq-after">
          {learn && <LearnTeaser locale={locale} t={learn} place="experiences" />}

          {good.length > 0 && (
            <section className="xp-sec" aria-labelledby="xp-good-h">
              <h2 id="xp-good-h">{S(c.good.title)}</h2>
              <div className="xp-good">
                {good.map((g, i) => <div key={i}><strong>{S(g.title)}</strong>{S(g.text) && <p>{S(g.text)}</p>}</div>)}
              </div>
            </section>
          )}

          <div className="xp-btns xp-end">
            {directions && S(c.good.directions) && <a className="xp-btn line" href={directions} target="_blank" rel="noopener">{S(c.good.directions)}</a>}
            {whatsapp && <a className="xp-btn line" href={whatsapp} target="_blank" rel="noopener">{tx("WhatsApp", "واتساب")}</a>}
          </div>
        </div>
      </div>
    </PageShell>
  );
}
