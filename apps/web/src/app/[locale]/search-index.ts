"use server";

import { journalState } from "@/components/journal/journal-data";
import { T as StoreT } from "@/components/store/Store.text";
import { aboutSchema } from "@/content/pages/about";
import { clubSchema } from "@/content/pages/club";
import { experiencesSchema } from "@/content/pages/experiences";
import { HELP_TOPICS, helpSchema } from "@/content/pages/help";
import { siteSchema } from "@/content/pages/site";
import { termsSchema } from "@/content/pages/terms";
import { asLocale, resolvePage } from "@/lib/content";
import { fill } from "@/lib/fill";
import { marketSearch } from "@/lib/market/hooks";
import { pageState } from "@/lib/page-state";
import { loadCats, loadStore, storeOpen } from "@/lib/store";
import { riyadhToday } from "@/lib/store-delivery";
import { storeRules, withRules } from "@/lib/store-rules";
import { storeSearchItems } from "@/lib/store-site";
import { serverLocalize } from "@/i18n/dicts";
import { boardWords } from "@/components/leaderboard/Leaderboard.words";
import { rsecWords } from "@/components/results/ResultsSection.words";
import { BOARD_PATH } from "@/lib/distance-board";
import { merchWords } from "@/components/merch/Merch.words";
import { MERCH_PATH } from "@/lib/merch";
import { merchHomeOn } from "@/lib/merch-server";
import { surveyWords } from "@/components/survey/Survey.words";
import { SURVEY_PATH, tx as surveyTx } from "@/lib/survey";
import { surveyPublic } from "@/lib/survey-server";

// What the header's search looks through besides the pages' names (components/site/SiteSearch.tsx):
// the Help answers, the About and Club questions (and the distance leaderboards with the Club), the Journal's articles and the Terms' clauses,
// in the visitor's language, from pages the visitor can open, and the Learn to ride sign-up (a page
// of Experiences' own, with no place in the menus). A server action, so it is read with the pages'
// own dictionaries; kept a minute per language, as staff edits are. While the site is Coming Soon a
// visitor can open none of them, so it answers nothing (a server action can be called by anyone,
// from anywhere); staff previewing the site search it as it will be.
// The store build (2026-11-15, O06-B): while the site's own store is open, its category pages and its products, each
// product with its price and stock as the store's card writes them (lib/store-site.ts), in staff's order.
/** `words`: more words it is found by, never shown. `price` and `stock`: a product's, written; `out` when it is sold out. */
export type SearchItem = { title: string; text: string; href: string; words?: string; price?: string; stock?: string; out?: boolean };

// What someone looking for lessons might type, in English and Arabic (with and without the shadda).
const LEARN_WORDS = "learn learning lesson lessons beginner beginners teach teaching training first time balance kids children adults "
  + "تعلم تعلّم تعليم درس دروس مبتدئ مبتدئين تدريب أطفال الكبار";

type Sec = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v : "");
const list = (v: unknown) => (Array.isArray(v) ? (v as Sec[]) : []);
const kept = new Map<string, { at: number; items: SearchItem[] }>();

export async function searchIndex(locale: string): Promise<SearchItem[]> {
  const L = asLocale(locale);
  const { content, closed, previewing, hidden } = await pageState();
  if (closed && !previewing) return [];
  const key = `${L}|${hidden.join(",")}`;
  const hit = kept.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.items;
  const on = (p: string) => !hidden.includes(p);
  const items: SearchItem[] = [];
  const qa = (rows: Sec[], href: string, values: Record<string, string> = {}) => {
    for (const x of rows) if (S(x.q)) items.push({ title: fill(S(x.q), values), text: fill(S(x.a), values), href });
  };
  if (on("help")) {
    const h = resolvePage(helpSchema, content, L);
    for (const t of HELP_TOPICS) qa(list(h.topics[t]), t === "faq" ? "/help" : `/help#${t}`);
  }
  if (on("about")) {
    const hours = S(resolvePage(siteSchema, content, L).contact.hoursText);
    qa(list(resolvePage(aboutSchema, content, L).faq.items), "/about", { hours });
  }
  if (on("club")) {
    qa(list(resolvePage(clubSchema, content, L).faq.items), "/club");
    // the leaderboards (2026-11-27; Results > Leaderboards since 2026-12-08), found by their boards' names in the visitor's
    // language
    const w = boardWords(L), rw = rsecWords(L);
    items.push({ title: w.title, text: [w.longest, w.month, w.lifetime, w.year, rw.rides_month, rw.streak].join(" · "), href: BOARD_PATH, words: `${w.lbT} leaderboard leaderboards ranking distance km longest rides streak saturday results` });
  }
  // the MMC x KAUST collection (2026-12-02), while orders are open
  if (await merchHomeOn()) {
    const w = merchWords(L);
    items.push({ title: w.title, text: w.hmText, href: MERCH_PATH, words: `${w.tee} ${w.hoodie} merch shirt tshirt t-shirt hoodie kaust mmc store shop تيشيرت هودي` });
  }
  // the featured survey (2026-12-07), while it is open, for everyone and shown before sign-in
  const sv = await surveyPublic();
  if (sv && !sv.closed && sv.audience === "all" && sv.signedOut) {
    const w = surveyWords(L);
    items.push({ title: surveyTx(sv.card.title, L) || surveyTx(sv.title, L, w.cardTitle), text: surveyTx(sv.pop.text, L, w.popText), href: SURVEY_PATH, words: `${w.title} survey feedback questionnaire opinion استبيان استطلاع رأي` });
  }
  if (on("experiences")) {
    const l = resolvePage(experiencesSchema, content, L).learn;
    if (l.on) items.push({ title: l.eyebrow || l.title, text: l.taking ? l.teaserText : l.closedText, href: "/experiences/learn", words: LEARN_WORDS });
  }
  if (on("journal")) {
    const { posts } = await journalState(L);
    for (const p of posts) items.push({ title: p.title, text: p.excerpt, href: `/journal/${p.slug}` });
  }
  if (on("terms")) {
    for (const c of list(resolvePage(termsSchema, content, L).clauses.items)) if (S(c.title)) items.push({ title: S(c.title), text: S(c.body).replace(/^- /gm, ""), href: "/terms" });
  }
  if (storeOpen(content)) {
    const [store, cats] = await Promise.all([loadStore(), loadCats()]);
    // "Only N left" as the store's cards say it (store.showStock)
    if (store) items.push(...storeSearchItems({ products: withRules(store.products, storeRules(content), riyadhToday(), Date.now()) }, L, serverLocalize(StoreT, L), cats));
  }
  // the Marketplace's listings and shops, while its launch switch is on (lib/market/hooks.ts)
  if (on("marketplace")) items.push(...(await marketSearch(L)));
  kept.set(key, { at: Date.now(), items });
  return items;
}
