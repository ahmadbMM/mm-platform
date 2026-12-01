import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import PageShell from "@/components/site/PageShell";
import Price from "@/components/xp/Price";
import StatusWord from "@/components/xp/StatusWord";
import "@/components/xp/xp.css";
import { xpWords } from "@/components/xp/xp.words";
import { loadXp } from "@/lib/xp/load";
import { resolveXp, xpDayLabel, xpKindShown, xpTime } from "@/lib/xp/session";

// micromobility.sa/experiences/<kind>/<date>/book - the booking steps for one date (the owner's pick XK01-B,
// 2026-12-01). The booking steps' builder owns this file. Here: the plumbing every draft of it keeps - the switch (not
// found while it is off, as today), the kind and the date the address names (lib/xp/session.ts resolveXp), who may see
// the kind (xpKindShown); a date that is no longer one goes back to its own address, which says so with the kind's next
// date; a Saturday ride taken by ride code goes to /saturday - around a plain first draft that names the date, its
// time, its status and its price. Never in search engines: a booking is nobody's landing page.
type Params = { params: Promise<{ locale: string; kind: string; date: string }> };

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function XpBookPage({ params }: Params) {
  const { locale, kind, date } = await params;
  const xp = await loadXp(locale);
  const at = xp && resolveXp(xp.sessions, kind, date);
  if (!xp || !at || !xpKindShown(at, xp.viewer)) notFound();
  const s = at.session;
  if (!s) redirect(`/experiences/${at.kind.slug}/${encodeURIComponent(date)}`);
  if (s.byCode) redirect(s.bookHref);
  const words = xpWords(locale);
  return (
    <PageShell locale={locale} site={xp.site} preview={xp.previewing} hidden={xp.hidden}>
      <title>{`${s.name} · Micromobility`}</title>
      <div className="xp-page">
        <div className="xp-col xp-book" data-session={s.id}>
          <h1>{s.name}</h1>
          <p className="xp-line">{xpDayLabel(s.date, locale, xp.today, words.day)}</p>
          <p className="xp-line">{xpTime(s, locale)}</p>
          <p className="xp-line"><StatusWord s={s} words={words} /> <Price s={s} words={words} /></p>
        </div>
      </div>
    </PageShell>
  );
}
