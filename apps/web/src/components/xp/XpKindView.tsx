import type { CSSProperties } from "react";
import { KindIcon, SatRoute, type RouteWords } from "@/components/experiences/KindArt";
import { BackIcon } from "@/components/site/Icons";
import { fill } from "@/i18n/tx";
import { isRtl } from "@/i18n/locales";
import { localHref } from "@/lib/links";
import { fmtClock } from "@/lib/tickets";
import type { XpGeneral, XpKindFacts } from "@/lib/xp/facts";
import type { XpQuote } from "@/lib/xp/kind-proof";
import { xpDuration, xpRides, xpWhen, xpWho } from "@/lib/xp/kind-view";
import { xpFill, type XpResolved, type XpSession, type XpWeather } from "@/lib/xp/session";
import Price from "./Price";
import XpDates from "./XpDates";
import XpFacts, { type XpFact } from "./XpFacts";
import XpFaq from "./XpFaq";
import XpKindCal from "./XpKindCal";
import XpkIcon from "./XpKindIcons";
import XpKindPhotos from "./XpKindPhotos";
import XpMeet from "./XpMeet";
import XpProof, { XpQuotes } from "./XpProof";
import XpSteps from "./XpSteps";
import type { XpKindWords } from "./XpKind.words";
import type { XpWords } from "./xp.words";
import "./XpKind.css";

// A kind's page as it is drawn (the owner's picks XD01-C, XD02-A, XD03-B, XD04-B, 2026-12-01), from what
// components/xp/XpKind.tsx read for it: nothing here reads anything, so it can be drawn in a test. Facts first, in
// this order: the kind's photos (or its drawn cover), the line a dead address says, the title and its one line, the
// proof line, the weather at the start (a date's own page), the facts as labelled rows (When, Gathering, Bike
// collection, How long, Where, Price, Who, Host); then the dates card; what is included and what to bring; the meeting
// point; the route; the cancel and pay rows; the About paragraph; "What you'll do"; the questions; riders' words; the
// dates card once more; the kind's calendar and the way back to every experience. Every fact is a labelled row and an
// empty one is left out; no sentence sits under another thing; no number of people or places is said anywhere.
// Two columns from 900 px, the dates card in view at the side (XpKind.css); one column on a phone and inside the
// list's pane (`inPane`), where the dates card follows the facts.

export type XpKindExtra = {
  general: XpGeneral;
  /** Riyadh's day. */
  today: string;
  viewer: { member: boolean; petromin: boolean; signedIn: boolean };
  /** Where a kind the booking app still books is booked, for one date. */
  handoff: (s: XpSession) => string;
  /** Who the date is for, where its kind has its own words for it; else the page says it from the record. */
  who?: string;
  /** The kind's own average (XF10), null while too few have rated. */
  rating: number | null;
  quotes: readonly XpQuote[];
  /** The forecast at the picked date's start (XF16), or null. */
  weather: XpWeather | null;
  /** The Saturday ride's two routes' words, on a Saturday ride alone. */
  satRoute: RouteWords | null;
  /** The kind's calendar feed on this site (/api/xp/cal/<kind>), or null for a kind that has none. */
  calHref: string | null;
  /** The kind's own facts, as labelled rows (a triathlon's races and entry fees, a run's distance): the booking app's
   *  Details say the same (_infoFacts). */
  own?: readonly { k: string; label: string; value: string }[];
};

export type XpKindViewProps = {
  at: XpResolved;
  name: string;
  facts: XpKindFacts;
  locale: string;
  words: XpWords;
  kw: XpKindWords;
  x: XpKindExtra;
  inPane?: boolean;
};

