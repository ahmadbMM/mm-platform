import { serverL } from "@/i18n/dicts";
import "./page-wait.css";

// What a rider's own page shows while it is still being read (lib/soon.ts, 2026-12-25): grey blocks where
// its parts will be, a screen tall so the footer stays below it. The header and footer are the page's own, drawn around it
// (PageShell) and not here. No words on the screen; a screen reader hears "Loading…".
//   menu      /account: the profile card, the switch, the menu (beside it, on a wide screen, the open page)
//   page      /account/<page>: a phone shows the page alone, a wide screen the menu too
//   record    /account/stats and /badges: the profile card, the switch, the record
//   bookings  /bookings: the title and the first tickets
//   date      /experiences/<kind>/<date>: the kind's card, its facts, the dates to pick
export type WaitShape = "menu" | "page" | "record" | "bookings" | "date";

/** What a screen reader hears where the grey blocks stand. */
const Said = ({ locale }: { locale: string }) => <span className="mm-wait-sr" role="status">{serverL(locale)("Loading…", "جارٍ التحميل…")}</span>;

/** One grey block, for a part of a page that is otherwise drawn (`h`: its height in pixels). */
export function WaitBlock({ locale, h = 420 }: { locale: string; h?: number }) {
  return <div className="mm-wait-b" style={{ minHeight: h }}><Said locale={locale} /></div>;
}

export default function PageWait({ locale, shape }: { locale: string; shape: WaitShape }) {
  const blocks = (
    <div className="mm-wait" data-shape={shape}>
      <Said locale={locale} />
      {shape === "bookings" ? <><div className="mm-wait-b mm-wait-h" /><div className="mm-wait-b mm-wait-tk" /><div className="mm-wait-b mm-wait-tk" /></>
        : shape === "date" ? <><div className="mm-wait-b mm-wait-hero" /><div className="mm-wait-b mm-wait-facts" /><div className="mm-wait-b mm-wait-facts" /></>
        : <>
          <div className="mm-wait-b mm-wait-id" /><div className="mm-wait-b mm-wait-sw" />
          <div className="mm-wait-in"><div className="mm-wait-b mm-wait-menu" /><div className="mm-wait-b mm-wait-pane" /></div>
        </>}
    </div>
  );
  return shape === "date" ? <div className="xp-page"><div className="xpk-col">{blocks}</div></div> : <div className="ac ac-in acm">{blocks}</div>;
}
