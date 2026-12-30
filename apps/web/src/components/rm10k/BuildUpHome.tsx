import "@/components/home/card-styles";
import { Fragment } from "react";
import { Ic } from "@/components/experiences/BookIcons";
import { statusText } from "@/components/xp/StatusWord";
import { xpWords } from "@/components/xp/xp.words";
import { serverL } from "@/i18n/dicts";
import { localHref } from "@/lib/links";
import { BU_KM } from "@/lib/rm10k";
import type { XpSession } from "@/lib/xp/session";
import { xpWhen } from "@/lib/xp/when";

// The Riyadh Marathon Build Up Race's own large card, under the survey and above the T100 countdown, on Home and on
// Experiences (the booking app's _buLandHtml; the user, 2026-12-24: "feature the build up race under the survey"). For a
// community member alone, while a date of it is featured (lib/rm10k.ts buHomeDate): the page draws it only then. The whole
// card opens the date's page. It says Book, or Join waitlist, only while that can be done; otherwise the date's state in a
// word: what the visitor holds, Fully booked, not open yet. Its time is the meeting's (5:30 AM), as the app's, not the first
// wave's.
export default function BuildUpHome({ locale, s, today }: { locale: string; s: XpSession; today: string }) {
  const words = xpWords(locale), tx = serverL(locale);
  const go = s.bookable && !s.held, wl = go && s.status === "waitlist";
  const said = wl ? "" : statusText(s, words);
  const facts = [xpWhen(s, locale, today, words.day, s.gather ?? s.start), s.place && s.place.name !== s.name ? s.place.name : "", tx("{0} km", "{0} كم").replace("{0}", String(BU_KM))].filter(Boolean);
  return (
    <a className="buh" href={localHref(s.href, locale)} data-session={s.id} data-buildup-card={s.held ?? s.status}>
      <span className="buh-art" aria-hidden="true" />
      <span className="buh-in">
        <span className="buh-k"><Ic name="lock" size={13} /><bdi>{tx("Community members, 17 and over", "أعضاء المجتمع ممن أتموا 17 عامًا")}</bdi></span>
        <span className="buh-h">{s.name}</span>
        <span className="buh-s">{facts.map((f, i) => <Fragment key={f}>{i > 0 && <i aria-hidden="true" />}<bdi>{f}</bdi></Fragment>)}</span>
        <span className="buh-foot">
          {go && (
            <span className="buh-cta">{wl ? tx("Join waitlist", "الانضمام إلى قائمة الانتظار") : words.book}
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9.4 5.4L16 12l-6.4 6.6" /></svg>
            </span>
          )}
          {said && <span className="buh-st">{s.held === "booked" && <Ic name="tick" size={14} />}{said}</span>}
        </span>
      </span>
    </a>
  );
}
