import type { ReactNode } from "react";
import { Sar } from "@/components/booking/Sar";
import { T as TICKET } from "@/components/booking/tickets.text";
import { Ic } from "@/components/experiences/BookIcons";
import { KindIcon } from "@/components/experiences/KindArt";
import MerchPop from "@/components/merch/MerchPop";
import { merchPopWords } from "@/components/merch/Merch.words";
import SurveyHome, { surveyFeatured } from "@/components/survey/SurveyHome";
import BuBib from "@/components/rm10k/BuBib";
import BuildUpHome from "@/components/rm10k/BuildUpHome";
import T100Home from "@/components/t100/T100Home";
import { newRouteWords } from "@/components/experiences/NewRoute.words";
import { serverL, serverLocalize } from "@/i18n/dicts";
import { intlOf, isRtl } from "@/i18n/locales";
import { fill } from "@/i18n/tx";
import { Link } from "@/i18n/navigation";
import { hasKindArt } from "@/lib/kind-theme";
import { MERCH_PATH, lookText, type MerchLook } from "@/lib/merch";
import { buBibOn, buHomeDate, isBu } from "@/lib/rm10k";
import type { SurveyHomeData } from "@/lib/survey";
import type { T100HomeData, T100Mine } from "@/lib/t100";
import { seasonNow } from "@/lib/season";
import { xpBookHref } from "@/lib/xp-list";
import { againBikes, type XpAgain } from "@/lib/xp/again";
import { xpCircuit, xpCircuitCard, xpNextAfter } from "@/lib/xp/home";
import { xpShortDay } from "@/lib/xp/kind-view";
import { xpKindFor } from "@/lib/xp/kinds";
import type { XpPage } from "@/lib/xp/load";
import { xpTime, xpWithOff, type XpSession } from "@/lib/xp/session";
import { HX_MEM, type XpWeekly } from "@/lib/xp/weekly";
import { xpWhen } from "@/lib/xp/when";
import "@/components/experiences/experiences.css";
import "@/components/xp/book-styles";
import "./xp-home.css";
import StatusWord from "./StatusWord";
import { xpAppHomeWords, xpGreeting } from "./XpAppHome.words";
import { xpHomeMoreWords } from "./XpHomeMore.words";
import { xpKindWords } from "./XpKind.words";
import { xpListWords } from "./XpList.words";
import { weeklyLine } from "./weekly-line";
import { xpWords } from "./xp.words";

// /experiences drawn as the booking app's Home (the owner, 2026-12-20: "i want the experiences page on
// micromobility.sa/experiences to look exactly like experiences.micromobility.sa"; their pick L-B, the app as it is, in
// the site's header and footer). Top to bottom, as app.src.html renderLandingAvail draws a signed-in rider's Home:
//   the greeting by the hour and the first name (_lqGreetHtml), or "Experiences" before sign-in;
//   (in Ramadan and on Eid, that season's greeting: lib/season.ts);
//   the rider's own next booking, whatever its day (_todayCardHtml), then the circuit's card on the day of a night they hold
//     no place on, and every day for an account that never booked (the owner, 2026-12-25; lib/xp/home.ts);
//   a survey still to answer (_svyLandHtml; SurveyHome), then, for a member, the Riyadh Marathon Build Up Race while it is
//     featured (_buLandHtml; BuildUpHome), then the Saudi Arabia T100 countdown while staff have it on (_t1LandHtml; the
//     site's own T100Home, already the app's card);
//   Open Sports Day as its own large card (_osdHeroHtml), here for anyone outside the community and first in the first
//     column for a member: its next night and Book; a full night says Waitlist or Fully booked and offers the next night with
//     places too, by its day; a first night that went well is offered again as it was (lib/xp/again.ts). In Ramadan it steps
//     aside while no night can be booked;
//   Coming up: the next three dates this visitor can book now, not one they hold nor one the card above names (_hxUpHtml);
//   Experiences: one row per kind in its own theme, soonest first, a kind whose dates are all the members' shown to
//     anyone else with the lock and no date, a member's own next session leading, and a weekly ride kept in its place, last, in a week without a date (_hxRows, _hxRowsHtml, _hxWk);
//   For you: the MMC x KAUST collection and the featured survey, side by side in a row that scrolls (hx-fy).
// Two columns on a computer (Coming up beside Experiences, 5fr / 7fr), as the app. The site's own parts follow under
// it (XpListPage: Learn to ride, Good to know, a group's own session), as the owner asked. The app's tab bar is not
// drawn: the site has its header, and the owner allows no bar at the foot but the booking steps' Continue.

