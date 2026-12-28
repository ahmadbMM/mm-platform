import StoreHours from "@/components/site/StoreHours";
import type { Metadata } from "next";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import PageShell from "@/components/site/PageShell";
import EmptyState from "@/components/site/EmptyState";
import "@/components/pages/pages.css";
import { BLOOD_NAME, bloodName, bloodWords } from "@/content/blood-words";
import { eventsSchema } from "@/content/pages/events";
import { experiencesSchema } from "@/content/pages/experiences";
import { siteSchema } from "@/content/pages/site";
import { asLocale, resolvePage } from "@/lib/content";
import { fill, fmtNum, fmtSar } from "@/lib/fill";
import { bookingLink, localHref } from "@/lib/links";
import { pageState } from "@/lib/page-state";
import { kindNames, oneTime, sessionName, timesText, upcoming, withoutPetromin, type RideKind, type RideSession } from "@/lib/rides";
import { routeNameOf, routeNames } from "@/lib/route-names";
import { notOpenYet, opensAt, opensInWords, opensText, siteBookingWindow } from "@/lib/booking-window";
import { riyadhClock } from "@/lib/workshop-days";
import { fmtClock, revealWhen } from "@/lib/tickets";
import { serverL } from "@/i18n/dicts";
import { fill as fillAt } from "@/i18n/tx";
import { intlOf } from "@/i18n/locales";
import { communityMember, genderViewer } from "@/lib/account";
import { genderBlock, genderChip, genderText } from "@/lib/session-gender";
import { AH_VENUE } from "@/lib/arena";
import { BU_KM, BU_VENUE } from "@/lib/rm10k";
import { AL_VENUE, stayText } from "@/lib/alula";
import { stayWords } from "@/content/alula-words";
import { yogaLength } from "@/lib/yoga";
import { PAINT_VENUE } from "@/lib/paint";
import { farmForMembers, MEMBERS_EYES } from "@/lib/farm";
import { KTRI_REG_URL, KTRI_REPORT, KTRI_VENUE, ktriBikesSaid, ktriOut } from "@/lib/ktri";
import { FARM_NAME, farmWords } from "@/content/farm-words";
import { FRI_NAME, friName } from "@/content/fri-words";
import { T100_NAME, t100Name } from "@/content/t100-words";
import { TYOUTH_NAME, tyouthName } from "@/content/tyouth-words";
import { ridesForViewer } from "@/lib/rides-viewer";
import { ArrowIcon, CalendarIcon } from "@/components/site/Icons";
import OpensIn from "@/components/site/OpensIn";
import { mfAt } from "@/lib/members-first";
import { membersFirstWords } from "@/components/experiences/MembersFirst.words";
import "@/components/experiences/new-route.css";
import { newRouteWords } from "@/components/experiences/NewRoute.words";
import { loadXp } from "@/lib/xp/load";
import XpListPage, { xpListMeta } from "@/components/xp/XpListPage";

