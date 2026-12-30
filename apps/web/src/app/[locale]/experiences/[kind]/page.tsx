import { searchTitle } from "@/lib/search-title";
import StoreHours from "@/components/site/StoreHours";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import PageShell from "@/components/site/PageShell";
import XpKind from "@/components/xp/XpKind";
import { xpKindWords } from "@/components/xp/XpKind.words";
import "@/components/xp/xp.css";
import { xpWords } from "@/components/xp/xp.words";
import { pageMeta } from "@/lib/seo";
import { mdtIdsOf } from "@/lib/booking-draft";
import { xpKindMeta } from "@/lib/xp/kind-meta";
import { xpShareCard } from "@/lib/xp/share-card";
import { loadXp } from "@/lib/xp/load";
import { resolveXp, xpKindShown } from "@/lib/xp/session";

// micromobility.sa/experiences/<kind> - one kind of session explained once, with its next dates as rows (the owner's
// picks XB03-B and XD01-C, 2026-12-01). The kind page's builder owns this file. The plumbing: the switch
// (lib/xp/load.ts loadXp answers null while it is off, and the address is not found, as it is today), the kind the
// address names (lib/xp/session.ts resolveXp), and who may see it (xpKindShown: for anyone else it is not found, and
// nothing names it). The page itself is components/xp/XpKind.tsx; no date is ever picked for the visitor here.
// A link to it says the kind's name, a line of its facts and its own picture (lib/xp/kind-meta.ts); a kind only some
// visitors see stays out of search engines. /experiences/learn is a page of its own beside this one, and a fixed
// address always wins over [kind]. ?pick= names the dates ticked with "Several dates" (XpPick.tsx), found ticked again.
type Params = { params: Promise<{ locale: string; kind: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, kind } = await params;
  const xp = await loadXp(locale);
  const at = xp && resolveXp(xp.sessions, kind);
  if (!xp || !at || !xpKindShown(at, xp.viewer)) return { robots: { index: false, follow: false } };
  const m = xpKindMeta(at, { name: xp.names[at.kind.kind], facts: xp.facts.kinds[at.kind.kind], locale, today: xp.today, every: xpKindWords(locale).every, words: xpWords(locale) });
  return pageMeta({ path: m.path, locale, ...searchTitle(xp.content, locale, at.kind.kind, m.title, "kinds"), description: m.description, shareDescription: m.shareDescription, image: m.image, shareImage: xpShareCard(at.kind.slug, locale), closed: xp.closed || m.noindex });
}

export default async function XpKindPage({ params, searchParams }: Params) {
  const { locale, kind } = await params;
  const pick = mdtIdsOf((await searchParams)?.pick, "");
  const xp = await loadXp(locale);
  const at = xp && resolveXp(xp.sessions, kind);
  // a kind everyone may see, between its dates (the Blood Donation event, the Friday Ride): its link still opens somewhere, on
  // the list, under its own picture (lib/xp/share-card.ts)
  if (at && at.kind.seen === "all" && !xpKindShown(at, xp!.viewer)) redirect(`/experiences?about=${at.kind.slug}${locale === "en" ? "" : `&lang=${locale}`}`);
  if (!xp || !at || !xpKindShown(at, xp.viewer)) notFound();
  return (
    <PageShell locale={locale} site={xp.site} hours={<StoreHours site={xp.site} />} preview={xp.previewing} hidden={xp.hidden} plain>
      <div className="xp-page">
        <div className="xpk-col">
          <XpKind at={at} name={xp.names[at.kind.kind]} facts={xp.facts.kinds[at.kind.kind]} locale={locale} words={xpWords(locale)} pick={pick} />
        </div>
      </div>
    </PageShell>
  );
}
