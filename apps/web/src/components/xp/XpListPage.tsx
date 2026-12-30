import StoreHours from "@/components/site/StoreHours";
import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { T as TICKET } from "@/components/booking/tickets.text";
import { Ic } from "@/components/experiences/BookIcons";
import { KindIcon } from "@/components/experiences/KindArt";
import { kindThemeWords } from "@/components/experiences/KindTheme.words";
import LearnTeaser, { learnTeaser } from "@/components/learn/LearnTeaser";
import BuBib from "@/components/rm10k/BuBib";
import { ArrowIcon } from "@/components/site/Icons";
import PageShell from "@/components/site/PageShell";
import { experiencesSchema } from "@/content/pages/experiences";
import { serverL, serverLocalize } from "@/i18n/dicts";
import { LOCALE_CODES } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { fill } from "@/i18n/tx";
import { resolvePage } from "@/lib/content";
import { kindNames } from "@/lib/rides";
import { buBibOn, isBu } from "@/lib/rm10k";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import { fmtClock } from "@/lib/tickets";
import { keepAsked } from "@/lib/funnel";
import { xpShareCard } from "@/lib/xp/share-card";
import { xpChips, xpHeroOf, xpListHref, xpListQuery, xpNextBooking, xpOfChip, xpPaneOf, xpWhatsApp, type XpHome } from "@/lib/xp-list";
import type { XpPage } from "@/lib/xp/load";
import { xpDayLabel, xpOldAddress, xpWithOff } from "@/lib/xp/session";
import RiderScore from "@/components/care/RiderScore";
import type { RiderScore as RiderScoreValue } from "@/lib/care";
import XpAppHome, { type XpAppExtras } from "./XpAppHome";
import BookingNews from "@/components/booking/BookingNews";
import XpCalendar from "./XpCalendar";
import XpCount from "./XpCount";
import XpHero from "./XpHero";
import XpList from "./XpList";
import XpListNav from "./XpListNav";
import XpPane from "./XpPane";
import "./xp.css";
import "./XpList.css";
import { xpListWords, xpPrivateMessage } from "./XpList.words";
import { xpWords } from "./xp.words";
import { searchTitle } from "@/lib/search-title";

// /experiences while the rebuilt Experiences are on (app/[locale]/experiences/page.tsx hands over to this before it
// draws anything of the old page), and /events, which is the same page in its calendar view (XB05-B). The owner's picks
// of 2026-12-01, top to bottom:
//   the title, and for a signed-in visitor with a booking ahead one row, "Your next booking", to /bookings (XF06);
//   the soonest session they can book as one large card (XL01-D, XpHero) - on a phone; on a computer that session
//     opens beside the list instead (XL10-C, XpPane), so the card is not drawn twice. With nothing scheduled the title
//     and one line stand alone, a short band;
//   the kind chips, All and one per kind listed, by short names, in a row that scrolls sideways under a fading end
//     (XL09-A), and the List / Calendar switch on a line of its own. No chip for a day or a time, ever;
//   the list: Featured first, then every other date under its day (XL05-A, XL02-B, XpList), or the month (XpCalendar);
//   the Learn to ride question, Good to know, and at the foot one row for a group or a company asking for a session of
//     their own, to the site's own WhatsApp with the chosen kind written in (XF13).
// Every choice is a link and lives in the address (lib/xp-list.ts), so the page works without a script; its one small
// script (XpListNav) only keeps the visitor where they stand. Nothing this file imports is of the booking steps
// (XG20): those load at a date's /book address alone.
// The plumbing every draft keeps: an old address (/experiences?ev=<card>&session=<id>, in links already shared and on
// tickets) goes to that date's own address (lib/xp/session.ts xpOldAddress), and one that names nothing the visitor is
// listed shows the list, as it always did.
type Query = Record<string, string | string[] | undefined>;
const ID = (v: string | string[] | undefined) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : null);
const S = (v: unknown) => (typeof v === "string" ? v : "");
const list = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);

/** The list's title, description and canonical address: /experiences, or /experiences?view=calendar for the calendar
 *  (also at /events). A chip, a month, a day or an open session narrows the same page, so each names that page as its
 *  canonical one. */
