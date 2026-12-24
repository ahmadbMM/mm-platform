import type { ReactNode } from "react";
import { Sar } from "@/components/booking/Sar";
import { Ic } from "@/components/experiences/BookIcons";
import { KindIcon } from "@/components/experiences/KindArt";
import MerchPop from "@/components/merch/MerchPop";
import { merchPopWords } from "@/components/merch/Merch.words";
import SurveyHome, { surveyFeatured } from "@/components/survey/SurveyHome";
import T100Home from "@/components/t100/T100Home";
import { intlOf } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { hasKindArt } from "@/lib/kind-theme";
import { MERCH_PATH, lookText, type MerchLook } from "@/lib/merch";
import type { SurveyHomeData } from "@/lib/survey";
import type { T100HomeData } from "@/lib/t100";
import { fmtClock } from "@/lib/tickets";
import { xpBookHref, xpNextBooking } from "@/lib/xp-list";
import type { XpPage } from "@/lib/xp/load";
import { xpDayLabel, xpTime, type XpSession } from "@/lib/xp/session";
import "@/components/experiences/experiences.css";
import "@/components/experiences/booking-flow.css";
import "./xp-home.css";
import { xpAppHomeWords, xpGreeting } from "./XpAppHome.words";
import { xpListWords } from "./XpList.words";
import { xpWords } from "./xp.words";

// /experiences drawn as the booking app's Home (the owner, 2026-12-20: "i want the experiences page on
// micromobility.sa/experiences to look exactly like experiences.micromobility.sa"; their pick L-B, the app as it is, in
// the site's header and footer). Top to bottom, as app.src.html renderLandingAvail draws a signed-in rider's Home:
//   the greeting by the hour and the first name (_lqGreetHtml), or "Experiences" before sign-in;
//   the Saudi Arabia T100 countdown while staff have it on (_t1LandHtml; the site's own T100Home, already the app's card);
//   for anyone outside the community, Open Sports Day as its own large card with its next open date and Book
//     (_osdHeroHtml); a member instead gets their next booking and the next open ride (_todayCardHtml, _landNextHtml);
//   Coming up: the next three dates this visitor can book now, not one they hold nor the one the card above names (_hxUpHtml);
//   Experiences: one row per kind in its own theme, soonest first, a kind whose dates are all the members' shown to
//     anyone else with the lock and no date, a member's own next session leading (_hxRows, _hxRowsHtml);
//   For you: the MMC x KAUST collection and the featured survey, side by side in a row that scrolls (hx-fy).
// Two columns on a computer (Coming up beside Experiences, 5fr / 7fr), as the app. The site's own parts follow under
// it (XpListPage: Learn to ride, Good to know, a group's own session), as the owner asked. The app's tab bar is not
// drawn: the site has its header, and the owner allows no bar at the foot but the booking steps' Continue.

export type XpAppExtras = {
  /** The signed-in visitor's first name, or "" (signed in, no name) or null (signed out: the title is "Experiences"). */
  firstName: string | null;
  t100: T100HomeData | null;
  t100Href: string | null;
  merch: { who: string | null; look: MerchLook } | null;
  survey: SurveyHomeData | null;
};

/** The kinds only members are shown on Home (the app's HX_MEM): anyone else does not see their row. */
const HX_MEM = new Set(["farm", "paint", "wed"]);
const open = (s: XpSession) => s.bookable && (s.status === "open" || s.status === "few") && !s.held;
const kindHref = (s: XpSession) => s.href.replace(/\/[^/]+$/, "");

type Row = { kind: string; s: XpSession | null; lock: boolean; lead: boolean; name: string; href: string };

/** The rows of Experiences (the app's _hxRows): every kind but the circuit and the T100 race, then the circuit's row
 *  unless its own card leads the page. */
