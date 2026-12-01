import type { XpSession } from "@/lib/xp/session";
import SessionRow from "./SessionRow";
import type { XpWords } from "./xp.words";

// A kind's next dates as rows, each with its own Book (the owner's pick XD03-B): the kind page's builder owns this file.
// This first draft lists the dates as plain rows, the picked one marked, each to its own address.

export type XpDatesProps = {
  dates: readonly XpSession[];
  /** The date the address names, when it names one. */
  picked?: XpSession | null;
  locale: string;
  words: XpWords;
};

export default function XpDates({ dates, picked, locale, words }: XpDatesProps) {
  if (!dates.length) return null;
  return (
    <ul className="xp-rows">
      {dates.map((s) => <li key={s.id}><SessionRow s={s} locale={locale} words={words} current={s.id === picked?.id} /></li>)}
    </ul>
  );
}
