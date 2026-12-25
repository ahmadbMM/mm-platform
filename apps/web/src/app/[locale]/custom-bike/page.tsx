import type { Metadata } from "next";
import Designer from "@/components/designer/Designer";
import { T } from "@/components/designer/Designer.text";
import PageShell from "@/components/site/PageShell";
import { siteSchema } from "@/content/pages/site";
import { serverLocalize } from "@/i18n/dicts";
import { asLocale, resolvePage } from "@/lib/content";
import { pageState } from "@/lib/page-state";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import "@/components/experiences/experiences.css";
import "@/components/experiences/booking-flow.css";
import "@/components/store/store.css";
import "@/components/designer/designer.css";

// micromobility.sa/custom-bike (staging, 2026-12-01): the custom bike designer. A customer repaints a studio photo of
// the ALVAS DA54, picks logos, graphics, parts and accessories, and sends the design for a quote; staff receive it as
// two orders (the factory's and MicroMobility's own). ?d=<code> opens a shared or saved design: a page with a design in
// its address is drawn for that request (lib/page-cache.ts keeps only addresses without one). Not in search engines
// until it is launched.
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = serverLocalize(T, locale);
  const { closed } = await pageState();
  return pageMeta({ path: "/custom-bike", locale, title: `${t.title} · ${SITE_NAME}`, description: t.lead, closed, noindex: true });
}

export default async function CustomBikePage({ params, searchParams }: Props) {
  const { locale } = await params;
  const q = (await searchParams).d;
  const { content, previewing, hidden } = await pageState();
  const site = resolvePage(siteSchema, content, asLocale(locale));
  return (
    <PageShell locale={locale} site={site} preview={previewing} hidden={hidden}>
      <Designer locale={locale} initial={typeof q === "string" ? q : ""} />
    </PageShell>
  );
}