export function xpAppRows(sessions: readonly XpSession[], member: boolean, names: Record<string, string>, osd: boolean): Row[] {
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
  const jcc = sessions.find((s) => s.kind === "jcc") ?? null;
  if (!osd && jcc) rows.push({ kind: "jcc", s: jcc, lock: false, lead: false, name: jcc.name, href: kindHref(jcc) });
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
 *  locked, never a members' date to anyone else, nor a date held, nor `but` (the date the card above names). */
export function xpAppUp(sessions: readonly XpSession[], rows: readonly Row[], member: boolean, but: XpSession | null): XpSession[] {
  const ks = new Set(rows.filter((r) => !r.lock).map((r) => r.kind));
  return sessions.filter((s) => open(s) && s.id !== but?.id && s.kind !== "t100r" && (s.kind === "jcc" || ks.has(s.kind)) && (member || !s.members)).slice(0, 3);
}

/** A day and a start as the app says them on a card (_hxWhen): Today, Tomorrow, else "Tue 22 Dec"; then the start. */
function when(s: XpSession, locale: string, today: string, w: { today: string; tomorrow: string }): string {
  const near = xpDayLabel(s.date, locale, today, w);
  let day = near.split(" · ")[0];
  if (near === day || !(day === w.today || day === w.tomorrow)) {
    try { day = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${s.date}T12:00:00Z`)).replace(",", ""); } catch { day = s.date; }
  }
  return s.start ? `${day} · ${fmtClock(s.start, locale)}` : day;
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
  const osd = !member;
  // the next circuit date that can be booked now (the app's _hxNext), and the card's date when none can
  const nx = sessions.find((s) => s.kind === "jcc" && open(s)) ?? null;
  const heroS = nx ?? sessions.find((s) => s.kind === "jcc") ?? null;
  const rows = xpAppRows(sessions, member, xp.names, osd);
  const up = xpAppUp(sessions, rows, member, nx);
  const mine = member ? xpNextBooking(sessions) : null;
  const greet = extras.firstName === null ? null : xpGreeting(w, extras.firstName, xp.nowMs);
  // the price as the app's card says it: "from ⃁ 57.50" where the bike type changes it, the amount alone otherwise, Free
  const price = (s: XpSession): ReactNode => {
    if (s.free) return words.free;
    if (s.priceFrom == null) return null;
    const [before, after = ""] = (s.from ? words.price.from : "{0}").split("{0}");
    return <>{before}<Sar n={s.priceFrom} word={words.sar} />{after}</>;
  };
  // The Riyadh Marathon Build Up Race: its own large card under the survey and above the T100 countdown, for the members
  // (the date is theirs alone to see) while it is featured (the booking app's _buLandHtml; the user, 2026-12-24:
  // "feature the build up race under the survey").
  const bu = member ? (sessions.find((s) => s.kind === "rm10k" && s.featured) ?? null) : null;
  const svyTop = surveyFeatured(extras.survey); // a survey still to answer: first on the page, above the T100 countdown (2026-12-24)
  const fy = !!(extras.merch?.look.show.home_card || (extras.survey && !svyTop));

  const hasA = !!mine || (!osd && !!nx) || up.length > 0;
  const colA = (
    <>
      {mine && (
        <Link className="xh-next" href="/bookings" data-session={mine.id}>
          <span className="xh-next-k">{own.yourNext}</span>
          <span className="xh-next-t"><bdi>{mine.name}</bdi></span>
          <span className="xh-next-m"><bdi>{when(mine, locale, today, words.day)}</bdi></span>
        </Link>
      )}
      {!osd && nx && (
        <a className="xh-next" href={xpBookHref(nx)} data-session={nx.id}>
          <span className="xh-next-k">{w.nextRide}</span>
          <span className="xh-next-t"><bdi>{xpDayLabel(nx.date, locale, today, words.day)}</bdi></span>
          <span className="xh-next-m"><bdi>{xpTime(nx, locale)}</bdi>{price(nx) && <> · <bdi>{price(nx)}</bdi></>}</span>
        </a>
      )}
      {up.length > 0 && (
        <>
          <h2 className="xh-h" id="xh-up-h">{w.up}</h2>
          <ul className="xh-up" aria-labelledby="xh-up-h">
            {up.map((s) => {
              const { wd, dn } = dayBlock(s.date, locale);
              const sg = s.gender && s.gender !== "mixed" ? words.gender[s.gender] : "";
              return (
                <li key={s.id}>
                  <a className={`xh-d ev-${s.kind}`} href={s.href} data-session={s.id}>
                    <span className="xh-d-day"><span>{wd}</span><b>{dn}</b></span>
                    <span className="xh-d-c">
                      <span className="xh-d-t">{s.name}</span>
                      <span className="xh-d-s"><bdi>{xpTime(s, locale)}</bdi>{sg && <span className="xh-chip">{sg}</span>}</span>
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
      {extras.survey && svyTop && <div className="xh-svy"><SurveyHome locale={locale} data={extras.survey} /></div>}
      {bu && (
        <div className="xh-hero-w xh-bu ev-rm10k">
          <a className="xh-hero ev-rm10k" href={bu.href} data-session={bu.id}>
            {hasKindArt("rm10k") && <span className="k-art" aria-hidden="true" />}
            <span className="xh-mo"><Ic name="lock" size={13} />{words.members}</span>
            <span className="xh-hero-t">{bu.name}</span>
            <span className="xh-hero-s"><bdi>{when(bu, locale, today, words.day)}</bdi>{bu.place?.name && bu.place.name !== bu.name && <> · <bdi>{bu.place.name}</bdi></>}</span>
            <span className="xh-bu-go">{bu.held ? words.held[bu.held] : bu.status === "waitlist" ? words.status.waitlist : bu.status === "full" ? words.status.full : words.book}</span>
          </a>
        </div>
      )}
      {extras.t100 && <div className="xh-t1"><T100Home locale={locale} data={extras.t100} href={extras.t100Href} /></div>}
      {osd && heroS && (
        <div className={`xh-hero-w ev-jcc${nx ? " has-go" : ""}`}>
          <a className="xh-hero ev-jcc" href={kindHref(heroS)} data-session={heroS.id}>
            {hasKindArt("jcc") && <span className="k-art" aria-hidden="true" />}
            <span className="xh-hero-t">{heroS.name}</span>
            <span className="xh-hero-s"><bdi>{when(heroS, locale, today, words.day)}</bdi>{nx && price(nx) && <> · <bdi>{price(nx)}</bdi></>}</span>
          </a>
          {nx && <a className="xh-hero-go" href={xpBookHref(nx)} aria-label={`${words.book} · ${heroS.name} · ${when(nx, locale, today, words.day)}`}>{words.book}</a>}
          <a className="xh-i" href={`${kindHref(heroS)}#about`} aria-label={`${w.details} · ${heroS.name}`}><Info /></a>
        </div>
      )}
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
                      {(r.s && !r.lock) || r.s?.members ? (
                        <span className="xh-x-s">
                          {r.s && !r.lock && <bdi>{when(r.s, locale, today, words.day)}</bdi>}
                          {r.s?.members && r.kind !== "fri" && <span className="xh-mo"><Ic name="lock" size={13} />{words.members}</span>}
                        </span>
                      ) : null}
                    </span>
                  </a>
                  {r.s && <a className={`xh-i ev-${r.kind}`} href={`${kindHref(r.s)}#about`} aria-label={`${w.details} · ${r.name}`}><Info /></a>}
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
                <span className="xh-mch-pic"><img src="/site/merch/tee-black-back.webp" alt="" width={72} height={72} decoding="async" /></span>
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