export default function XpKindView({ at, name, facts, locale, words, kw, x, inPane = false }: XpKindViewProps) {
  const picked = at.session;
  // the date the facts are read from: the picked one; on the kind's own address its next date, never marked as picked
  const src = picked ?? at.next ?? at.dates[0] ?? null;
  const rides = xpRides(at.kind.kind);
  const H = inPane ? "h2" : "h1";
  const clock = (v: string | null | undefined) => (v ? <bdi>{fmtClock(v, locale)}</bdi> : null);
  const when = xpWhen({ picked, dates: at.dates, next: at.next, locale, today: x.today, every: kw.every });
  const priced = !!src && (src.free || src.priceFrom != null);

  const top: XpFact[] = [
    { k: "when", label: kw.when, value: when ? <bdi>{when}</bdi> : null },
    { k: "gathering", label: kw.gathering, value: clock(src?.gather) },
    { k: "collect", label: kw.collect, value: clock(src?.collect) },
    { k: "howLong", label: kw.howLong, value: xpDuration(src?.minutes ?? facts.minutes, kw) },
    { k: "where", label: kw.where, value: src?.place?.name || facts.placeName },
    { k: "price", label: kw.price, value: priced ? <Price s={src} words={words} /> : null },
    { k: "who", label: kw.who, value: src ? x.who || xpWho(src, { everyone: kw.everyone, members: words.members, gender: words.gender }) : null },
    { k: "host", label: kw.host, value: src?.host || facts.host },
  ];
  const more: XpFact[] = [
    { k: "included", label: kw.included, value: facts.included },
    { k: "bring", label: kw.bring, value: facts.bring },
  ];
  // the cancel rule and where to pay are this site's own booking's: said for the kinds booked here, the pay row only
  // where a price is said (a free session has nothing to pay)
  const terms: XpFact[] = at.kind.here ? [
    { k: "cancel", label: kw.cancel, value: x.general.cancelRow },
    { k: "pay", label: kw.pay, value: src?.priceFrom != null && !src.free ? x.general.payRow : "" },
  ] : [];
  // the About's {start} and friends are a date's times: with no date to read them from, a text that needs them is left out
  const about = facts.about && (src || !/\{(?:gather|start|end|collect)\}/.test(facts.about)) ? xpFill(facts.about, src ?? { start: null, end: null }, locale) : "";
  const dates = (again: boolean) => (
    <XpDates dates={at.dates} picked={picked} locale={locale} words={words} kw={kw} kind={at.kind} viewer={x.viewer} today={x.today} handoff={x.handoff} next={at.next} again={again} />
  );
  const place = src?.place?.name ? src.place : facts.placeName ? { name: facts.placeName, map: null, pin: facts.pin || null } : undefined;

  return (
    <article className={`xpk xp-kind-page${inPane ? " pane" : ""}`} data-kind={at.kind.kind} style={{ "--xpk-c": at.kind.color } as CSSProperties}>
      <div className="xpk-main">
        {facts.photos.length > 0
          ? <XpKindPhotos photos={facts.photos} words={{ photos: kw.photos, photoOf: kw.photoOf, prev: kw.prevPhoto, next: kw.nextPhoto }} />
          : <div className="xpk-cover" aria-hidden="true"><span className="xpk-cover-big"><KindIcon kind={at.kind.kind} size={132} /></span><span className="xpk-cover-mk"><KindIcon kind={at.kind.kind} size={28} /></span></div>}
        {at.gone && <p className="xpk-gone" data-gone="1">{words.gone}</p>}
        <header className="xpk-head">
          <H className="xpk-title">{picked?.name ?? name}</H>
          {facts.pitch && <p className="xpk-pitch">{facts.pitch}</p>}
          <XpProof general={x.general} rating={x.rating} rides={rides} words={kw} />
          {picked && x.weather && picked.start && (
            // MET Norway's forecast, credited where the chip is, as its licence (CC BY 4.0) asks
            <p className="xpk-chips"><span className="xpk-chip" data-weather={x.weather.symbol || "1"} title={kw.wxCredit}><XpkIcon name="temp" size={15} /><bdi>{fill(kw.tempAt, x.weather.tempC, fmtClock(picked.start, locale))}</bdi></span><span className="xpk-wx-credit">{kw.wxCredit}</span></p>
          )}
        </header>
        <XpFacts rows={top} />
      </div>
      <aside className="xpk-side">{dates(false)}</aside>
      <div className="xpk-rest">
        <XpFacts rows={more} className="more" />
        {x.own && x.own.length > 0 && <XpFacts rows={x.own} className="more own" />}
        <XpMeet place={place} title={kw.meet} words={kw} />
        {(facts.route || x.satRoute) && (
          <section className="xpk-sec xpk-route">
            <h2 className="xpk-h">{kw.route}</h2>
            {facts.route && <p className="xpk-route-line"><XpkIcon name="route" size={18} /><bdi>{facts.route}</bdi></p>}
            {x.satRoute && <SatRoute w={x.satRoute} rtl={isRtl(locale)} />}
          </section>
        )}
        <XpFacts rows={terms} className="terms" />
        {(about || picked?.description) && (
          <section className="xpk-sec xpk-about">
            <h2 className="xpk-h">{kw.about}</h2>
            {picked?.description && <p>{picked.description}</p>}
            {about && <p>{about}</p>}
          </section>
        )}
        <XpSteps steps={facts.steps} title={kw.steps} />
        <XpFaq items={facts.faq} title={kw.faq} />
        <XpQuotes quotes={x.quotes} rides={rides} words={kw} />
        {dates(true)}
        {(x.calHref || !inPane) && (
          <p className="xpk-foot">
            {x.calHref && <XpKindCal path={x.calHref}><XpkIcon name="calPlus" size={17} />{kw.follow}</XpKindCal>}
            {!inPane && <a className="xpk-back" href={localHref("/experiences", locale)}><BackIcon size={16} />{kw.back}</a>}
          </p>
        )}
      </div>
    </article>
  );
}
