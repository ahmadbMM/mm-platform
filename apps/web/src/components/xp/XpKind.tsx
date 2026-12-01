import type { XpKindFacts } from "@/lib/xp/facts";
import { xpFill, xpTime, type XpResolved } from "@/lib/xp/session";
import Price from "./Price";
import StatusWord from "./StatusWord";
import XpDates from "./XpDates";
import type { XpWords } from "./xp.words";

// A kind's page, and the same page with one date picked (the owner's picks XD01-C and XB03-B): the kind page's builder
// owns this file. This first draft is the plain page the foundation ships so the path can be walked: the kind's or the
// date's name, the date's time, status and price with its Book, the line a dead address says with the kind's next
// date, the kind's About, and its dates as rows.

export type XpKindProps = {
  /** What the address names (lib/xp/session.ts resolveXp). */
  at: XpResolved;
  /** The kind's name in the page's language, for a kind with no date to take it from. */
  name: string;
  facts: XpKindFacts;
  locale: string;
  words: XpWords;
};

export default function XpKind({ at, name, facts, locale, words }: XpKindProps) {
  const s = at.session;
  const about = facts.about ? xpFill(facts.about, s ?? at.next ?? at.dates[0] ?? { start: null, end: null }, locale) : "";
  return (
    <div className="xp-kind-page" data-kind={at.kind.kind}>
      <h1>{s?.name ?? name}</h1>
      {at.gone && <p className="xp-line" data-gone="1">{words.gone}</p>}
      {s && (
        <div className="xp-picked" data-session={s.id}>
          <p className="xp-line">{xpTime(s, locale)}</p>
          <p className="xp-line"><StatusWord s={s} words={words} /> <Price s={s} words={words} /></p>
          {s.bookable && <p className="xp-line"><a className="xp-go" href={s.bookHref}>{words.book}</a></p>}
        </div>
      )}
      {about && <p className="xp-line quiet">{about}</p>}
      <XpDates dates={at.dates} picked={s} locale={locale} words={words} />
    </div>
  );
}
