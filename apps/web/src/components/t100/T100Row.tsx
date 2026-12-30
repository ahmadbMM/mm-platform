import "@/components/home/card-styles";
import "@/components/home/home-rows.css";
import { t100DaysLeft, t100HomeWords } from "./T100Home.words";
import { RowArrow } from "@/components/home/RowArrow";
import { t100BikeWords } from "@/content/t100-bike.words";
import { xpWords } from "@/components/xp/xp.words";
import { localHref } from "@/lib/links";
import { T100_INFO_URL, t100Days, type T100HomeData } from "@/lib/t100";

// The Saudi Arabia T100 on the site's Home as one slim row: T100's logo, the days left, the arrow (the owner's pick 1,
// 2026-12-30: the headline and Book a ride come inside the first screen; the countdown card itself stays on Experiences,
// T100Home.tsx). It opens what the card opened: the race's page once registration is on, a registered rider's (`mine`)
// bookings, and T100's own page while only the countdown is on. Drawn by the server alone: the days change at midnight in
// Jeddah, when a page kept at the edge is drawn afresh (lib/page-cache.ts).
export default function T100Row({ locale, data, href, mine = false }: { locale: string; data: T100HomeData; href: string | null; mine?: boolean }) {
  const w = t100HomeWords(locale), open = data.open && !!href, own = mine && open;
  const left = t100Days(data.at, data.now);
  const text = left === "now" ? w.now : typeof left === "number" ? t100DaysLeft(locale, left) : xpWords(locale).day[left];
  return (
    <a className="hm-row t1h t1h-slim" href={own ? localHref("/bookings", locale) : open ? href! : T100_INFO_URL} {...(open ? {} : { target: "_blank", rel: "noopener noreferrer" })}
      aria-label={`${own ? `${t100BikeWords(locale).mine} · ` : ""}${w.title} · ${text}`} data-t100-card={own ? "mine" : open ? "open" : "soon"}>
      <img className="t1h-logo" src="/site/t100-logo.svg" alt="" width={200} height={61} decoding="async" />
      <span className="t1h-left">{text}</span>
      <RowArrow />
    </a>
  );
}
