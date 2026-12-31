import { Suspense, type CSSProperties, type ReactNode } from "react";
import { T as BOOKING } from "@/components/experiences/Booking.text";
import { Ic } from "@/components/experiences/BookIcons";
import { SatRoute, type RouteWords } from "@/components/experiences/KindArt";
import NewRoute from "@/components/experiences/NewRoute";
import { newRouteWords } from "@/components/experiences/NewRoute.words";
import { remindWords } from "@/components/site/Remind.words";
import RemindBell from "@/components/site/RemindBell";
import { serverL, serverLocalize } from "@/i18n/dicts";
import { fill } from "@/i18n/tx";
import { isRtl } from "@/i18n/locales";
import { hasKindArt } from "@/lib/kind-theme";
import { localHref } from "@/lib/links";
import { membersOnlyDate } from "@/lib/event-info";
import { xpSteps } from "@/lib/booking-xp";
import { MDT_MAX, mdtOk } from "@/lib/booking-draft";
import { remindIcsHref, remindWhen } from "@/lib/open-remind";
import { dayPlus } from "@/lib/buildup-plan";
import { fmtClock, fmtDayNoYear } from "@/lib/tickets";
import type { XpFaq as Faq, XpGeneral, XpKindFacts } from "@/lib/xp/facts";
import type { NewRouteView } from "@/lib/new-route";
import { xpNextAfter, xpNextFree } from "@/lib/xp/home";
import type { XpQuote } from "@/lib/xp/kind-proof";
import { appliedWords } from "./Applied.words";
import { xpDateAct, xpDayHead, xpDayTile, xpDuration, xpRides, xpShortDay, xpWho } from "@/lib/xp/kind-view";
import { withMore } from "@/lib/xp/weather-answers";
import { stayDay, xpDayLabel, xpFill, xpTime, xpWithOff, type XpResolved, type XpSession, type XpWeather } from "@/lib/xp/session";
import { announceKind } from "@/lib/announce-ask";
import { withNext } from "@/lib/signup";
import { announceWords } from "./Announce.words";
import Price from "./Price";
import StatusWord from "./StatusWord";
import XpAnnounce from "./XpAnnounce";
import XpFacts, { type XpFact } from "./XpFacts";
import XpFaq from "./XpFaq";
import XpFoldOpen from "./XpFoldOpen";
import XpKindCal from "./XpKindCal";
import XpkIcon from "./XpKindIcons";
import XpKindPhotos from "./XpKindPhotos";
import XpMeet from "./XpMeet";
import type { TicketPlusWords } from "@/components/booking/TicketPlus.words";
import { bringTicks, placeView, placeWords, privacyTicks } from "@/components/booking/TicketPlusParts";
import PlacePop from "@/components/place/PlacePop";
import "@/components/place/place.css";
import { isNonBike } from "@/lib/bike-kinds";
import { bringList, type Place } from "@/lib/ticket-plus";
import type { BringKey } from "@/lib/ticket-plus-read";
import XpMoveIn from "./XpMoveIn";
import XpPick, { type XpPickItem } from "./XpPick";
import { xpPickWords } from "./XpPick.words";
import XpProof, { XpQuotes } from "./XpProof";
import XpStepHead from "./XpStepHead";
import XpSteps from "./XpSteps";
import { xpBookWords } from "./XpBook.words";
import { xpHomeMoreWords } from "./XpHomeMore.words";
import type { XpKindWords } from "./XpKind.words";
import type { XpWords } from "./xp.words";
import "./XpKind.css";
import "./xp-app.css";

