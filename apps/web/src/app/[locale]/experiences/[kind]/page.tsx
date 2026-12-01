import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageShell from "@/components/site/PageShell";
import XpKind from "@/components/xp/XpKind";
import "@/components/xp/xp.css";
import { xpWords } from "@/components/xp/xp.words";
import { pageMeta } from "@/lib/seo";
import { loadXp } from "@/lib/xp/load";
import { resolveXp, xpKindShown } from "@/lib/xp/session";

// micromobility.sa/experiences/<kind> - one kind of session and its next dates (the owner's picks XB03-B and XD01-C,
// 2026-12-01). The kind page's builder owns this file. Here: the plumbing every draft of it keeps - the switch
// (lib/xp/load.ts loadXp answers null while it is off, and the address is not found, as it is today), the kind the
// address names (lib/xp/session.ts resolveXp), and who may see it (xpKindShown: for anyone else it is not found, and
// nothing names it) - around a plain first draft of the page (components/xp/XpKind.tsx).
// /experiences/learn is a page of its own beside this one, and a fixed address always wins over [kind].
type Params = { params: Promise<{ locale: string; kind: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, kind } = await params;
  const xp = await loadXp(locale);
  const at = xp && resolveXp(xp.sessions, kind);
  if (!xp || !at || !xpKindShown(at, xp.viewer)) return { robots: { index: false, follow: false } };
  return pageMeta({ path: `/experiences/${at.kind.slug}`, locale, title: `${xp.names[at.kind.kind]} · Micromobility`, description: xp.facts.kinds[at.kind.kind].pitch || undefined, closed: xp.closed || !at.kind.public });
}

export default async function XpKindPage({ params }: Params) {
  const { locale, kind } = await params;
  const xp = await loadXp(locale);
  const at = xp && resolveXp(xp.sessions, kind);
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
