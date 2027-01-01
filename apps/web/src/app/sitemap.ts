import type { MetadataRoute } from "next";
import { experiencesSchema } from "@/content/pages/experiences";
import { journalSchema } from "@/content/pages/journal";
import { PRIVACY_VERSION } from "@/content/privacy-notice";
import { resolvePage } from "@/lib/content-core";
import { toPosts } from "@/lib/journal";
import { LOCALES } from "@/i18n/locales";
import { SITE_URL, langPath, languageAlternates } from "@/lib/seo";
import { SWITCHED_PAGES, loadJournalContent, loadSiteContent, marketplaceOn, pageOn } from "@/lib/site";
import { marketPaths } from "@/lib/market/hooks";
import { pageState } from "@/lib/page-state";
import { tmSitemapPaths } from "@/lib/testimonials";
import { MERCH_PATH } from "@/lib/merch";
import { merchHomeOn } from "@/lib/merch-server";
import { loadRaces, racePath } from "@/lib/races";
import { loadRides } from "@/lib/rides";
import { loadSitemapDates, newestOf, savedAt } from "@/lib/sitemap-dates";
import { riyadhClock } from "@/lib/workshop-days";
import { xpSitemapChanged, xpSitemapPaths } from "@/lib/xp/kind-sitemap";
import { xpV2Set } from "@/lib/xp/switch";
import { loadCatalog, modelPath, modelsIn, subtypesOf, topCategories, type CatalogModel } from "@/lib/catalog";
import { loadCats, loadColls, loadStore, storeOpen } from "@/lib/store";
import { riyadhToday } from "@/lib/store-delivery";
import { storePaths } from "@/lib/store-site";

// micromobility.sa/sitemap.xml: every page a visitor can open, in every language. Addresses carry
// no language, so each language is its own ?lang= address and every entry names all sixteen
// (hreflang), which is how search engines find the Arabic, Urdu and other versions at all.
// Empty while the site is Coming Soon; afterwards it lists Home, the Privacy Notice, the pages
// staff have switched on (not the account page, which is private, nor Results and its leaderboards, for signed-in accounts only), the MMC x KAUST collection while orders are open, the Learn to ride sign-up
// while Experiences is on and staff offer lessons, the Journal's articles and the bike
// catalogue's categories, sub-types and models (never the fleet's tag pages), and the published testimonials once their
// launch switch is on (lib/testimonials.ts; never the page where one is written). The store build (2026-11-15, X11): the
// Returns and Complaints pages (open whatever the switches, as the Privacy Notice is), and, while staff have the site's own
// store open, the store, its category pages and every product's page (lib/store-site.ts storePaths); until then those
// addresses forward to the Salla shop and are none of this site's pages. The Marketplace's own pages once its launch switch is on
// (lib/market/hooks.ts marketPaths).
const PRIVATE = new Set(["account"]);
// Once the rebuilt Experiences are on, /events is their list's calendar view and names /experiences?view=calendar as its own
// address (app/[locale]/events), so it is listed only while it is a page of its own.
const twin = (p: string, content: Parameters<typeof pageOn>[0]) => p === "events" && pageOn(content, "experiences") && xpV2Set(content);
// The pages whose words are staff's own, each dated by its last save (lib/sitemap-dates.ts). The rest say no date: what
// Home, the Club and the Events page show is live, and no one date says when they last changed.
const STAFF_WRITTEN = ["about", "ambassadors", "business", "gallery", "help", "journal", "routes", "terms", "workshop"];
// Read on every request, as robots.ts is: a sitemap built once kept the build's pages, articles and
// models (or the Coming Soon empty list) until the next deploy.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Its reader comes once an hour or less, so each read below waits for a copy past its minute to be read again (`true`,
  // lib/memo.ts `settled`): taken as it was, the list told a search engine what was true at its last visit.
  await loadSiteContent(fetch, Date.now(), true); // the copy pageState reads
  const { content, closed } = await pageState();
  if (closed) return [];
  const paths = ["/", "/privacy", "/returns", "/complaints", ...SWITCHED_PAGES.filter((p) => !PRIVATE.has(p) && pageOn(content, p) && !twin(p, content)).map((p) => `/${p}`)];
  // When each address last changed, for its <lastmod>: none where no true date is known (lib/sitemap-dates.ts)
  const dates = await loadSitemapDates();
  const now = riyadhClock(new Date());
  const changed = new Map<string, string | undefined>([["/privacy", PRIVACY_VERSION], ["/experiences/learn", savedAt(dates, "experiences.learn.")]]);
  for (const p of STAFF_WRITTEN) changed.set(`/${p}`, savedAt(dates, `${p}.`, `page.${p}.`));
  if (pageOn(content, "experiences") && resolvePage(experiencesSchema, content, "en").learn.on) paths.push("/experiences/learn");
  // the rebuilt Experiences' kinds, each on its own page, once staff have switched them on for everyone
  // (lib/xp/kind-sitemap.ts)
  if (pageOn(content, "experiences")) {
    const sessions = (await loadRides(fetch, Date.now(), true))?.sessions ?? [];
    paths.push(...xpSitemapPaths(content, sessions, now));
    for (const [path, at] of xpSitemapChanged(content, sessions, now, dates)) changed.set(path, at);
  }
  // never race results nor the leaderboards (/results, /leaderboard): signed-in accounts only since 2026-12-08
  // each past race's own page, which holds none of them (lib/races.ts)
  paths.push(...(await loadRaces()).map(racePath));
  // the MMC x KAUST collection (anyone may open it), while orders are open
  if (await merchHomeOn()) paths.push(MERCH_PATH);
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
    const all = { ...(content ?? {}), ...((await loadJournalContent(fetch, Date.now(), true)) ?? {}) };
    const list = (v: unknown) => (Array.isArray(v) ? v : []) as Record<string, unknown>[];
    const items = list(resolvePage(journalSchema, all, "en").posts.items);
    const inArabic = new Set(toPosts(list(resolvePage(journalSchema, all, "ar").posts.items), items).map((p) => p.slug));
    for (const p of toPosts(items, items)) {
      paths.push(`/journal/${p.slug}`);
      if (p.date && p.date <= now.slice(0, 10)) changed.set(`/journal/${p.slug}`, p.date);
      if (!inArabic.has(p.slug)) missing.set(`/journal/${p.slug}`, ["ar"]);
    }
  }
  if (pageOn(content, "bikes")) {
    // The catalogue's own pages; a fleet bike's tag page (/bikes/42) is never listed.
    const catalog = await loadCatalog(fetch, Date.now(), true);
    if (catalog) {
      // a page that lists models last changed when the newest of them did
      const edited = (models: readonly CatalogModel[]) => newestOf(models.map((m) => dates?.models[m.id]));
      const add = (path: string, models: readonly CatalogModel[]) => { paths.push(path); changed.set(path, edited(models)); };
      changed.set("/bikes", newestOf([edited(catalog.models), savedAt(dates, "bikes.", "page.bikes.")]));
      for (const cat of topCategories(catalog)) {
        add(`/bikes/${cat.slug}`, modelsIn(catalog, cat));
        for (const s of subtypesOf(catalog, cat.id)) add(`/bikes/${cat.slug}/${s.slug}`, modelsIn(catalog, s));
      }
      for (const m of catalog.models) add(modelPath(m, catalog.categories), [m]);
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
    return LOCALES.filter((l) => !skip.includes(l.code)).map((l) => ({ url: abs(langPath(path, l.code)), lastModified: changed.get(path), alternates: { languages } }));
  });
}