export type XpAppExtras = {
  /** The signed-in visitor's first name, or "" (signed in, no name) or null (signed out: the title is "Experiences"). */
  firstName: string | null;
  t100: T100HomeData | null;
  /** A rider registered for the T100: My race and the next date to train at (lib/t100-server.ts). */
  t100Mine?: T100Mine | null;
  t100Href: string | null;
  merch: { who: string | null; look: MerchLook } | null;
  survey: SurveyHomeData | null;
  /** The rider's first circuit night, offered again as it was (lib/xp/again-server.ts), or null. */
  again?: XpAgain | null;
};

const open = (s: XpSession) => s.bookable && (s.status === "open" || s.status === "few") && !s.held;
const kindHref = (s: XpSession) => s.href.replace(/\/[^/]+$/, "");

type Row = { kind: string; s: XpSession | null; lock: boolean; lead: boolean; name: string; href: string; wk?: XpWeekly };

/** The rows of Experiences (the app's _hxRows): every kind but the circuit, which has a card of its own, and the T100 race,
 *  then the weekly rides that have no date this week. */
export function xpAppRows(sessions: readonly XpSession[], member: boolean, names: Record<string, string>, weekly: readonly XpWeekly[] = []): Row[] {
  const by = new Map<string, XpSession[]>();
  for (const s of sessions) {
    if (s.kind === "jcc" || s.kind === "t100r") continue;
    if (!member && HX_MEM.has(s.kind)) continue;
    by.set(s.kind, [...(by.get(s.kind) ?? []), s]);
  }
  const rows: Row[] = [];
  for (const [kind, l] of by) {
    const free = l.find((s) => !s.members);
    const lock = !member && !free;
    const s = member ? l[0] : (free ?? l[0]);
    const one = new Set(l.map((x) => x.name)).size === 1;
    // a locked row, or a member's, opens the kind's own page (its dates, its gate); anyone else's opens its date
    rows.push({ kind, s, lock, lead: false, name: one ? l[0].name : names[kind] || l[0].name, href: lock || member ? kindHref(s) : s.href });
  }
  for (const wk of weekly) {
    if (by.has(wk.kind) || !names[wk.kind] || (!member && HX_MEM.has(wk.kind))) continue;
    rows.push({ kind: wk.kind, s: null, lock: !member && wk.members, lead: false, name: names[wk.kind], href: `/experiences/${xpKindFor(wk.kind).slug}`, wk });
  }
  const dated = (r: Row) => !!r.s && !r.lock;
  const at = (r: Row) => `${r.s?.date ?? ""}${r.s?.start ?? ""}`;
  rows.sort((a, b) => (dated(a) ? 0 : 1) - (dated(b) ? 0 : 1) || (dated(a) ? at(a).localeCompare(at(b)) : 0));
  if (member) {
    // the app's `mine`: a member's next members-only session leads, held or not (_moMark: never Victory Lap, the KAUST
    // Triathlon, the T100 race or the farm)
    const i = rows.findIndex((r) => !!r.s && r.s.members && r.s.kind !== "vlap" && r.s.kind !== "ktri" && r.s.kind !== "t100r" && r.s.kind !== "farm");
    if (i >= 0) { const [r] = rows.splice(i, 1); rows.unshift({ ...r, lead: true }); }
  }
  return rows;
}

/** Coming up (the app's _hxUpHtml): the next three dates this visitor can book now, of the circuit and of the rows not
 *  locked, never a members' date to anyone else, nor a date held, nor `but` (the dates the circuit's card names). */
export function xpAppUp(sessions: readonly XpSession[], rows: readonly Row[], member: boolean, but: readonly (XpSession | null)[]): XpSession[] {
  const ks = new Set(rows.filter((r) => !r.lock).map((r) => r.kind));
  return sessions.filter((s) => open(s) && !but.some((b) => b?.id === s.id) && s.kind !== "t100r" && (s.kind === "jcc" || ks.has(s.kind)) && (member || !s.members)).slice(0, 3);
}

function dayBlock(date: string, locale: string): { wd: string; dn: string } {
  const d = new Date(`${date}T12:00:00Z`), f = (o: Intl.DateTimeFormatOptions) => { try { return new Intl.DateTimeFormat(locale === "en" ? "en-US" : intlOf(locale), { ...o, timeZone: "UTC" }).format(d); } catch { return ""; } };
  return { wd: f({ weekday: "short" }), dn: f({ day: "numeric" }) || date.slice(8) };
}