// micromobility.sa/events - every upcoming session in the booking system, month by month, each
// booked in the booking app; sessions are named the way /experiences names them. A session for men only
// or women only (the owner, 2026-10-27; lib/session-gender.ts) is listed to every visitor, signed in or not,
// of either gender (the owner, 2026-10-28: "make all pool sessions visible to all genders but only male can
// book male sessions and female can book female sessions"); it and every pool session wear their chip, and a
// signed-in account of the other gender reads the refusal in place of Book. Arena Heros (2026-10-28) is listed in its
// own red, named as Experiences names it, with its line, and booked in the booking app on its own event (ev=arena). The
// Blood Donation event (2026-11-03) is listed in its crimson while it has a date, with its line and venue and never a
// price or the free word, and booked on its own event (ev=blood). Yoga (2026-11-12) is listed in its clay with how long it
// runs and where, and booked on the community card (ev=community), as Experiences does. The Farm House Night (2026-11-13)
// is listed in its rust with its arrival and dinner and where, and booked on the community card too, to a signed-in
// community member alone ("not to public": nobody else's page names it, nor its search engines' list). A session staff
// closed as Full, no waitlist (the user, 2026-11-13; lib/rides.ts fbkOf, the booking app's _sessFb) stays listed, never
// faded, so nobody takes it for called off: Fully booked in the full red among its tags, where to go next as a quiet line
// under them (See you next Saturday on the Saturday ride, See you at the next session on any other), and no Book. The KAUST
// Triathlon (2026-11-22; lib/ktri.ts) is listed to everyone in its blue with when to report and where, never the Members
// tag: a community member books it on the community card (ev=community), and anyone else is sent to the race's
// registration website in place of Book (the booking app's _ktGate). The Tee Painting Workshop (2026-11-23; lib/paint.ts) is
// listed in its indigo with its start and end and where (Red Mug Caffe), booked on the community card (ev=community), to a
// signed-in community member alone, as the Farm House Night (lib/farm.ts farmForMembers). The Wednesday Community Ride
// (2026-11-25; lib/wed.ts) is listed in the Saturday ride's green with its gathering and start, booked on the community card
// (ev=community), to a signed-in community member alone too; never a places-left count.
type Sec = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v : "");
const N = (v: unknown) => (typeof v === "number" ? v : 0);
const list = (v: unknown) => (Array.isArray(v) ? (v as Sec[]) : []);
const KIND_COLOUR: Record<RideKind, string> = { jcc: "#2f63ad", saturday: "#077a4b", swim: "#0d7d8f", workshop: "#0f766e", snd96: "#00894a", petromin: "#a33b2e", event: "#6d28d9", runher: "#c2416e", vlap: "#0d0d0d", defe5k: "#a22b63", rm10k: "#c54800", arena: "#c81e27", blood: "#0b1f16", yoga: "#7e3f98", farm: "#8a3f27", ktri: "#1565b4", paint: "#3d34a5", wed: "#1f5fa8", ktbus: "#1565b4", fri: "#c2410c", t100r: "#02162d", tyouth: "#006c35", testride: "#c2410c", alula: "#8a4a22" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams?: Search }): Promise<Metadata> {
  const { locale } = await params;
  // the rebuilt Experiences (lib/xp/switch.ts): this address is their list's calendar view, with that view's own title
  const rebuilt = await loadXp(locale);
  if (rebuilt) return xpListMeta(rebuilt, (await searchParams) ?? {}, "/events");
  const { content, closed } = await pageState("events");
  const c = resolvePage(eventsSchema, content, asLocale(locale));
  return pageMeta({ path: "/events", locale, title: `${S(c.hero.eyebrow)} · ${SITE_NAME}`, description: S(c.hero.text), closed });
}