export function xpListMeta(xp: XpPage, query: Query, home: XpHome = "/experiences"): Metadata {
  const tx = serverL(xp.locale);
  const calendar = xpListQuery(query, xp.sessions, home).view === "calendar";
  const name = tx("Experiences", "التجارب");
  return pageMeta({
    path: calendar ? "/experiences?view=calendar" : "/experiences", locale: xp.locale, closed: xp.closed,
    ...(calendar ? { title: `${kindThemeWords(xp.locale).cal.cal} · ${name} · ${SITE_NAME}` } : searchTitle(xp.content, xp.locale, "experiences", `${name} · ${SITE_NAME}`)),
    description: S(resolvePage(experiencesSchema, xp.content, xp.locale).hero.text),
    // ?about=<kind>: the link of a kind with no date just now, sent on here by its own page
    shareImage: xpShareCard(ID(query.about), xp.locale),
  });
}

/** `score`: the live rider score (Care, 2026-12-03, W04), under the heading; Experiences hands it, Events does not.
 *  `app`: what the booking app's Home adds (XpAppHome.tsx: the greeting's name, the T100 countdown, the collection, the
 *  survey). Given, /experiences with nothing narrowed is drawn as the app's Home (the owner, 2026-12-20); a kind, a day,
 *  a month or a session named in the address, ?view=list, the calendar, and /events keep the list below. */
