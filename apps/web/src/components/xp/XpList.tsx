import { Ic } from "@/components/experiences/BookIcons";
import { StarIcon } from "@/components/site/Icons";
import { fill } from "@/i18n/tx";
import { xpListHref, xpNextWith, xpPaneRef, xpRowHref, xpSplit, type XpListQuery } from "@/lib/xp-list";
import { xpDayLabel, xpDays, type XpSession } from "@/lib/xp/session";
import SessionRow from "./SessionRow";
import type { XpListWords } from "./XpList.words";
import type { XpWords } from "./xp.words";

// Every session a visitor is listed, in one list under day headings, soonest first (the owner's pick XL02-B,
// 2026-12-01), the featured dates in a section of their own before the rest (XL05-A), each in date order and every
// date once. A row is the shared SessionRow (XL04-D, XL07-B), drawn as it is everywhere. A fully booked date and one
// not open yet stay listed, and one called off until it was to start, in grey with staff's reason. Under a row, and only when there is something to say: who the date is for - a lock and
// "Community members" on a members' date (XG19), Men only or Women only - and, under a fully booked one, a link to its
// kind's next date with places (XF05). Never a count of places or of people.
// Where a row goes: on a phone, straight to the booking of a kind with nothing to choose and to the date's own page
// otherwise (XL08-C, lib/xp-list.ts xpRowHref); on a computer the session opens beside the list (XL10-C), which the
// page's small script does from each row's data-xpl-pane, so without it a row still goes somewhere true.

export type XpRowsProps = {
  sessions: readonly XpSession[];
  /** Every session the visitor is listed, whatever chip is chosen: a full date's next one is looked up among them. */
  all: readonly XpSession[];
  locale: string;
  /** Riyadh's day, YYYY-MM-DD (XpPage.today). */
  today: string;
  words: XpWords;
  own: XpListWords;
  /** What the address asks for: each row's pane address keeps it. */
  q: XpListQuery;
  /** The session beside the list on a computer, by id; and whether the address names it (`picked`), or it is only the
   *  one the pane starts on. Only a named one is said to be the current row; either is outlined where there is a pane. */
  current: string | null;
  picked: boolean;
  /** Who is looking: a members' date sends anyone else to its own page (lib/xp-list.ts xpRowHref). None: not a member. */
  viewer?: { member: boolean; petromin: boolean };
};

/** One day's rows, or any run of sessions. */
export function XpRows({ sessions, all, locale, today, words, own, q, current, picked, viewer }: XpRowsProps) {
  return (
    <ul className="xp-rows xpl-rows">
      {sessions.map((s) => {
        const who = s.gender && s.gender !== "mixed" ? words.gender[s.gender] : "";
        const lock = s.members && s.kind !== "t100r" && s.kind !== "fri";
        const next = xpNextWith(all, s), off = s.status === "off";
        return (
          <li key={s.id} className={off ? "xpl-off" : undefined} data-xpl-pane={off ? undefined : xpListHref({ ...q, s: xpPaneRef(s) })} data-xpl-open={s.id === current ? "" : undefined}>
            <SessionRow s={s} locale={locale} words={words} href={xpRowHref(s, viewer)} current={picked && s.id === current} />
            {off && s.why && <p className="xpl-under xpl-why">{words.why[s.why]}</p>}
            {(lock || who) && (
              <p className="xpl-under xpl-for">
                {lock && <span className="xpl-mark"><Ic name="lock" size={13} /><span>{words.members}</span></span>}
                {who && <span className="xpl-mark">{who}</span>}
              </p>
            )}
            {next && (
              <a className="xpl-under xpl-next" href={next.href} data-xpl-pane={xpListHref({ ...q, s: xpPaneRef(next) })}>
                <span>{fill(own.nextWith, xpDayLabel(next.date, locale, today, words.day))}</span><Ic name="go" size={15} />
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Sessions under their days. `as`: the day headings' level, under the page's title or under a section's. */
export function XpDays({ as: H = "h2", id, ...p }: XpRowsProps & { as?: "h2" | "h3"; id: string }) {
  return (
    <div className="xpl-days">
      {xpDays(p.sessions).map((d) => (
        <section key={d.date} aria-labelledby={`${id}-${d.date}`}>
          <H className="xp-day-h" id={`${id}-${d.date}`}>{xpDayLabel(d.date, p.locale, p.today, p.words.day)}</H>
          <XpRows {...p} sessions={d.sessions} />
        </section>
      ))}
    </div>
  );
}

export type XpListProps = XpRowsProps & {
  /** The two sections' titles. */
  titles: { featured: string; upcoming: string };
  /** Said when nothing is scheduled. */
  empty: string;
};

export default function XpList({ titles, empty, ...p }: XpListProps) {
  if (!p.sessions.length) return <p className="xp-line quiet xpl-empty">{empty}</p>;
  const { featured, rest } = xpSplit(p.sessions);
  if (!featured.length) return <div className="xpl-list"><XpDays {...p} id="xpl-day" /></div>;
  return (
    <div className="xpl-list">
      <section className="xpl-sec xpl-featured" aria-labelledby="xpl-featured-h">
        <h2 className="xpl-sec-h" id="xpl-featured-h"><StarIcon size={15} />{titles.featured}</h2>
        <XpDays {...p} sessions={featured} as="h3" id="xpl-fday" />
      </section>
      {rest.length > 0 && (
        <section className="xpl-sec" aria-labelledby="xpl-upcoming-h">
          <h2 className="xpl-sec-h" id="xpl-upcoming-h">{titles.upcoming}</h2>
          <XpDays {...p} sessions={rest} as="h3" id="xpl-day" />
        </section>
      )}
    </div>
  );
}