export default async function EventsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams?: Search }) {
  const { locale } = await params;
  // The rebuilt Experiences (the owner's pick XB05-B, 2026-12-01): while their switch is on for this request, this
  // address is the calendar view of the one list of sessions (components/xp/XpListPage.tsx), booked on this site like
  // every other date there. Off (null), the page is as it was, with its own list. No Event data on a list: search engines
  // take one event a page, at its own address, which a date's page is (experiences/[kind]/[date]/page.tsx).
  const rebuilt = await loadXp(locale);
  if (rebuilt) return <XpListPage xp={rebuilt} query={(await searchParams) ?? {}} home="/events" />;
  const L = asLocale(locale);
  const tx = serverL(locale);
  const [{ content, previewing, hidden }, rides, gv] = await Promise.all([pageState("events"), ridesForViewer(), genderViewer()]);
  const site = resolvePage(siteSchema, content, L);
  const c = resolvePage(eventsSchema, content, L);
  const xp = resolvePage(experiencesSchema, content, L);
  const d = xp.dates;
  const dEn = resolvePage(experiencesSchema, content, "en").dates;
  const book = bookingLink(S(c.hero.bookHref), locale);
  // Book opens the booking app on that event and date (?ev=&session=), as the Experiences steps do.
  const EVENT_OF: Record<RideKind, string> = { jcc: "jcc", saturday: "community", swim: "community", petromin: "community", workshop: "workshop", snd96: "snd96", event: "event", runher: "runher", vlap: "vlap", defe5k: "community", rm10k: "community", arena: "arena", blood: "blood", yoga: "community", farm: "community", ktri: "community", paint: "community", wed: "community", ktbus: "community", fri: "community", t100r: "community", tyouth: "community", testride: "testride", alula: "community" };
  const bookAt = (s: RideSession) => {
    try { const u = new URL(book); u.searchParams.set("ev", EVENT_OF[s.kind]); u.searchParams.set("session", s.id); return u.toString(); } catch { return book; }
  };
  const fw = farmWords(tx); // the Farm House Night's words, the server's (content/farm-words.ts)
  // the Friday Ride's name with a date of it, which every visitor sees since 2026-12-10 (lib/fri.ts)
  const friOn = (rides?.sessions ?? []).some((s) => s.kind === "fri");
  // the Saudi Arabia T100 race's the same: only with a date of it, read only while staff have it switched on (lib/t100.ts)
  const t1On = (rides?.sessions ?? []).some((s) => s.kind === "t100r");
  // the Triathlon Youth Session's only where a date of it is read, which is its tag's holders' own (lib/rides-viewer.ts)
  const tyOn = (rides?.sessions ?? []).some((s) => s.kind === "tyouth");
  const kindName = { ...kindNames(d), blood: bloodName(tx), farm: fw.name, fri: friOn ? friName(tx) : "", t100r: t1On ? t100Name(tx) : "", tyouth: tyOn ? tyouthName(tx) : "" }, enName = { ...kindNames(dEn), blood: BLOOD_NAME, farm: FARM_NAME, fri: friOn ? FRI_NAME : "", t100r: t1On ? T100_NAME : "", tyouth: tyOn ? TYOUTH_NAME : "" };
  const routes = routeNames(content, L); // a ride that follows a route on the Routes page names it
  const name = (s: RideSession) => sessionName(s, kindName, enName, L !== "en", L === "ar"); // by its Arabic name on the Arabic page (title_ar), as on Experiences
  const drawn = new Date();
  const now = riyadhClock(drawn);
  const clock = (hhmm: string) => fmtClock(hhmm, locale);
  // never the Petromin nights, which only Experiences shows, to whom may book them (2026-10-12); men-only and
  // women-only sessions to everyone (the owner, 2026-10-28); a Farm House Night to a signed-in community member alone (the
  // user, 2026-11-13: "not to public"), the members' check asked only while one is ahead
  const ahead = upcoming(withoutPetromin(rides?.sessions ?? []), now);
  // and while a date ahead is for members first (2026-11-18): a member reads its mark and books, anyone else waits
  // and while a KAUST Triathlon date is (2026-11-22): a member books it, anyone else is sent to the race's registration
  const member = ahead.some((s) => MEMBERS_EYES.has(s.kind) || s.kind === "ktri" || mfAt(s, drawn.getTime())) ? await communityMember() : false;
  const sessions = farmForMembers(ahead, member).slice(0, Math.max(1, N(c.hero.count)));
  const sgWords = genderText(tx);
  // a session for the other gender says so in place of Book to a signed-in account (or one with none on file); a
  // visitor who is not signed in keeps Book, and the booking app signs them in and judges the booking
  const refusal = (s: RideSession) => genderBlock(s, gv, sgWords);
  // The booking window (site_content booking.window): a date not open yet is greyed, with a clock and when it opens,
  // never hidden; within a day of opening, a countdown to the real window that the browser keeps up to date each minute
  // and that turns into Book on time (components/site/OpensIn.tsx), as on Experiences.
  const window = siteBookingWindow(content);
  const opens = (s: RideSession) => (window && notOpenYet(s.date, window, now, s.kind) ? opensText(s.date, window, locale, tx, drawn.getTime()) : null);
  const opensWords = opensInWords(tx);
  // Members book first (lib/members-first.ts, 2026-11-18; the booking app's mfMark, mfStatus and mfEveryone): while it lasts,
  // a member's mark among the tags; anyone else reads "Members book first" there and, in place of Book, when everyone may
  // (beside a clock, no countdown), which turns into Book on time. A booking window not open yet is said first.
  const mfW = membersFirstWords(locale);
  const mfMs = (s: RideSession) => (s.fbk ? 0 : mfAt(s, drawn.getTime()));
  const mfLine = (s: RideSession) => fillAt(mfW.everyone, revealWhen(s.publicAt, locale, now.slice(0, 10), { today: tx("Today", "اليوم"), tomorrow: tx("Tomorrow", "غداً") }));
  const bookLink = (s: RideSession) => (s.kind === "ktri" && ktriOut(s, member)
    // the KAUST Triathlon to anyone but a member: the race's own registration, in a new tab (the booking app's ktCardReg)
    ? <a href={KTRI_REG_URL} target="_blank" rel="noopener">{tx("Register on the race website", "التسجيل عبر موقع السباق")}</a>
    : <a href={bookAt(s)}>{s.full || s.wait ? S(d.waitlist) : S(d.book)}</a>);
  // Full, no waitlist: the booking app's sessFbk, sessFbkSat and sessFbkNext
  const fbkWord = tx("Fully booked", "محجوز بالكامل");
  const fbkLine = (s: RideSession) => (s.kind === "saturday" ? tx("See you next Saturday", "نراك السبت القادم") : tx("See you at the next session", "نراك في الجلسة القادمة"));
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(intlOf(locale), { ...o, timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  const months: { key: string; label: string; items: RideSession[] }[] = [];
  for (const s of sessions) {
    const key = s.date.slice(0, 7);
    if (months[months.length - 1]?.key !== key) months.push({ key, label: fmt(s.date, { month: "long", year: "numeric" }), items: [] });
    months[months.length - 1].items.push(s);
  }
  const hostHref = S(c.host.href);
  const hostShown = hostHref && !hidden.includes(hostHref.replace(/^\/(?:en\/|ar\/)?/, "").split(/[/?#]/)[0]);
  const places = list(c.places.items).filter((p) => S(p.name));
  return (
    <PageShell locale={locale} site={site} hours={<StoreHours site={site} />} preview={previewing} hidden={hidden} plain>
      <div className="pg">
        <p className="pg-eyebrow">{S(c.hero.eyebrow)}</p>
        <h1>{S(c.hero.title)}</h1>
        {S(c.hero.text) && <p className="pg-lead">{S(c.hero.text)}</p>}
        {months.length > 0 ? (
          <div className="pg-events">
            {months.map((m) => (
              <div key={m.key} style={{ display: "contents" }}>
                <p className="pg-month">{m.label}</p>
                {m.items.map((s) => (
                  <div key={s.id} className={`pg-event${s.full || s.wait ? " is-full" : ""}${s.fbk ? " is-fbk" : opens(s) || (mfMs(s) && !member) ? " is-closed" : ""}`} style={{ ["--kind" as string]: KIND_COLOUR[s.kind] }}>
                    <div className="pg-date"><strong>{fmt(s.date, { day: "numeric" })}</strong><span>{fmt(s.date, { weekday: "short" })}</span></div>
                    <div className="pg-event-body">
                      <strong>{name(s)}</strong>
                      {s.kind === "event" && s.description && <p className="pg-event-desc">{s.description}</p>}
                      <div className="pg-event-meta">
                        {/* in the rider's clock, as Experiences and the tickets say them ("6 PM", "6:00 م"), each in its own direction */}
                        {/* the Farm House Night's are its arrival and dinner (the booking app's fhArrive, fhDinner) */}
                        {/* the KAUST Triathlon: when to report, never its window (the booking app's _ktReportTxt), and where */}
                        {s.kind === "ktri" && <span>{tx("Report", "الحضور")} <bdi>{clock(KTRI_REPORT)}</bdi></span>}
                        {s.kind === "ktri" && <span><bdi>{s.location && s.location !== "JCC" ? s.location : KTRI_VENUE}</bdi></span>}
                        {/* and where and when the bikes are collected (the user, 2026-11-22): that race's own day, said
                            until it has passed and never on another date of the kind (lib/ktri.ts ktriBikesSaid) */}
                        {s.kind === "ktri" && ktriBikesSaid(s.date, now.slice(0, 10)) && <span>{tx("Bike collection", "استلام الدراجة")}: <bdi>{tx("Sharafeyah branch · Thursday 3 Dec, during working hours", "فرع الشرفية · الخميس 3 ديسمبر، خلال ساعات العمل")}</bdi></span>}
                        {s.kind !== "ktri" && s.times && (s.gather && !oneTime(s.times)
                          ? <span>{s.kind === "farm" ? fw.arrive : S(d.gather)} <bdi>{clock(s.times[0])}</bdi> · {s.kind === "farm" ? fw.dinner : S(d.start)} <bdi>{clock(s.times[1])}</bdi></span>
                          : <span><bdi>{timesText(s.times, false, clock, { gather: "", start: "" })}</bdi></span>)}
                        {s.newRoute && <span className="nr-mark">{newRouteWords(locale).mark}</span>}
                        {routeNameOf(routes, s.routeSlug) && <span>{tx("Route", "المسار")}: {routeNameOf(routes, s.routeSlug)}</span>}
                        {/* an event's seat price and seats; a copy kept at the edge from before these fields existed has none */}
                        {s.kind === "event" && s.price != null && <span>{fill(S(d.perSeat), { price: fmtSar(s.price, locale) })}</span>}
                        {s.kind === "event" && s.seats != null && <span>{fill(S(d.seats), { n: fmtNum(s.seats, locale) })}</span>}
                        {/* Run for Her: its distances and where it meets, as its card on Experiences says them */}
                        {s.kind === "runher" && S(xp.events.rhMeta) && <span>{S(xp.events.rhMeta)}</span>}
                        {/* the DEFE 5KM Run: its one distance, as its date card on Experiences says it */}
                        {s.kind === "defe5k" && <span>{fillAt(tx("{0} km", "{0} كم"), 5)}</span>}
                        {/* the Riyadh Marathon Build Up Race: its one distance and where (2026-12-24), to a member alone */}
                        {s.kind === "rm10k" && <span>{fillAt(tx("{0} km", "{0} كم"), BU_KM)}</span>}
                        {s.kind === "rm10k" && <span><bdi>{s.location && s.location !== BU_VENUE ? s.location : tx("Jeddah Promenade", "بروميناد جدة")}</bdi></span>}
                        {/* the AlUla Trail Race Trip: its stay in place of a time of day, and where (2026-12-28), to a member alone */}
                        {s.stay && <span><bdi>{stayText(s.stay, stayWords(tx), (iso) => fmt(iso, { day: "numeric", month: "short" }))}</bdi></span>}
                        {s.kind === "alula" && <span><bdi>{s.location && s.location !== "JCC" ? s.location : AL_VENUE}</bdi></span>}
                        {/* yoga: how long and where, as its date card on Experiences says them (2026-11-12) */}
                        {s.kind === "yoga" && yogaLength(s.times, tx("{0} min", "{0} دقيقة")) && <span>{yogaLength(s.times, tx("{0} min", "{0} دقيقة"))}</span>}
                        {s.kind === "yoga" && s.location && s.location !== "JCC" && <span><bdi>{s.location}</bdi></span>}
                        {/* the Tee Painting Workshop: where, as its date card on Experiences says it (2026-11-23; never its price,
                            as Arena Heros', said on Experiences) */}
                        {s.kind === "paint" && <span><bdi>{s.location && s.location !== "JCC" ? s.location : PAINT_VENUE}</bdi></span>}
                        {/* the Farm House Night: where, as its date card on Experiences says it (2026-11-13) */}
                        {s.kind === "farm" && s.location && s.location !== "JCC" && <span><bdi>{s.location}</bdi></span>}
                        {/* Victory Lap: what it is, as its card on Experiences says it (never its price) */}
                        {s.kind === "vlap" && S(xp.events.vlMeta) && <span>{S(xp.events.vlMeta)}</span>}
                        {/* Arena Heros: what it is and where, as its card on Experiences says them (never its price) */}
                        {s.kind === "arena" && S(xp.events.arMeta) && <span>{S(xp.events.arMeta)}</span>}
                        {s.kind === "arena" && <span>{s.location || AH_VENUE}</span>}
                        {/* the Blood Donation event: its line and where, as its card on Experiences says them (never a price) */}
                        {s.kind === "blood" && <span>{bloodWords(tx).cause}</span>}
                        {s.kind === "blood" && <span>{tx("Jeddah Corniche Circuit", "حلبة كورنيش جدة")}</span>}
                        {/* Run for Her is a community event (members only, free), tagged as one */}
                        <em>{s.kind === "jcc" || s.kind === "snd96" ? S(c.hero.rideTag) : s.kind === "event" || s.kind === "blood" ? S(c.hero.eventTag) : S(c.hero.communityTag)}</em>
                        {s.members && s.kind !== "ktri" && s.kind !== "t100r" && s.kind !== "fri" && <em>{S(d.members)}</em>}
                        {(s.kind === "event" || s.kind === "blood") && !s.members && <em>{S(d.everyone)}</em>}
                        {s.free && s.kind !== "blood" && s.kind !== "t100r" && s.kind !== "fri" && <em>{S(d.free)}</em>}
                        {(s.full || s.wait) && <em className="warn">{S(d.full)}</em>}
                        {s.fbk && <em className="fbk">{fbkWord}</em>}
                        {mfMs(s) > 0 && <em className={member ? "mf" : "mf warn"}>{member ? mfW.mark : mfW.status}</em>}
                        {((g) => g && <span className={`sg-chip sg-${g.cls}`}>{g.label}</span>)(genderChip(s, sgWords))}
                      </div>
                      {s.fbk && <p className="pg-event-fbk"><CalendarIcon size={13} /><span>{fbkLine(s)}</span></p>}
                    </div>
                    {/* closed as fully booked: nothing to book, so no Book, no refusal and no countdown */}
                    {s.fbk ? null
                      : refusal(s) ? <span className="pg-opens">{refusal(s)}</span>
                      : opens(s) ? <OpensIn className="pg-opens pg-wait" text={opens(s) ?? ""} at={window ? opensAt(s.date, window) : null} words={opensWords}>{bookLink(s)}</OpensIn>
                      : mfMs(s) && !member ? <OpensIn className="pg-opens pg-wait" text={mfLine(s)} at={mfMs(s)} words={opensWords} countdown={false}>{bookLink(s)}</OpensIn>
                      : bookLink(s)}
                  </div>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState next={hidden.includes("experiences") ? null : { href: localHref("/experiences", locale), label: tx("See the dates", "المواعيد") }}>{S(d.empty)}</EmptyState>
        )}
        {S(c.host.text) && (
          <div className="pg-host">
            <p>{S(c.host.text)}</p>
            {hostShown && S(c.host.button) && <a className="pg-btn line" href={localHref(hostHref, locale)}>{S(c.host.button)}</a>}
          </div>
        )}
        {places.length > 0 && (
          <section aria-labelledby="pg-places-h">
            <h2 id="pg-places-h">{S(c.places.title)}</h2>
            <div className="pg-places">
              {places.map((p, i) => (
                <a key={i} href={S(p.href) || undefined} target="_blank" rel="noopener noreferrer">
                  <strong>{S(p.name)}</strong>{S(p.text) && <span>{S(p.text)}</span>}{S(p.href) && <em>{tx("Directions", "الاتجاهات")} <ArrowIcon size={14} /></em>}
                </a>
              ))}
            </div>
          </section>
        )}
      </div>
    </PageShell>
  );
}
