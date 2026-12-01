import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageShell from "@/components/site/PageShell";
import XpKind from "@/components/xp/XpKind";
import "@/components/xp/xp.css";
import { xpWords } from "@/components/xp/xp.words";
import { pageMeta } from "@/lib/seo";
import { loadXp } from "@/lib/xp/load";
import { fmtDayDate } from "@/lib/tickets";
import { resolveXp, xpKindShown, xpPublic } from "@/lib/xp/session";

// micromobility.sa/experiences/<kind>/<date> - the kind's page with one date picked (the owner's picks XB03-B and
// XD01-C, 2026-12-01): <date> is the day, YYYY-MM-DD, with -2, -3 for the kind's later sessions that day. The kind
// page's builder owns this file. Here: the plumbing every draft of it keeps - the switch (not found while it is off, as
// today), the kind and the date the address names (lib/xp/session.ts resolveXp), who may see the kind (xpKindShown),
// and a date that is past, closed, unknown or misspelt answered as the kind's page saying so with its next date (XG04),
// never as not found - around a plain first draft (components/xp/XpKind.tsx). The date's own title; a dead date and a
// members' date stay out of search engines.
type Params = { params: Promise<{ locale: string; kind: string; date: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, kind, date } = await params;
  const xp = await loadXp(locale);
  const at = xp && resolveXp(xp.sessions, kind, date);
  if (!xp || !at || !xpKindShown(at, xp.viewer)) return { robots: { index: false, follow: false } };
  const s = at.session;
  if (!s) return pageMeta({ path: `/experiences/${at.kind.slug}`, locale, title: `${xp.names[at.kind.kind]} · Micromobility`, noindex: true });
  return pageMeta({ path: s.href, locale, title: `${s.name} · ${fmtDayDate(s.date, locale)} · Micromobility`, closed: xp.closed || !xpPublic(s) });
}

export default async function XpDatePage({ params }: Params) {
  const { locale, kind, date } = await params;
  const xp = await loadXp(locale);
  const at = xp && resolveXp(xp.sessions, kind, date);
  if (!xp || !at || !xpKindShown(at, xp.viewer)) notFound();
  return (
    <PageShell locale={locale} site={xp.site} preview={xp.previewing} hidden={xp.hidden}>
      <div className="xp-page">
        <div className="xp-col">
          <XpKind at={at} name={xp.names[at.kind.kind]} facts={xp.facts.kinds[at.kind.kind]} locale={locale} words={xpWords(locale)} />
        </div>
      </div>
    </PageShell>
  );
}
