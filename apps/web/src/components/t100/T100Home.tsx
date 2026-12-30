import "@/components/home/card-styles";
import T100Timer from "./T100Timer";
import { t100HomeWords } from "./T100Home.words";
import { T100_INFO_URL, type T100HomeData, type T100Mine } from "@/lib/t100";
import { t100BikeWords } from "@/content/t100-bike.words";
import { localHref } from "@/lib/links";

// The Saudi Arabia T100 countdown on Experiences, the booking app's Home as the site draws it (the site's own Home has the slim
// T100Row.tsx instead since the owner's pick 1, 2026-12-30) (the booking app's _t1LandHtml; the user, 2026-12-09: "a timer to be shown the
// first thing in the landing page", "make the t100 countdown live but hide the session"): T100's own logo, the race, its
// days and the timer, the whole card one link. Once registration is on (site_content 't100.on') it leads to the race's page
// here; with the countdown alone ('t100.countdown') it says Registration opens soon and leads to T100's own page. No bike
// price and no code here. A rider registered for it (`mine`, card 61, 2026-12-27; lib/t100-server.ts) has My race there, which
// opens their bookings with the ticket, and one row under the timer with the next date to train at: two links, so the card is
// no link itself and My race's covers it.
const Arw = () => <svg className="t1h-arw" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
export default function T100Home({ locale, data, href, mine = null }: { locale: string; data: T100HomeData; href: string | null; mine?: T100Mine | null }) {
  const w = t100HomeWords(locale), open = data.open && !!href;
  if (mine && open) {
    const b = t100BikeWords(locale), tr = mine.train;
    return (
      <div className="t1h t1h-mine" data-t100-card="mine">
        <div className="t1h-in">
          <div className="t1h-top">
            <img className="t1h-logo" src="/site/t100-logo.svg" alt="" width={200} height={61} decoding="async" />
            <span className="t1h-k"><bdi>{w.kicker}</bdi><bdi>{w.dates}</bdi></span>
          </div>
          <span className="t1h-h">{w.title}</span>
          <T100Timer at={data.at} first={data.now} w={{ aria: w.aria, d: w.d, h: w.h, m: w.m, now: w.now }} />
          {tr && (
            <a className="t1h-tr" href={localHref(tr.href, locale)}>
              <span className="t1h-tr-c"><span className="t1h-tr-k">{b.train}</span><b><bdi>{tr.name}</bdi></b><bdi>{tr.when}</bdi></span><Arw />
            </a>
          )}
          <div className="t1h-foot"><a className="t1h-cta t1h-hit" href={localHref("/bookings", locale)} aria-label={`${b.mine} · ${w.title}`}>{b.mine}<Arw /></a></div>
        </div>
      </div>
    );
  }
  return (
    <a className="t1h" href={open ? href! : T100_INFO_URL} {...(open ? {} : { target: "_blank", rel: "noopener noreferrer" })} data-t100-card={open ? "open" : "soon"}>
      <span className="t1h-in">
        <span className="t1h-top">
          <img className="t1h-logo" src="/site/t100-logo.svg" alt="" width={200} height={61} decoding="async" />
          <span className="t1h-k"><bdi>{w.kicker}</bdi><bdi>{w.dates}</bdi></span>
        </span>
        <span className="t1h-h">{w.title}</span>
        <T100Timer at={data.at} first={data.now} w={{ aria: w.aria, d: w.d, h: w.h, m: w.m, now: w.now }} />
        <span className="t1h-foot">
          <span className="t1h-who">{w.who}</span>
          <span className="t1h-cta">{open ? w.cta : w.soon}
            <Arw />
          </span>
        </span>
      </span>
    </a>
  );
}
