import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageShell from "@/components/site/PageShell";
import { T as SHOP } from "@/components/site/shop.text";
import { StoreSavedItems } from "@/components/store/StoreSavedItems";
import { MkSavedListings, MkSavedSearches } from "@/components/market/saved";
import { siteSchema } from "@/content/pages/site";
import { serverLocalize } from "@/i18n/dicts";
import { asLocale, resolvePage } from "@/lib/content";
import { pageMeta } from "@/lib/seo";
import { pageState } from "@/lib/page-state";
import { storeOpen } from "@/lib/store-core";
import "@/components/experiences/experiences.css";
import "@/components/store/store.css";
import "@/components/site/saved-page.css";

// micromobility.sa/saved (staging, B08-A, the owner's pick 2026-12-01): everything saved, in one place, from My
// Account's Saved row - the store's products this browser keeps with a heart (while the site's own store is open), the
// Marketplace listings the account saved with a heart and its saved searches (while the Marketplace's switch is on).
// Each part draws its own list and its own empty state; the page only puts them under their headings. Never kept at the
// edge (lib/page-cache.ts: one person's lists) and never indexed.
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return pageMeta({ path: "/saved", locale, title: `${serverLocalize(SHOP, locale).savedTitle} · Micromobility`, noindex: true });
}

export default async function SavedPage({ params }: Props) {
  const { locale } = await params;
  const { content, closed, previewing, hidden } = await pageState();
  if (closed && !previewing) notFound();
  const store = storeOpen(content);
  const market = !hidden.includes("marketplace");
  if (!store && !market) notFound();
  const t = serverLocalize(SHOP, locale);
  const site = resolvePage(siteSchema, content, asLocale(locale)) as Record<string, Record<string, unknown>>;
  return (
    <PageShell locale={locale} site={site} preview={previewing} hidden={hidden}>
      <div className="st mm-saved">
        <header className="st-head">
          <h1>{t.savedTitle}</h1>
        </header>
        {store && (
          <section className="mm-saved-part" aria-labelledby="mm-saved-store">
            <h2 className="st-h2" id="mm-saved-store">{t.savedStore}</h2>
            <StoreSavedItems locale={locale} />
          </section>
        )}
        {market && (
          <>
            <section className="mm-saved-part" aria-labelledby="mm-saved-listings">
              <h2 className="st-h2" id="mm-saved-listings">{t.savedListings}</h2>
              <MkSavedListings locale={locale} />
            </section>
            <section className="mm-saved-part" aria-labelledby="mm-saved-searches">
              <h2 className="st-h2" id="mm-saved-searches">{t.savedSearches}</h2>
              <MkSavedSearches locale={locale} />
            </section>
          </>
        )}
      </div>
    </PageShell>
  );
}
