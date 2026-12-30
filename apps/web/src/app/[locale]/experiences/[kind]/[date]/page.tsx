import StoreHours from "@/components/site/StoreHours";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import JsonLd from "@/components/site/JsonLd";
import PageShell from "@/components/site/PageShell";
import PageWait from "@/components/site/PageWait";
import XpKind from "@/components/xp/XpKind";
import { xpKindWords } from "@/components/xp/XpKind.words";
import "@/components/xp/xp.css";
import { xpWords } from "@/components/xp/xp.words";
import { pageMeta } from "@/lib/seo";
import { xpCancelledLd, xpDateMeta, xpEventImages, xpEventLd, xpKindMeta } from "@/lib/xp/kind-meta";
import { xpShareCard } from "@/lib/xp/share-card";
import { loadXp, xpMaySend } from "@/lib/xp/load";
import { asLocale, resolvePage } from "@/lib/content";
import { siteSchema } from "@/content/pages/site";
import { pageState } from "@/lib/page-state";
import { soon } from "@/lib/soon";
import { mdtIdsOf } from "@/lib/booking-draft";
import { resolveXp, xpKindShown } from "@/lib/xp/session";

// micromobility.sa/experiences/<kind>/<date> - the kind's page with one date picked (the owner's picks XB03-B and
// XD01-C, 2026-12-01): <date> is the day, YYYY-MM-DD, with -2, -3 for the kind's later sessions that day. The kind
// page's builder owns this file. The plumbing: the switch (not found while it is off, as today), the kind and the date
// the address names (lib/xp/session.ts resolveXp), who may see the kind (xpKindShown), and a date that is past, closed,
// unknown or misspelt answered as the kind's page saying so with its next dates (XG04), never as not found.
// A link to it says the date's own name and day, its time, place and price, and its kind's picture (XF01,
// lib/xp/kind-meta.ts). A date open to everyone, of a kind everyone sees, also carries schema.org Event data; a
// members' date carries none and, like a dead date, stays out of search engines. ?pick= names the dates ticked here with
// "Several dates" (XpPick.tsx), found ticked again.
type Params = { params: Promise<{ locale: string; kind: string; date: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, kind, date } = await params;
  const xp = await loadXp(locale);
  const at = xp && resolveXp(xp.sessions, kind, date);
  if (!xp || !at || !xpKindShown(at, xp.viewer)) return { robots: { index: false, follow: false } };
  const words = xpWords(locale);
  const s = at.session;
  // a public date staff called off keeps its own title and address in search until its day has passed, so its Event data
  // can say it is cancelled (XpDatePage below); the page itself, and a link to it, say it is called off
  const off = s ? null : xp.calledOff?.find((x) => x.slug === at.kind.slug && x.dateSlug === date);
  if (off) {
    const m = xpDateMeta(off, at.kind, { locale, today: xp.today, words });
    return pageMeta({ path: m.path, locale, title: m.title, description: words.status.off, image: m.image, shareImage: xpShareCard(at.kind.slug, locale), closed: xp.closed || m.noindex });
  }
  if (!s) {
    // a dead date: the kind's own title and address, never indexed under the dead one
    const m = xpKindMeta(at, { name: xp.names[at.kind.kind], facts: xp.facts.kinds[at.kind.kind], locale, today: xp.today, every: xpKindWords(locale).every, words });
    return pageMeta({ path: m.path, locale, title: m.title, description: m.description, shareDescription: m.shareDescription, image: m.image, shareImage: xpShareCard(at.kind.slug, locale), noindex: true });
  }
  const m = xpDateMeta(s, at.kind, { locale, today: xp.today, words });
  return pageMeta({ path: m.path, locale, title: m.title, description: m.description, shareDescription: m.shareDescription, image: m.image, shareImage: xpShareCard(at.kind.slug, locale), closed: xp.closed || m.noindex });
}

/** The date's page. For a signed-in rider, on a kind that is a page for anyone, it does not wait for reads that are late:
 *  the header and footer with grey blocks go out and the rest follows (lib/xp/load.ts xpMaySend, lib/soon.ts). Anyone
 *  else's goes out whole. */
export default async function XpDatePage(props: Params) {
  const { locale, kind } = await props.params;
  const body = (await xpMaySend(kind)) ? await soon(drawDate(props), <PageWait locale={locale} />) : await drawDate(props);
  const { content, previewing, hidden } = await pageState("experiences"); // in hand already: the page's own reads begin with it
  return <PageShell locale={locale} site={resolvePage(siteSchema, content, asLocale(locale))} hours={<StoreHours site={resolvePage(siteSchema, content, asLocale(locale))} />} preview={previewing} hidden={hidden} plain>{body}</PageShell>;
}

async function drawDate({ params, searchParams }: Params) {
  const { locale, kind, date } = await params;
  const pick = mdtIdsOf((await searchParams)?.pick, "");
  const xp = await loadXp(locale);
  const at = xp && resolveXp(xp.sessions, kind, date);
  // a kind everyone may see, between its dates (the Blood Donation event, the Friday Ride): its link still opens somewhere, on
  // the list, under its own picture (lib/xp/share-card.ts)
  if (at && at.kind.seen === "all" && !xpKindShown(at, xp!.viewer)) redirect(`/experiences?about=${at.kind.slug}${locale === "en" ? "" : `&lang=${locale}`}`);
  if (!xp || !at || !xpKindShown(at, xp.viewer)) notFound();
  const facts = xp.facts.kinds[at.kind.kind];
  const s = at.session;
  // Event data only for a date open to everyone, on a page visitors can open (xpEventLd answers null for the rest)
  // and, cancelled, for one staff called off
  const off = s ? null : xp.calledOff?.find((x) => x.slug === at.kind.slug && x.dateSlug === date);
  const said = s ?? off;
  const ld = said && !xp.closed ? (off ? xpCancelledLd : xpEventLd)(said, { locale, images: xpEventImages(at.kind, locale, said.photo), description: facts.pitch, at: facts }) : null;
  return (
    <>
      {ld && <JsonLd data={ld} />}
      <div className="xp-page">
        <div className="xpk-col">
          <XpKind at={at} name={xp.names[at.kind.kind]} facts={facts} locale={locale} words={xpWords(locale)} pick={pick} off={s ? undefined : xp.off?.find((x) => x.slug === at.kind.slug && x.dateSlug === date)} />
        </div>
      </div>
    </>
  );
}
