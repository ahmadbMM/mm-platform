import type { MetadataRoute } from "next";
import { experiencesSchema } from "@/content/pages/experiences";
import { journalSchema } from "@/content/pages/journal";
import { resolvePage } from "@/lib/content-core";
import { toPosts } from "@/lib/journal";
import { LOCALES } from "@/i18n/locales";
import { SITE_URL, langPath, languageAlternates } from "@/lib/seo";
import { SWITCHED_PAGES, loadJournalContent, marketplaceOn, pageOn } from "@/lib/site";
import { marketPaths } from "@/lib/market/hooks";
import { pageState } from "@/lib/page-state";
import { tmSitemapPaths } from "@/lib/testimonials";
import { BOARD_PATH } from "@/lib/distance-board";
import { RESULTS_PATH } from "@/lib/results";
import { MERCH_PATH } from "@/lib/merch";
import { loadRides } from "@/lib/rides";
import { riyadhClock } from "@/lib/workshop-days";
import { xpSitemapPaths } from "@/lib/xp/kind-sitemap";
import { xpV2Set } from "@/lib/xp/switch";
import { loadCatalog, modelPath, subtypesOf, topCategories } from "@/lib/catalog";
import { loadCats, loadColls, loadStore, storeOpen } from "@/lib/store";
import { riyadhToday } from "@/lib/store-delivery";
import { storePaths } from "@/lib/store-site";

// micromobility.sa/sitemap.xml: every page a visitor can open, in every language. Addresses carry
// no language, so each language is its own ?lang= address and every entry names all sixteen
// (hreflang), which is how search engines find the Arabic, Urdu and other versions at all.
// Empty while the site is Coming Soon; afterwards it lists Home, the Privacy Notice, the pages
// staff have switched on (not the account page, which is private), the distance leaderboards with the Club, race results, the MMC x KAUST collection, the Learn to ride sign-up
// while Experiences is on and staff offer lessons, the Journal's articles and the bike
// catalogue's categories, sub-types and models (never the fleet's tag pages), and the published testimonials once their
// launch switch is on (lib/testimonials.ts; never the page where one is written). The store build (2026-11-15, X11): the
// Returns and Complaints pages (open whatever the switches, as the Privacy Notice is), and, while staff have the site's own
// store open, the store, its category pages and every product's page (lib/store-site.ts storePaths); until then those
// addresses forward to the Salla shop and are none of this site's pages. The Marketplace's own pages once its launch switch is on
// (lib/market/hooks.ts marketPaths).
const PRIVATE = new Set(["account"]);
// Read on every request, as robots.ts is: a sitemap built once kept the build's pages, articles and
// models (or the Coming Soon empty list) until the next deploy.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { content, closed } = await pageState();
  if (closed) return [];
  const paths = ["/", "/privacy", "/returns", "/complaints", ...SWITCHED_PAGES.filter((p) => !PRIVATE.has(p) && pageOn(content, p)).map((p) => `/${p}`)];
  if (pageOn(content, "experiences") && resolvePage(experiencesSchema, content, "en").learn.on) paths.push("/experiences/learn");
  // the rebuilt Experiences' kinds, each on its own page, once staff have switched them on for everyone
  // (lib/xp/kind-sitemap.ts); the sessions are read only then
  if (pageOn(content, "experiences") && xpV2Set(content)) paths.push(...xpSitemapPaths(content, (await loadRides())?.sessions ?? [], riyadhClock(new Date())));
  // the distance leaderboards (anyone may open them; the Club's Leaderboard part links them), listed with the Club
  if (pageOn(content, "club")) paths.push(BOARD_PATH);
  // race results (anyone may open them; the header's Community links them)
  paths.push(RESULTS_PATH);
  // the MMC x KAUST collection (anyone may open it; Home pins it while orders are open)
  paths.push(MERCH_PATH);
  paths.push(...tmSitemapPaths(content));
  // the Marketplace's pages, once its launch switch is on (lib/market/hooks.ts)
  if (marketplaceOn(content)) paths.push(...(await marketPaths(content)));
  // Addresses that exist in some languages only: an article staff wrote in English alone is not on
  // the Arabic Journal (lib/journal.ts toPosts), so its Arabic address is neither listed nor named.
  const missing = new Map<string, string[]>();
  if (pageOn(content, "journal")) {
    // The articles' addresses, read in English (and Arabic, to see which exist there) - the
    // dictionary-free reader, so this route does not carry every language's text
    // (lib/content-core.ts). Same rule as the Journal's pages.
    const all = { ...(content ?? {}), ...((await loadJournalContent()) ?? {}) };
    const list = (v: unknown) => (Array.isArray(v) ? v : []) as Record<string, unknown>[];
    const items = list(resolvePage(journalSchema, all, "en").posts.items);
    const inArabic = new Set(toPosts(list(resolvePage(journalSchema, all, "ar").posts.items), items).map((p) => p.slug));
    for (const p of toPosts(items, items)) {
      paths.push(`/journal/${p.slug}`);
      if (!inArabic.has(p.slug)) missing.set(`/journal/${p.slug}`, ["ar"]);
    }
  }
  if (pageOn(content, "bikes")) {
    // The catalogue's own pages; a fleet bike's tag page (/bikes/42) is never listed.
    const catalog = await loadCatalog();
    if (catalog) {
      for (const cat of topCategories(catalog)) paths.push(`/bikes/${cat.slug}`, ...subtypesOf(catalog, cat.id).map((s) => `/bikes/${cat.slug}/${s.slug}`));
      paths.push(...catalog.models.map((m) => modelPath(m, catalog.categories)));
    }
  }
  if (storeOpen(content)) {
    const [store, cats, colls] = await Promise.all([loadStore(), loadCats(), loadColls()]);
    if (store) paths.push(...storePaths(store, cats, colls, riyadhToday()));
  }
  const abs = (p: string) => `${SITE_URL}${p}`;
  return paths.flatMap((path) => {
    const skip = missing.get(path) ?? [];
    const languages = Object.fromEntries(Object.entries(languageAlternates(path, skip)).map(([k, v]) => [k, abs(v)]));
    return LOCALES.filter((l) => !skip.includes(l.code)).map((l) => ({ url: abs(langPath(path, l.code)), alternates: { languages } }));
  });
}