// A kind's page, and the same page with one date picked, drawn as the booking app draws a kind once it is tapped (the
// owner's picks of 2026-12-20: E-B for this page, L-B "the app as it is" for the look). From the top: the way back to
// every experience; the kind's own card in its colours with its drawing (the app's osd-hero), its name, where it is and
// how riders rate it; a short card of facts (gathering, bike collection, how long, price, who, host, how it is paid);
// everything else - photos, the one line, what is included, the meeting point, the route, the cancel rule, the About,
// "What you'll do", the questions, riders' words, the kind's calendar - folded behind one disclosure; then the app's
// step one, "Choose your ride · Step 1 of 3", with the dates under their day as cards to pick and the app's Continue
// bar (XpPick.tsx). The steps that follow are the booking's own at /book (BookingFlow.tsx), counted on from this one.
// From what components/xp/XpKind.tsx read for it: nothing here reads anything, so it can be drawn in a test. Every
// fact is a labelled row and an empty one is left out; no number of people or places is said anywhere (XL06-B).
// One centred column at every width, as the app's own on a computer; inside the list's pane (`inPane`) the same
// column with no way back and an h2 for the name.

export type XpKindExtra = {
  general: XpGeneral;
  /** Riyadh's day. */
  today: string;
  viewer: { member: boolean; petromin: boolean; signedIn: boolean; applied?: string };
  /** The kind's dates called off, in their place among its dates until they were to start (lib/xp/session.ts xpOffListed). */
  off?: readonly XpSession[];
  /** The date the address names, when it is one of them. */
  offHere?: XpSession;
  /** Where a kind the booking app still books is booked, for one date. */
  handoff: (s: XpSession) => string;
  /** Who the date is for, where its kind has its own words for it; else the page says it from the record. */
  who?: string;
  /** The same for each of the kind's dates: the words of a members' date and of one open to everyone. */
  whoOf?: { members: string; open: string };
  /** The kind's own average (XF10), null while too few have rated. */
  rating: number | null;
  quotes: readonly XpQuote[];
  /** The forecast at the picked date's start (XF16), or null. */
  weather: XpWeather | null;
  /** The same, still being asked for: the chip follows the page, its room kept meanwhile. */
  weatherLate?: Promise<XpWeather | null>;
  /** The Saturday ride's two routes' words, on a Saturday ride alone. */
  satRoute: RouteWords | null;
  /** A line and three answers for a newcomer, said where staff wrote none (content/xp-answers.ts, 2026-12-25). */
  said?: { pitch: string; faq: readonly Faq[] } | null;
  /** The weather's questions staff have answered (lib/xp/weather-answers.ts), after the kind's own. */
  wxFaq?: readonly Faq[];
  /** The visitor has not finished a ride of this kind yet: the line stands under the name, not in the fold. */
  newcomer?: boolean;
  /** What a weekly ride says in a week without a date ("Every Saturday, 6 AM"). */
  weekly?: string;
  /** The new route of the date the page is about (lib/new-route-server.ts), when it can be told. */
  newRoute?: NewRouteView | null;
  /** The kind's calendar feed on this site (/api/xp/cal/<kind>), or null for a kind that has none. */
  calHref: string | null;
  /** Circuit nights are booked one at a time: paid online (lib/pay/several.ts). */
  oneByOne?: boolean;
  /** Since 2026-12-25 (the owner's picks 28, 50, 60): the places staff wrote up, what each kind's riders usually bring, and the
   *  words they are said with. */
  plus?: { w: TicketPlusWords; places: ReadonlyMap<string, Place>; usual: Readonly<Record<string, BringKey[]>> };
  /** The kind's own facts, as labelled rows (a triathlon's races and entry fees, a run's distance): the booking app's
   *  Details say the same (_infoFacts). */
  own?: readonly { k: string; label: string; value: string | readonly string[] }[];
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
  /** The dates the page's address names as ticked (?pick=). */
  pick?: readonly string[];
};

/** The same value for every date, or null when they differ (the app says a shared line once above the cards). */
function shared<T>(list: readonly XpSession[], f: (s: XpSession) => T): T | null {
  if (!list.length) return null;
  const k = JSON.stringify(f(list[0]));
  return list.every((s) => JSON.stringify(f(s)) === k) ? f(list[0]) : null;
}

