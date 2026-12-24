import "./survey.css";
import { fillN, surveyPopWords, surveyWords } from "./Survey.words";
import SurveyPop, { SurveyMark } from "./SurveyPop";
import { accentStyle, homeHref, tx, type SurveyHomeData } from "@/lib/survey";

// The featured survey on Home (the user, 2026-12-07: "featured the same way the new collection is featured and show a
// skippable pop up the first time it shows"): a card pinned at the top of the page, directly under the collection's
// when both are on, which opens /survey; and the same once per person as a centred pop-up (SurveyPop). Home draws it
// only for a visitor the survey is for (lib/survey.ts cardState): "Continue" on answers kept half way, a quiet thank-you
// once sent when the survey keeps its card, a closed survey's result note. Before sign-in it leads to the sign-in,
// which comes back to the survey. The words are staff's (English and Arabic) where they wrote them, else the page's own.
// A survey still to answer (new, or begun) is the FIRST thing on Home, above the T100 countdown, as a large card filled
// with the survey's colour (surveyFeatured, .svh-feat; the user, 2026-12-24: "put the survey on top of the t100 countdown
// make it so featured"); answered or closed it is the quiet card in its old place.
export const surveyFeatured = (data: SurveyHomeData | null | undefined) => !!data && (data.state === "new" || data.state === "partial");
export default function SurveyHome({ locale, data }: { locale: string; data: SurveyHomeData }) {
  const w = surveyWords(locale), st = data.state;
  const name = tx(data.card.title, locale) || tx(data.title, locale, w.cardTitle);
  const kick = st === "note" ? w.outKick : st === "done" ? name : tx(data.card.kick, locale, w.title);
  const title = st === "done" ? w.thanks : name;
  const meta = st === "done" ? w.doneMeta : st === "note" ? tx(data.outcome, locale) : tx(data.card.meta, locale) || fillN(w.meta, data.n, data.min);
  return (
    <>
      <a className={`svh-card svh-${st}${surveyFeatured(data) ? " svh-feat" : ""}${data.accent ? " svh-ac" : ""}`} style={accentStyle(data.accent)} href={homeHref(data)} data-survey-card={st}>
        <span className="svh-pic"><SurveyMark size={30} /></span>
        <span className="svh-txt">
          <span className="svh-k" dir="auto">{kick}</span>
          <span className="svh-t" dir="auto">{title}</span>
          <span className="svh-s" dir="auto">{meta}</span>
        </span>
        <span className="svh-go" aria-hidden="true">
          {st === "partial" ? w.cont : st === "new" ? w.start : (
            <svg className="svh-arrow" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          )}
        </span>
      </a>
      <SurveyPop locale={locale} data={data} words={surveyPopWords(locale)} />
    </>
  );
}
