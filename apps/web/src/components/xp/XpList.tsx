import { xpDayLabel, xpDays, type XpSession } from "@/lib/xp/session";
import SessionRow from "./SessionRow";
import type { XpWords } from "./xp.words";

// The list of sessions on /experiences (the owner's picks XL02-B, XL05-A, XL09-A, XL10-C): the list's builder owns this
// file. This first draft is the plain list the foundation ships so the path can be walked: every session the visitor is
// listed, under its day, soonest first, each a SessionRow to its own address.

export type XpListProps = {
  sessions: readonly XpSession[];
  locale: string;
  /** Riyadh's day, YYYY-MM-DD (XpPage.today). */
  today: string;
  words: XpWords;
  /** Said when nothing is scheduled. */
  empty: string;
};

export default function XpList({ sessions, locale, today, words, empty }: XpListProps) {
  const days = xpDays(sessions);
  if (!days.length) return <p className="xp-line quiet">{empty}</p>;
  return (
    <div className="xp-days">
      {days.map((d) => (
        <section key={d.date} aria-labelledby={`xp-day-${d.date}`}>
          <h2 className="xp-day-h" id={`xp-day-${d.date}`}>{xpDayLabel(d.date, locale, today, words.day)}</h2>
          <ul className="xp-rows">
            {d.sessions.map((s) => <li key={s.id}><SessionRow s={s} locale={locale} words={words} /></li>)}
          </ul>
        </section>
      ))}
    </div>
  );
}