export default function XpKindView({ at, name, facts, locale, words, kw, x, inPane = false, pick = [] }: XpKindViewProps) {
  const picked = at.session;
  // the date the facts are read from: the picked one; on the kind's own address its next date, never marked as picked
  const src = picked ?? at.next ?? at.dates[0] ?? null;
  const kind = at.kind.kind;
  const rides = xpRides(kind);
  const H = inPane ? "h2" : "h1";
  const rtl = isRtl(locale);
  const t = serverLocalize(BOOKING, locale);
  const tx = serverL(locale);
  const xw = xpBookWords(locale);
  const pw = xpPickWords(locale);
  const details = tx("Details", "التفاصيل");
  const clock = (v: string | null | undefined) => (v ? <bdi>{fmtClock(v, locale)}</bdi> : null);
  const priced = !!src && (src.free || src.priceFrom != null);
  const place = src?.place?.name ? src.place : facts.placeName ? { name: facts.placeName, map: null, pin: facts.pin || null } : undefined;
  const art = hasKindArt(kind);
  // what staff ticked for a date (or usually do for its kind), what they say of a men's or women's one, and the place they wrote up
  const P = x.plus;
  const bringOn = (s: XpSession | null) => { const b = P && s ? bringList({ kind, bikes: !isNonBike(kind, s.id), free: s.free, approval: !!s.approval, bring: s.bring }, P.usual, null, s.priceFrom != null) : null; return b && P ? { all: bringTicks(b.all, P.w), own: bringTicks(b.own, P.w) } : null; };
  const bring = bringOn(src);
  const richOf = (s: XpSession | null) => { const v = P && s?.placeId && s.place ? placeView(P.places.get(s.placeId), P.w, locale === "ar") : null; return v && P ? { p: v, w: placeWords(P.w, kw.close) } : null; };

  // the short block (E-B): what a rider needs before picking a date; the rest is folded below it
  const top: XpFact[] = [
    { k: "gathering", label: kw.gathering, value: clock(src?.gather) },
    { k: "collect", label: kw.collect, value: clock(src?.collect) },
    { k: "howLong", label: kw.howLong, value: xpDuration(src?.minutes ?? facts.minutes, kw) },
    { k: "price", label: kw.price, value: priced ? <Price s={src} words={words} /> : null },
    { k: "who", label: kw.who, value: src ? x.who || xpWho(src, { everyone: kw.everyone, members: words.members, gender: words.gender }) : null },
    { k: "host", label: kw.host, value: src?.host || facts.host },
    // where it is paid is this site's own booking's, said where a price is (a free session has nothing to pay)
    // (a Victory Lap date paid on its organiser's website says that instead: the owner's 2nd Edition, 2026-12-28)
    // (one paid by bank transfer is not paid at the booth either: it says nothing here, its ticket says how)
    { k: "pay", label: kw.pay, value: src?.pay ?? (at.kind.here && kind !== "vlap" && src?.priceFrom != null && !src.free ? x.general.payRow : "") },
  ];
  const more: XpFact[] = [
    { k: "included", label: kw.included, value: facts.included },
    { k: "bring", label: kw.bring, value: bring?.all && (src?.bring || !facts.bring.length) ? bring.all : facts.bring },
    { k: "bringOwn", label: P?.w.brOwnK ?? "", value: bring?.own ?? null },
    { k: "onDate", label: P?.w.ptLbl ?? "", value: P && picked ? privacyTicks(picked.privacy, picked.gender, P.w) : null },
  ];
  // the cancel rule is this site's own booking's: said for the kinds booked here, but the Saudi Arabia T100 and Victory Lap,
  // whose race is entered, paid and cancelled on its organiser's site
  const terms: XpFact[] = at.kind.here && kind !== "t100r" && kind !== "vlap" ? [{ k: "cancel", label: kw.cancel, value: x.general.cancelRow }] : [];
  // the About's {start} and friends are a date's times: with no date to read them from, a text that needs them is left out
  // a date with one time (a start, no gathering) says the kind's About for such a date when it has one (Victory Lap's)
  const nw = newRouteWords(locale),
    kindAbout = (s: XpSession | null) => (facts.aboutOne && s?.start && !s.gather ? facts.aboutOne : facts.about),
    aboutOf = (s: XpSession | null) => (s?.newRoute ? nw.body : kindAbout(s));
  const about = src?.newRoute ? xpFill(nw.body, src, locale) : kindAbout(src) && (src || !/\{(?:gather|start|end|collect)\}/.test(kindAbout(src))) ? xpFill(kindAbout(src), src ?? { start: null, end: null }, locale) : "";
  // a date on a new route names no usual turn: its own route's drawing, or nothing while it is held back
  const route = src?.newRoute ? "" : facts.route;
  const hasRoute = !!(route || x.satRoute || x.newRoute);
  const pitch = facts.pitch || x.said?.pitch || "", faq = withMore<Faq>(facts.faq.length ? facts.faq : x.said?.faq ?? [], x.wxFaq ?? []);
  // a trip's plan: each day under its number and, on a stay, its date
  const dayOf = (n: number) => { const d = src?.stay ? dayPlus(src.stay.in, n - 1) : ""; return d && src?.stay && d <= src.stay.out ? ` · ${stayDay(d, locale)}` : ""; };
  const days = (facts.days ?? []).map((d) => ({ name: `${fill(kw.day, d.n)}${dayOf(d.n)}`, text: d.text }));
  const lead = x.newcomer ? pitch : "";
  const hasAbout = !!(about || picked?.description);
  // the disclosure names what it holds (the owner's pick: "Meeting point, route and about"), in the page's own words
  const moreName = [place ? kw.meet : "", hasRoute ? kw.route : "", hasAbout ? kw.about : ""].filter(Boolean).join(" · ") || details;

  // ── step one: the app's "Choose your ride" ──
  // its steps by name: this one (the date), then the booking's at /book for this visitor (lib/booking-xp.ts xpSteps)
  const later = src ? xpSteps(src, !x.viewer.signedIn) : (["review"] as const);
  const steps = [rides ? t.stepRide : xw.session, ...later.map((s) => (s === "details" ? xw.details : s === "riders" ? (rides ? t.stepRiders : t.participants) : t.stepConfirm))];
  const one = at.dates.length === 1;
  const title = rides ? (one ? pw.one : t.rideTitle) : one ? pw.oneSess : pw.chooseSess;
  // a line every date shares is said once above the cards (the app's sess-meta-once); one that differs, on each card
  const sameCollect = shared(at.dates, (s) => s.collect ?? "");
  const sameGather = shared(at.dates, (s) => s.gather ?? "");
  const samePrice = shared(at.dates, (s) => [s.free, s.priceFrom ?? null, s.from, s.unit]) !== null;
  const meta: ReactNode[] = [];
  if (sameCollect) meta.push(<bdi key="c">{xw.collect} {fmtClock(sameCollect, locale)}</bdi>);
  else if (sameGather) meta.push(<bdi key="g">{kw.gathering} {fmtClock(sameGather, locale)}</bdi>);
  if (samePrice && at.dates[0] && (at.dates[0].free || at.dates[0].priceFrom != null)) meta.push(<Price key="p" s={at.dates[0]} words={words} />);
  // the picked date with no place to book: its kind's next date with places is pointed out (XF05)
  const pointTo = picked && at.next && !(picked.bookable && (picked.status === "open" || picked.status === "few")) ? at.next.id : null;
  const rem = remindWords(locale);
  const items: XpPickItem[] = xpWithOff(at.dates, x.off ?? []).map((s) => {
    const act = xpDateAct(s, at.kind, x.viewer, x.handoff);
    const go: XpPickItem["go"] = act.k === "book" ? (act.out ? { href: act.href, label: kw.register, out: true } : { href: act.href, label: t.cont })
      : act.k === "waitlist" ? { href: act.href, label: kw.joinWl }
      : act.k === "join" ? { href: localHref(act.href, locale), label: act.waits ? appliedWords(locale).see : kw.join }
      : undefined;
    // a Fully booked date names the next one with places, or its opening when none has any yet (2026-12-25)
    const none = act.k !== "book" && act.k !== "waitlist" && act.k !== "join" && act.k !== "remind" && !s.held && s.status === "full";
    const nf = s.status === "off" ? xpNextAfter(at.dates, s, x.today) : none ? xpNextFree(at.dates, s, x.viewer) : null, soon = none && !nf ? xpNextFree(at.dates, s, x.viewer, true) : null;
    const nfAct = nf ? xpDateAct(nf, at.kind, x.viewer, x.handoff) : null;
    const bell = (d: XpSession, at: number) => <RemindBell id={d.id} at={at} when={remindWhen(at, locale)} label={`${d.name} · ${fmtDayNoYear(d.date, locale, x.today)}`} href={remindIcsHref(d.id, locale)} signedIn={x.viewer.signedIn} words={rem} />;
    const head = xpDayHead(s.date, locale, x.today, words.day);
    const sg = kind === "jcc" && s.gender ? s.gender : null; // a night for one gender, or mixed, on its own row
    const sub = [
      sg && <span key="g0" className={`sg-chip sg-${sg}`}>{words.gender[sg]}</span>,
      s.id === pointTo && <span key="n" className="xa-tag">{kw.nextPlaces}</span>,
      s.newRoute && <span key="nr" className="nr-mark">{nw.mark}</span>,
      membersOnlyDate(s) && <span key="m" className="xa-tag members"><Ic name="lock" size={13} />{words.members}</span>,
      <StatusWord key="s" s={s} words={words} />,
      s.why && <span key="w">{words.why[s.why]}</span>,
      !sameCollect && s.collect && <bdi key="c">{xw.collect} {fmtClock(s.collect, locale)}</bdi>,
      !sameCollect && !sameGather && !s.collect && s.gather && <bdi key="g">{kw.gathering} {fmtClock(s.gather, locale)}</bdi>,
      !samePrice && s.status !== "off" && <Price key="p" s={s} words={words} />,
    ].filter(Boolean);
    const when = [fmtDayNoYear(s.date, locale, x.today), xpTime(s, locale)].filter(Boolean).join(" · ");
    const where = s.place?.name || facts.placeName, br = bringOn(s), pt = P ? privacyTicks(s.privacy, s.gender, P.w) : null, rich = richOf(s);
    return {
      id: s.id, day: s.date, near: head.near, dayRest: head.rest, ...(kind === "jcc" ? { tile: xpDayTile(s.date, locale) } : {}),
      time: xpTime(s, locale) || fmtDayNoYear(s.date, locale, x.today), barDay: xpDayLabel(s.date, locale, x.today, words.day),
      // the kind's drawing across the card with the date's name on it, as the app draws every themed kind but the
      // circuit, whose cards are time slots with its stripe along the foot
      band: art && kind !== "jcc" ? s.name : null,
      sub: sub.length ? <>{sub}</> : null,
      extra: act.k === "remind" ? bell(s, act.at)
        : nf && nfAct?.k === "book" ? <a className="xa-nf" href={nfAct.href}>{fill(xpHomeMoreWords(locale).bookOn, xpShortDay(nf.date, locale, x.today))}</a>
        : soon?.opensAt ? bell(soon, soon.opensAt) : undefined,
      go,
      info: {
        title: s.name,
        rows: [
          { k: "when", label: kw.when, value: <bdi>{when}</bdi> },
          ...(s.gather ? [{ k: "gathering", label: kw.gathering, value: clock(s.gather) }] : []),
          ...(s.collect ? [{ k: "collect", label: kw.collect, value: clock(s.collect) }] : []),
          ...(where ? [{ k: "where", label: kw.where, value: rich ? <PlacePop p={rich.p} w={rich.w} className="xa-dlg-place">{where}</PlacePop> : where }] : []),
          ...(s.free || s.priceFrom != null ? [{ k: "price", label: kw.price, value: <Price s={s} words={words} /> }] : []),
          ...(s.pay ? [{ k: "pay", label: kw.pay, value: s.pay }] : []),
          { k: "who", label: kw.who, value: (x.whoOf ? (s.members ? x.whoOf.members : x.whoOf.open) : x.who) || xpWho(s, { everyone: kw.everyone, members: words.members, gender: words.gender }) },
          ...(s.host ? [{ k: "host", label: kw.host, value: s.host }] : []),
          ...(pt && P ? [{ k: "onDate", label: P.w.ptLbl, value: pt }] : []),
          ...(br?.all && (s.bring || !facts.bring.length) ? [{ k: "bring", label: kw.bring, value: br.all }] : []),
          ...(br?.own && P ? [{ k: "bringOwn", label: P.w.brOwnK, value: br.own }] : []),
        ],
        text: s.description || (aboutOf(s) ? xpFill(aboutOf(s), s, locale) : "") || undefined,
      },
    };
  });
  const pickedId = picked && items.some((i) => i.id === picked.id && i.go) ? picked.id : null;
  // "Several dates" (the booking app's, circuit nights only): the dates this visitor could book now, booked here
  const mdtIds = kind === "jcc" && at.kind.here && !x.oneByOne ? at.dates.filter((s) => mdtOk(s) && items.some((i) => i.id === s.id && i.go && !i.go.out)).map((s) => s.id) : [];
  // MET Norway's forecast, credited where the chip is, as its licence (CC BY 4.0) asks
  const chip = (w: XpWeather | null) => picked && w && picked.start ? (
    <p className="xpk-chips"><span className="xpk-chip" data-weather={w.symbol || "1"} title={kw.wxCredit}><XpkIcon name="temp" size={15} /><bdi>{w.feelsC != null ? fill(kw.tempFeels, w.tempC, w.feelsC) : fill(kw.tempAt, w.tempC, fmtClock(picked.start, locale))}</bdi></span><span className="xpk-wx-credit">{kw.wxCredit}</span></p>
  ) : null;
  // a forecast still being asked for keeps the chip's room, with the chip's own words unseen in it so it wraps as the chip
  // will (the longer ones in the humid months); the room stays under the chip, and when the answer is that there is none, or
  // the facts below would move under a finger
  const humid = !!picked && picked.date.slice(5, 7) >= "04" && picked.date.slice(5, 7) <= "11";
  const room = picked?.start ? (
    <p className="xpk-chips" style={{ visibility: "hidden" }}><span className="xpk-chip"><XpkIcon name="temp" size={15} /><bdi>{humid ? fill(kw.tempFeels, 30, 38) : fill(kw.tempAt, 30, fmtClock(picked.start, locale))}</bdi></span><span className="xpk-wx-credit">{kw.wxCredit}</span></p>
  ) : null;

  return (
    <article className={`xpk xa xa-k ev-${kind} xp-kind-page${inPane ? " pane" : ""}`} data-kind={kind} style={{ "--xpk-c": at.kind.color } as CSSProperties}>
      {!inPane && <a className="xa-back xpk-back" href={localHref("/experiences", locale)}><Ic name="back" size={20} flip />{kw.back}</a>}
      {at.gone && <p className="xpk-gone" data-gone="1">{x.offHere ? [words.status.off, x.offHere.why ? words.why[x.offHere.why] : ""].filter(Boolean).join(" · ") : words.gone}</p>}
      <header className={`xa-hero${art ? " has-art" : ""}`}>
        {art && <span className="k-art xa-hero-art" aria-hidden="true" />}
        <H className="xpk-title xa-hero-t">{picked?.name ?? name}</H>
        {place?.name && <p className="xa-hero-s"><bdi>{place.name}</bdi></p>}
        <XpProof general={x.general} rating={x.rating} rides={rides} words={kw} />
      </header>
      {!inPane && <XpMoveIn />}
      {x.weatherLate
        ? <div className="xpk-wx">{room}<Suspense fallback={null}>{x.weatherLate.then(chip)}</Suspense></div>
        : chip(x.weather)}
      {lead && <p className="xpk-pitch xa-lead">{lead}</p>}
      <XpFacts rows={top} className="xa-facts" />

      <details className="xa-more" id="about">
        <summary><span>{moreName}</span><XpkIcon name="down" size={18} /></summary>
        <div className="xa-more-in xpk-rest">
          {pitch && !lead && <p className="xpk-pitch">{pitch}</p>}
          {facts.photos.length > 0 && <XpKindPhotos photos={facts.photos} words={{ photos: kw.photos, photoOf: kw.photoOf, prev: kw.prevPhoto, next: kw.nextPhoto }} />}
          <XpFacts rows={more} className="more" />
          {x.own && x.own.length > 0 && <XpFacts rows={x.own} className="more own" />}
          <XpMeet place={place} title={kw.meet} words={kw} rich={richOf(src)} />
          {hasRoute && (
            <section className="xpk-sec xpk-route">
              <h2 className="xpk-h">{kw.route}</h2>
              {route && <p className="xpk-route-line"><XpkIcon name="route" size={18} /><bdi>{route}</bdi></p>}
              {x.newRoute && <NewRoute v={x.newRoute} />}
              {x.satRoute && <SatRoute w={x.satRoute} rtl={rtl} />}
            </section>
          )}
          <XpFacts rows={terms} className="terms" />
          {hasAbout && (
            <section className="xpk-sec xpk-about">
              <h2 className="xpk-h">{kw.about}</h2>
              {picked?.description && <p>{picked.description}</p>}
              {about && <p>{about}</p>}
            </section>
          )}
          <XpSteps steps={facts.steps} days={days} title={kw.steps} />
          <XpFaq items={faq} title={kw.faq} />
          <XpQuotes quotes={x.quotes} rides={rides} words={kw} />
          {x.calHref && <p className="xpk-foot"><XpKindCal path={x.calHref}><XpkIcon name="calPlus" size={17} />{kw.follow}</XpKindCal></p>}
        </div>
        <XpFoldOpen />
      </details>

      {/* drawn as boxes of the article's own (display: contents), so the Continue bar floats over the whole page from its
          first screen and settles under the last date, as the app's does */}
      <div className="xa-step" data-card="top">
        <XpStepHead names={steps} at={0} of={t.stepOf} />
        <h2 className="xa-h1" id="xa-pick-h">{title}</h2>
        {items.length === 0
          ? <>
            <p className="xa-none">{x.weekly || kw.noDates}</p>
            {announceKind(kind) && <XpAnnounce kind={kind} words={announceWords(locale)} failed={rem.failed} {...(x.viewer.signedIn ? {} : { signIn: withNext("/account", `/experiences/${at.kind.slug}`, locale) })} />}
          </>
          : <>
            {meta.length > 0 && <p className="xa-meta">{meta.map((m, i) => <span key={i}>{i > 0 && " · "}{m}</span>)}</p>}
            <XpPick key={`${kind}:${pickedId ?? ""}`} items={items} picked={pickedId} kind={kind} labelledBy="xa-pick-h" rtl={rtl}
              words={{ cont: t.cont, details, close: kw.close, chooseDate: pw.chooseDate }}
              {...(mdtIds.length > 1 ? { multi: { ids: mdtIds, max: MDT_MAX, label: pw.several, on: mdtIds.filter((id) => pick.includes(id)), keep: !inPane } } : {})} />
          </>}
      </div>
    </article>
  );
}
