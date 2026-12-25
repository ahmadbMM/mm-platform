import { Ic } from "@/components/experiences/BookIcons";
import RemindBell from "@/components/site/RemindBell";
import { remindWords } from "@/components/site/Remind.words";
import { membersOnlyDate } from "@/lib/event-info";
import { remindIcsHref, remindWhen } from "@/lib/open-remind";
import { fmtDayNoYear } from "@/lib/tickets";
import { xpKindFor, type XpKind } from "@/lib/xp/kinds";
import { appliedWords } from "./Applied.words";
import { XP_DATES_CAP, xpDateAct, xpDatesOrder, xpShortDay } from "@/lib/xp/kind-view";
import { xpTime, type XpSession } from "@/lib/xp/session";
import Price from "./Price";
import StatusWord from "./StatusWord";
import XpkIcon from "./XpKindIcons";
import { xpKindWords, type XpKindWords } from "./XpKind.words";
import type { XpWords } from "./xp.words";
import Ltr from "@/components/site/Ltr";

// The dates card (the owner's picks XD03-B and XD01-C, 2026-12-01): the kind page's builder owns this file. A kind's
// next dates as rows, each with its day, its time, its status as a word (never a number: XL06-B), its price, and its
// own action at the row's end:
//   Book            a date that can be booked: to its booking address on this site; for a kind still handed to the
//                   booking app, to that date there, as today's page does; for the race a visitor enters on its own
//                   website, to that website in a new tab ("Go to registration");
//   Join waitlist   a full date with its waitlist open;
//   Join the Community   a Community members' date, to anyone who is not one, beside the Members mark (XG19): said
//                   here, on the first tap, never after three steps and a sign-in;
//   nothing         a date closed as fully booked, and a date not open yet: those say their word, and the one not open
//                   yet keeps the site's "Remind me" bell (components/site/RemindBell.tsx) while there is an opening to
//                   be reminded of.
// Five rows, then "Show all dates" unfolds the rest in place (the browser's own <details>: no script). The date the
// address names is listed first and marked - by a tick and the words "This date", not by colour alone; on the kind's
// own address no date is marked: one is never picked for the visitor. When the picked date has no place to book, the
// kind's next date with places says so (XF05). The card is drawn twice on a page: under the facts and once more at the
// page's end (`again`).

export type XpDatesProps = {
  dates: readonly XpSession[];
  /** The date the address names, when it names one. */
  picked?: XpSession | null;
  locale: string;
  words: XpWords;
  /** The page's own words; the page's language's when not given. */
  kw?: XpKindWords;
  /** The kind (whether this site books it); read from the first date when not given. */
  kind?: Pick<XpKind, "here">;
  /** Who is looking: nobody signed in when not given. */
  viewer?: { member: boolean; petromin: boolean; signedIn: boolean };
  /** Riyadh's day, so a date in another year says its year. */
  today?: string;
  /** Where a kind the booking app still books is booked, for one date. */
  handoff?: (s: XpSession) => string;
  /** The kind's next date with places, marked when the picked date has none to book (XF05). */
  next?: XpSession | null;
  /** The card's second showing, at the page's end. */
  again?: boolean;
};

const NOBODY = { member: false, petromin: false, signedIn: false };

export default function XpDates({ dates, picked = null, locale, words, kw = xpKindWords(locale), kind, viewer = NOBODY, today, handoff, next = null, again = false }: XpDatesProps) {
  const id = `xpk-dates-${again ? "end" : "top"}`;
  const k = kind ?? (dates[0] ? xpKindFor(dates[0].kind) : { here: true });
  const to = handoff ?? ((s: XpSession) => s.bookHref);
  const all = xpDatesOrder(dates, picked);
  // the picked date with no place to book: its kind's next date with places is pointed out
  const pointTo = picked && next && !(picked.bookable && (picked.status === "open" || picked.status === "few")) ? next.id : null;
  const rem = remindWords(locale);

  const row = (s: XpSession) => {
    const act = xpDateAct(s, k, viewer, to);
    const isPicked = s.id === picked?.id;
    const day = xpShortDay(s.date, locale, today);
    const time = xpTime(s, locale);
    const when = <><span className="xpk-date-day">{day}</span>{time && <span className="xpk-date-time"><Ltr>{time}</Ltr></span>}</>;
    return (
      <li key={s.id} className={`xpk-date${isPicked ? ` is-picked${again ? "" : " xp-picked"}` : ""}`} data-session={s.id} data-act={act.k} aria-current={isPicked ? "true" : undefined}>
        <div className="xpk-date-main">
          {isPicked
            ? <span className="xpk-date-when">{when}</span>
            : <a className="xpk-date-when" href={s.href}>{when}</a>}
          <span className="xpk-date-sub">
            {isPicked && <span className="xpk-tag picked"><Ic name="tick" size={13} />{kw.picked}</span>}
            {s.id === pointTo && <span className="xpk-tag">{kw.nextPlaces}</span>}
            {membersOnlyDate(s) && <span className="xpk-tag members"><Ic name="lock" size={13} />{words.members}</span>}
            <StatusWord s={s} words={words} />
            <Price s={s} words={words} />
          </span>
        </div>
        {act.k !== "none" && (
          <span className="xpk-date-act">
            {act.k === "book" && (act.out
              ? <a className="xp-go xpk-book" href={act.href} target="_blank" rel="noopener">{kw.register}<XpkIcon name="out" size={15} /></a>
              : <a className="xp-go xpk-book" href={act.href}>{words.book}</a>)}
            {act.k === "waitlist" && <a className="xp-go xpk-book wl" href={act.href}>{kw.joinWl}</a>}
            {act.k === "join" && <a className="xpk-btn2 xpk-join" href={act.href}>{act.waits ? appliedWords(locale).see : kw.join}</a>}
            {act.k === "remind" && (
              <RemindBell id={s.id} at={act.at} when={remindWhen(act.at, locale)} label={`${s.name} · ${fmtDayNoYear(s.date, locale, today ?? s.date)}`}
                href={remindIcsHref(s.id, locale)} signedIn={viewer.signedIn} words={rem} />
            )}
          </span>
        )}
      </li>
    );
  };

  const first = all.slice(0, XP_DATES_CAP), rest = all.slice(XP_DATES_CAP);
  return (
    <section className={`xpk-dates${again ? " again" : ""}`} data-card={again ? "end" : "top"} aria-labelledby={id}>
      <h2 className="xpk-dates-h" id={id}>{kw.dates}</h2>
      {all.length === 0
        ? <p className="xpk-dates-none">{kw.noDates}</p>
        : <ul className="xpk-dates-list">{first.map(row)}</ul>}
      {rest.length > 0 && (
        <details className="xpk-more">
          <summary><span>{kw.showAll}</span><XpkIcon name="down" size={16} /></summary>
          <ul className="xpk-dates-list">{rest.map(row)}</ul>
        </details>
      )}
    </section>
  );
}
