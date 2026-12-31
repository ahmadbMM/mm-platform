import { dayTel, lessonIcsHref, lessonMap } from "@/lib/learn-track";
import { learnPlusWords } from "./LearnPlus.words";

// What goes with a booked lesson, on its status page and on the bookings page: what to bring and the number to call on
// the day (each once staff have written it: Website > Experiences > Learn to ride), directions, and the calendar file.
export type LessonFacts = { bring: string; dayPhone: string; circuit: string };

export default function LessonLinks({ of, place, facts, locale, btn }: { of: { track: string } | { at: string }; place: string; facts: LessonFacts; locale: string; btn: string }) {
  const w = learnPlusWords(locale), map = lessonMap(place, facts.circuit), tel = dayTel(facts.dayPhone);
  return (
    <div className="ls">
      {(facts.bring.trim() || tel) && (
        <dl className="ls-facts">
          {facts.bring.trim() && <div><dt>{w.bring}</dt><dd>{facts.bring.trim()}</dd></div>}
          {tel && <div><dt>{w.day}</dt><dd><a href={tel} dir="ltr">{facts.dayPhone.trim()}</a></dd></div>}
        </dl>
      )}
      <div className="ls-go">
        {map && <a className={btn} href={map} target="_blank" rel="noopener noreferrer">{w.dir}</a>}
        <a className={btn} href={lessonIcsHref(of, locale)}>{w.cal}</a>
      </div>
    </div>
  );
}