const Info = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.6v.2" /></svg>
);

export default function XpAppHome({ xp, extras, title }: { xp: XpPage; extras: XpAppExtras; title: ReactNode }) {
  const { locale, viewer, today, sessions } = xp;
  const w = xpAppHomeWords(locale), words = xpWords(locale), own = xpListWords(locale);
  const member = viewer.member;
  const m = xpHomeMoreWords(locale), kw = xpKindWords(locale), rtl = isRtl(locale), tx = serverL(locale);
  // the circuit's next night the rider holds no place on, full or not (`nt`), and the next one with places (`nx`)
  const circuit = xpCircuit(sessions), { nt, nx } = circuit;
  const heroS = nt ?? sessions.find((s) => s.kind === "jcc") ?? null;
  const season = seasonNow(xp.season, today);
  const card = xpCircuitCard(circuit, { today, season: xp.season, never: viewer.signedIn && xp.mine?.length === 0 });
  // The Riyadh Marathon Build Up Race's own large card, under the survey and above the T100 countdown (the booking app's
  // _buLandHtml; the user, 2026-12-24: "feature the build up race under the survey"). Its date is said there alone: it
  // leaves Coming up and the Experiences rows, as Open Sports Day's and the T100 race's do for their cards.
  const bu = buHomeDate(sessions, member);
  const listed = bu ? sessions.filter((s) => s.id !== bu.id) : sessions;
  const rows = xpAppRows(listed, member, xp.names, bu ? xp.weekly.filter((x) => x.kind !== bu.kind) : xp.weekly);
  const up = xpAppUp(listed, rows, member, [nt, nx]);
  // the dates called off stand among them in their place until they were to start, and the circuit's too, which has its own card
  const last = [nt, ...up].reduce((d, s) => (s && s.date > d ? s.date : d), "");
  const off = (xp.off ?? []).filter((s) => (member || !HX_MEM.has(s.kind)) && s.date <= (last || s.date));
  const next = xpWithOff(up, off);
  const mine = xp.own;
  // the race's place says where and when its bib and kit are collected, until that closes (the user, 2026-12-25; the booking
  // app's .land-today-bib)
  const bib = isBu(mine) && buBibOn(xp.nowMs) ? serverLocalize(TICKET, locale) : null;
  const greet = extras.firstName === null ? null : xpGreeting(w, extras.firstName, xp.nowMs, season === "ramadan" ? m.ram : season ? m.eid : null);
  // the price as the app's card says it: "from ⃁ 57.50" where the bike type changes it, the amount alone otherwise, Free
  const price = (s: XpSession): ReactNode => {
    if (s.free) return words.free;
    if (s.priceFrom == null) return null;
    const [before, after = ""] = (s.from ? words.price.from : "{0}").split("{0}");
    return <>{before}<Sar n={s.priceFrom} word={words.sar} />{after}</>;
  };
  const svyTop = surveyFeatured(extras.survey); // a survey still to answer: first on the page, above the T100 countdown (2026-12-24)
  const fy = !!(extras.merch?.look.show.home_card || (extras.survey && !svyTop));

  // Open Sports Day's own card. A full night says so in words: its waitlist where it has one, and the next night with places
  // by its day. A first night that went well is offered again with its riders and bikes (Ride again).
  const again = extras.again && nt && nt === nx && extras.again.id === nt.id ? extras.again : null;
  const typeName: Record<string, string> = { Road: tx("Road", "طريق"), Hybrid: tx("Hybrid", "هجين"), Mountain: tx("Mountain", "جبلي"), "Road Carbon": tx("Road Carbon", "طريق (كربون)"), Kids: tx("Kids", "أطفال"), Gravel: tx("Gravel", "حصى") };
  const full = !!nt && nt.status === "full", wl = !!nt && nt.status === "waitlist";
  const goes: { k: string; s: XpSession; label: string; href: string }[] = !nt ? [] : [
    ...(full ? [] : [{ k: "go", s: nt, label: wl ? kw.joinWl : words.book, href: again ? `${nt.bookHref}?again=1` : xpBookHref(nt) }]),
    ...(nx && nx !== nt ? [{ k: "nx", s: nx, label: fill(m.bookOn, xpShortDay(nx.date, locale, today)), href: xpBookHref(nx) }] : []),
  ];
  const hero = card.on && heroS && (
    <div className={`xh-hero-w ev-jcc${goes.length ? " has-go" : ""}`} data-card="circuit">
      <a className="xh-hero ev-jcc" href={kindHref(heroS)} data-session={heroS.id}>
        {hasKindArt("jcc") && <span className="k-art" aria-hidden="true" />}
        <span className="xh-hero-t">{again ? m.again : heroS.name}</span>
        <span className="xh-hero-s">
          <span><bdi>{xpWhen(heroS, locale, today, words.day)}</bdi>{nt && nt === nx && price(nt) && <> · <bdi>{price(nt)}</bdi></>}</span>
          {(full || wl) && <span className="xh-hero-st">{full ? words.status.full : words.status.waitlist}</span>}
        </span>
        {again && <span className="xh-hero-ag"><KindIcon kind="jcc" size={16} /><bdi>{fill(m.asLast, againBikes(again.riders, (k) => typeName[k] ?? k, rtl))}</bdi></span>}
        {/* the buttons' room, whatever their words wrap to: they lie over the card, which is one link itself */}
        {goes.length > 0 && <span className="xh-hero-gos ghost" aria-hidden="true">{goes.map((g) => <span key={g.k} className="xh-hero-gh">{g.label}</span>)}</span>}
      </a>
      {goes.length > 0 && (
        <div className="xh-hero-gos">
          {goes.map((g) => <a key={g.k} className={`xh-hero-go${g.k === "nx" && goes.length > 1 ? " g2" : ""}`} data-go={g.k} href={g.href} aria-label={`${g.label} · ${heroS.name} · ${xpWhen(g.s, locale, today, words.day)}`}>{g.label}</a>)}
        </div>
      )}
      <a className="xh-i" href={`${kindHref(heroS)}#about`} aria-label={`${w.details} · ${heroS.name}`}><Info /></a>
    </div>
  );
  const heroA = member && !card.up ? hero : null; // a member's stands first in the first column
  const hasA = !!heroA || next.length > 0;
  const colA = (
    <>
      {heroA}
      {next.length > 0 && (
        <>
          <h2 className="xh-h" id="xh-up-h">{w.up}</h2>
          <ul className="xh-up" aria-labelledby="xh-up-h">
            {next.map((s) => {
              if (s.status === "off") {
                const nf = xpNextAfter(sessions, s, today), day = dayBlock(s.date, locale);
                return (
                  <li key={s.id} className="xh-off">
                    <a className="xh-d" href={s.href} data-session={s.id}>
                      <span className="xh-d-day"><span>{day.wd}</span><b>{day.dn}</b></span>
                      <span className="xh-d-c">
                        <span className="xh-d-t">{s.name}</span>
                        <span className="xh-d-s"><bdi>{xpTime(s, locale)}</bdi><StatusWord s={s} words={words} />{s.why && <span>{words.why[s.why]}</span>}</span>
                      </span>
                    </a>
                    {nf && <a className="xh-off-go" href={nf.href}>{fill(m.bookOn, xpShortDay(nf.date, locale, today))}</a>}
                  </li>
                );
              }
              const { wd, dn } = dayBlock(s.date, locale);
              const sg = s.gender && s.gender !== "mixed" ? words.gender[s.gender] : "";
              return (
                <li key={s.id}>
                  <a className={`xh-d ev-${s.kind}`} href={s.href} data-session={s.id}>
                    <span className="xh-d-day"><span>{wd}</span><b>{dn}</b></span>
                    <span className="xh-d-c">
                      <span className="xh-d-t">{s.name}</span>
                      <span className="xh-d-s"><bdi>{xpTime(s, locale)}</bdi>{s.newRoute && <span className="nr-mark">{newRouteWords(locale).mark}</span>}{sg && <span className="xh-chip">{sg}</span>}</span>
                    </span>
                    <span className="xh-d-k"><KindIcon kind={s.kind} size={18} /></span>
                  </a>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );

  return (
    <div className="xh">
      {greet ? <h1 className="xh-greet"><bdi>{greet}</bdi></h1> : <h1 className="xh-greet">{title}</h1>}
      {mine && (
        <Link className="xh-next" href="/bookings" data-session={mine.id}>
          <span className="xh-next-k">{own.yourNext}{mine.held !== "booked" && <> · {words.held[mine.held]}</>}</span>
          <span className="xh-next-t"><bdi>{mine.name}</bdi></span>
          <span className="xh-next-m"><bdi>{xpWhen(mine, locale, today, words.day)}</bdi>{mine.place && <> · <bdi>{mine.place}</bdi></>}</span>
          {bib && <span className="bu-bib xh-next-bib"><BuBib label={bib.buKitLabel} txt={bib.buKitTxt} today={today} day={words.day} /></span>}
        </Link>
      )}
      {card.up && hero}
      {extras.survey && svyTop && <div className="xh-svy"><SurveyHome locale={locale} data={extras.survey} /></div>}
      {bu && (
        <div className="xh-bu">
          <BuildUpHome locale={locale} s={bu} today={today} />
          <a className="xh-i ev-rm10k" href={`${kindHref(bu)}#about`} aria-label={`${w.details} · ${bu.name}`}><Info /></a>
        </div>
      )}
      {extras.t100 && <div className="xh-t1"><T100Home locale={locale} data={extras.t100} href={extras.t100Href} mine={extras.t100Mine} /></div>}
      {!member && !card.up && hero}
      <div className={`xh-cols${hasA && rows.length ? "" : " one"}`}>
        {hasA && <div className="xh-a">{colA}</div>}
        {rows.length > 0 && (
          <div className="xh-b">
            <h2 className="xh-h" id="xh-xp-h">{w.xp}</h2>
            <ul className="xh-xs" aria-labelledby="xh-xp-h">
              {rows.map((r) => (
                <li key={r.kind} className="xh-xw">
                  <a className={`xh-x ev-${r.kind}${r.lock ? " lock" : ""}${r.lead ? " lead" : ""}`} href={r.href} data-kind={r.kind}>
                    {hasKindArt(r.kind) && <span className="k-art" aria-hidden="true" />}
                    <span className="xh-x-c">
                      <span className="xh-x-t">{r.name}</span>
                      {!r.lock || r.s?.members || r.wk?.members ? (
                        <span className="xh-x-s">
                          {!r.lock && <bdi>{r.s ? xpWhen(r.s, locale, today, words.day) : r.wk ? weeklyLine(r.wk, locale, today, xp.season) : ""}</bdi>}
                          {r.s?.newRoute && <span className="nr-mark">{newRouteWords(locale).mark}</span>}
                          {(r.s ?? r.wk)?.members && r.kind !== "fri" && <span className="xh-mo"><Ic name="lock" size={13} />{words.members}</span>}
                        </span>
                      ) : null}
                    </span>
                  </a>
                  {(r.s || r.wk) && <a className={`xh-i ev-${r.kind}${r.lock ? " lock" : ""}`} href={`${r.s ? kindHref(r.s) : r.href}#about`} aria-label={`${w.details} · ${r.name}`}><Info /></a>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {extras.merch?.look.show.popup && <MerchPop locale={locale} who={extras.merch.who} look={extras.merch.look} words={merchPopWords(locale)} />}
      {fy && (
        <section className="xh-fy" aria-labelledby="xh-fy-h">
          <h2 className="xh-h" id="xh-fy-h">{w.fy}</h2>
          <div className="xh-fy-row" tabIndex={0} role="group" aria-labelledby="xh-fy-h">
            {extras.merch?.look.show.home_card && (
              // the app's own card for the collection (_mchCardHtml): the T-shirt on white, its words, the arrow
              <a className="xh-mch" href={MERCH_PATH} data-merch-card="">
                <span className="xh-mch-pic"><img src="/site/merch/tee-black-back-card.webp" alt="" width={72} height={72} decoding="async" /></span>
                <span className="xh-mch-copy">
                  <span className="xh-mch-kick">{lookText(extras.merch.look.text.badge, locale) ?? w.mchKick}</span>
                  <span className="xh-mch-title">{lookText(extras.merch.look.text.card_title, locale) ? <bdi>{lookText(extras.merch.look.text.card_title, locale)}</bdi> : <bdi dir="ltr">MMC x KAUST</bdi>}</span>
                  <span className="xh-mch-meta">{lookText(extras.merch.look.text.card_text, locale) ?? w.mchMeta}</span>
                </span>
                <svg className="xh-mch-go" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M9 5l7 7-7 7" /></svg>
              </a>
            )}
            {extras.survey && !svyTop && <SurveyHome locale={locale} data={extras.survey} />}
          </div>
        </section>
      )}
    </div>
  );
}
