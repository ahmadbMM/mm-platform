import { serverL } from "@/i18n/dicts";
import "./page-wait.css";

// What a date's page (/experiences/<kind>/<date>) shows while it is still being read (lib/soon.ts, 2026-12-25): grey blocks
// where the kind's card, its facts and the dates to pick will be, a screen tall so the footer stays below. The header and
// footer are the page's own, drawn around it (PageShell) and not here. No words on the screen; a screen reader hears
// "Loading…". A rider's own pages have their shapes in Skeleton.tsx.

/** What a screen reader hears where the grey blocks stand. */
const Said = ({ locale }: { locale: string }) => <span className="mm-wait-sr" role="status">{serverL(locale)("Loading…", "جارٍ التحميل…")}</span>;

/** One grey block, for a part of a page that is otherwise drawn (`h`: its height in pixels). */
export function WaitBlock({ locale, h = 420 }: { locale: string; h?: number }) {
  return <div className="mm-wait-b" style={{ minHeight: h }}><Said locale={locale} /></div>;
}

export default function PageWait({ locale }: { locale: string }) {
  return (
    <div className="xp-page"><div className="xpk-col"><div className="mm-wait">
      <Said locale={locale} />
      <div className="mm-wait-b mm-wait-hero" /><div className="mm-wait-b mm-wait-facts" /><div className="mm-wait-b mm-wait-facts" />
    </div></div></div>
  );
}