export default function XpListPage({ xp, query, home = "/experiences", score = null, app = null }: { xp: XpPage; query: Query; home?: XpHome; score?: RiderScoreValue | null; app?: XpAppExtras | null }) {
  const ev = ID(query.ev), session = ID(query.session);
  const old = home === "/experiences" && (ev || session) ? xpOldAddress(xp.sessions, ev, session, xp.viewer, xp.today) : null;
  // ?lang= goes along: a person's cookie carries the language, a chat app's preview keeps none
  const lang = LOCALE_CODES.find((l) => l === ID(query.lang));
  if (old) redirect(keepAsked(old, lang, query.from)); // and our link's own word, for the nameless count
  const { locale } = xp;
  const tx = serverL(locale);
  const words = xpWords(locale), own = xpListWords(locale), kw = kindThemeWords(locale);
  const c = resolvePage(experiencesSchema, xp.content, locale);
  const q = xpListQuery(query, xp.sessions, home);
  const shown = xpOfChip(xp.sessions, q.kind), off = xp.off ?? [];
  const listed = xpWithOff(shown, xpOfChip(off, q.kind)); // the dates called off in their place, in the list and the calendar alone
  const chips = xpChips(xp.sessions);
  const hero = xpHeroOf(shown, xp.viewer);
  const picked = xpPaneOf(xp.sessions, q.s);
  // beside the list on a computer: the session the address names, else the one that leads the page, else the first listed
  const pane = picked ?? hero ?? shown[0] ?? null;
  const mine = xpNextBooking(xp.sessions);
  const bib = isBu(mine) && buBibOn(xp.nowMs) ? serverLocalize(TICKET, locale) : null; // the race's bib and kit collection, as XpAppHome says it (2026-12-25)
  const rows = { all: xp.sessions, locale, today: xp.today, words, own, q, current: pane?.id ?? null, picked: !!picked, viewer: xp.viewer };
  const manyDays = new Set([...xp.sessions, ...off].map((s) => s.date)).size > 1;

  const good = list(c.good.items).filter((g) => S(g.title));
  const learn = learnTeaser(c.learn);
  // a group's or a company's own session (XF13): the site's WhatsApp, the chosen kind named in English or Arabic
  const general = xp.facts.general;
  const chosen = q.kind ? chips.find((k) => k.slug === q.kind) : undefined;
  const chosenName = chosen ? (locale === "ar" ? "" : S(kindNames(resolvePage(experiencesSchema, xp.content, "en").dates)[chosen.kind])) || xp.names[chosen.kind] : null;
  const phone = S(xp.site.contact.phone).replace(/\D/g, "");
  const whatsapp = general.privateOn && general.privateText
    ? xpWhatsApp(S(xp.site.social.whatsapp) || (phone ? `https://wa.me/${phone}` : ""), xpPrivateMessage(locale, chosenName)) : "";

  // ?view=list asks for the whole list as it was, and keeps it (the calendar's List, an old link)
  const asApp = !!app && home === "/experiences" && q.view === "list" && query.view === undefined && !q.kind && !q.s && !q.day && !q.month;

  return (
    <PageShell locale={locale} site={xp.site} hours={<StoreHours site={xp.site} />} preview={xp.previewing} hidden={xp.hidden} plain>
      <div className={`xp-page xpl-page${asApp ? " xp-app-page" : ""}`}>
        <XpListNav picked={picked ? picked.href : null} chip={q.kind}>
          <div className="xp-col xpl-col">
            {asApp && app ? <><XpAppHome xp={xp} extras={app} title={tx("Experiences", "التجارب")} /><XpCount signedIn={xp.viewer.signedIn} /></> : (<>
            <header className="xpl-top">
              <h1>{tx("Experiences", "التجارب")}</h1>
              {mine && (
                <Link className="xpl-mine" href="/bookings" data-session={mine.id}>
                  <Ic name="ticket" size={18} />
                  <span className="xpl-mine-main">
                    <span className="xpl-mine-k">{own.yourNext}</span>
                    <span className="xpl-mine-v">{mine.start ? fill(own.dayTime, xpDayLabel(mine.date, locale, xp.today, words.day), fmtClock(mine.gather ?? mine.start, locale)) : xpDayLabel(mine.date, locale, xp.today, words.day)}</span>
                    {bib && <span className="bu-bib xpl-mine-bib"><BuBib label={bib.buKitLabel} txt={bib.buKitTxt} today={xp.today} day={words.day} /></span>}
                  </span>
                  <Ic name="go" size={16} className="xpl-go" />
                </Link>
              )}
            </header>
            <RiderScore score={score} locale={locale} className="xpl-score" />

            {xp.sessions.length === 0 && off.length === 0 ? (
              <p className="xp-line quiet xpl-empty">{S(c.steps.noDates)}</p>
            ) : (
              <div className="xpl-split">
                <div className="xpl-main">
                  {q.view === "list" && <XpHero session={hero} locale={locale} today={xp.today} words={words} />}
                  {chips.length > 1 && (
                    <nav className="xpl-chips" aria-label={kw.show}>
                      <div className="xpl-chips-row">
                        <a className="xpl-chip" href={xpListHref({ ...q, kind: null, s: null })} aria-current={q.kind ? undefined : "true"} data-xpl-soft="">{kw.all}</a>
                        {chips.map((k) => (
                          <a key={k.slug} className="xpl-chip" href={xpListHref({ ...q, kind: k.slug, s: null })} aria-current={q.kind === k.slug ? "true" : undefined}
                            data-kind={k.slug} data-xpl-soft="" style={{ "--xp-k": k.color } as CSSProperties}>
                            <KindIcon kind={k.kind} size={16} /><span>{own.short[k.kind] ?? xp.names[k.kind]}</span>
                          </a>
                        ))}
                      </div>
                    </nav>
                  )}
                  {(manyDays || q.view === "calendar") && (
                    <div className="xpl-view" role="group" aria-label={kw.cal.view}>
                      <a href={xpListHref({ ...q, view: "list", month: null, day: null })} aria-current={q.view === "list" ? "true" : undefined} data-view="list" data-xpl-soft="">{kw.cal.list}</a>
                      <a href={xpListHref({ ...q, view: "calendar" })} aria-current={q.view === "calendar" ? "true" : undefined} data-view="calendar" data-xpl-soft="">{kw.cal.cal}</a>
                    </div>
                  )}
                  {q.view === "calendar"
                    ? <XpCalendar {...rows} sessions={listed} empty={S(c.steps.noDates)} labels={{ prev: kw.cal.prev, next: kw.cal.next, booked: words.held.booked, today: words.day.today }} />
                    : <XpList {...rows} sessions={listed} empty={S(c.steps.noDates)} titles={{ featured: tx("Featured", "مميّزة"), upcoming: tx("Upcoming", "المواعيد القادمة") }} />}
                </div>
                <XpPane xp={xp} session={pane} />
              </div>
            )}

            </>)}

            <div className="xpl-after">
              {learn && <LearnTeaser locale={locale} t={learn} place="experiences" />}
              {good.length > 0 && (
                <section className="xpl-good" aria-labelledby="xpl-good-h">
                  <h2 id="xpl-good-h">{S(c.good.title)}</h2>
                  <div className="xpl-good-items">
                    {good.map((g, i) => <div key={i}><strong>{S(g.title)}</strong>{S(g.text) && <p>{S(g.text)}</p>}</div>)}
                  </div>
                </section>
              )}
              {whatsapp && (
                <a className="xpl-private" href={whatsapp} target="_blank" rel="noopener noreferrer">
                  <span>{general.privateText}</span>
                  <span className="xpl-private-go">{tx("WhatsApp", "واتساب")}<ArrowIcon size={15} /></span>
                </a>
              )}
            </div>
          </div>
        </XpListNav>
        {/* a place from the waitlist, and what changed on a ride the rider is on (2026-12-25) */}
        {xp.viewer.signedIn && <BookingNews locale={locale} />}
      </div>
    </PageShell>
  );
}
