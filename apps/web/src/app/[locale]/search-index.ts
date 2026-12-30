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
import { xpWords } from "@/components/xp/xp.words";
import { bizOf } from "@/lib/biz";
import { bloodName } from "@/content/blood-words";
import { friName } from "@/content/fri-words";
import { t100Name } from "@/content/t100-words";
import { serverL } from "@/i18n/dicts";
import { kindNames, loadPastRides, type RideKind } from "@/lib/rides";
import { seasonNow } from "@/lib/season";
import type { SearchItem } from "@/lib/site-search";
import type { SiteContent } from "@/lib/site";
import { loadXpAnyone } from "@/lib/xp/load";
import { xpSearchPrices, xpSearchRides } from "@/lib/xp/search-rides";
import { plainAnswer } from "@/lib/help-answer";
import { weatherAnswers } from "@/lib/xp/weather-answers";
import { xpWeekly } from "@/lib/xp/weekly";
import { riyadhClock } from "@/lib/workshop-days";

// What the site's search looks through besides the pages' names (components/site/SiteSearch.tsx): the store's hours and
// address, where rides start, the prices, WhatsApp and the rides every visitor may see (the owner's pick 4, 2026-12-30), the
// Help answers, the About and Club questions (and the distance leaderboards with the Club), the Journal's articles and the
// Terms' clauses, in the visitor's language, from pages the visitor can open, and the Learn to ride sign-up (a page
// of Experiences' own, with no place in the menus). A server action, so it is read with the pages'
// own dictionaries; kept a minute per language, as staff edits are, and so the same for every visitor: nothing of an account
// may be in it. While the site is Coming Soon a
// visitor can open none of them, so it answers nothing (a server action can be called by anyone,
// from anywhere); staff previewing the site search it as it will be.
// The store build (2026-11-15, O06-B): while the site's own store is open, its category pages and its products, each
// product with its price and stock as the store's card writes them (lib/store-site.ts), in staff's order.

// What someone looking for lessons might type, in English and Arabic (with and without the shadda).
const LEARN_WORDS = "learn learning lesson lessons beginner beginners teach teaching training first time balance kids children adults "
  + "تعلم تعلّم تعليم درس دروس مبتدئ مبتدئين تدريب أطفال الكبار";

// What the four fixed entries are found by, in English and Arabic.
const HOURS_WORDS = "hours open opening closed close time times friday address location store shop branch map directions where visit contact "
  + "ساعات العمل مواعيد أوقات الدوام يفتح مفتوح مغلق الجمعة عنوان موقع مكان خريطة اتجاهات متجر محل وين زيارة تواصل";
const START_WORDS = "ride rides start meet meeting point location address where map directions circuit corniche jcc "
  + "جولة جولات انطلاق تجمع لقاء موقع مكان عنوان خريطة اتجاهات حلبة كورنيش وين";
const PRICE_WORDS = "price prices pricing cost costs fee fees how much rent rental pay riyal sar "
  + "سعر أسعار تكلفة رسوم كم بكم إيجار تأجير استئجار دفع ريال";
const WA_WORDS = "whatsapp whats app chat message contact phone mobile call number "
  + "واتساب واتس محادثة رسالة مراسلة تواصل هاتف جوال رقم اتصال";
const phoneText = (p: string) => p.replace(/\s/g, "").replace(/^\+966(5\d)(\d{3})(\d{4})$/, "+966 $1 $2 $3");

/** The rides every visitor may see and their prices in a line (lib/xp/search-rides.ts), or none while Experiences are closed or
 *  could not be read. */
async function rides(content: SiteContent | null, locale: string): Promise<{ items: SearchItem[]; prices: string }> {
  const x = await loadXpAnyone(locale).catch(() => null);
  if (!x) return { items: [], prices: "" };
  const words = xpWords(locale), weekly = new Set<string>(xpWeekly(await loadPastRides(), x.sessions, undefined, { member: false }, x.today).map((w) => w.kind));
  const [en, ar] = (["en", "ar"] as const).map((l) => {
    const tx = serverL(l);
    return { ...kindNames(resolvePage(experiencesSchema, content, l).dates), blood: bloodName(tx), fri: friName(tx), t100r: t100Name(tx) };
  });
  // the Friday Ride is named in a week between two dates as well (lib/xp/load.ts names it with a date alone here)
  const names: Record<RideKind, string> = { ...x.names, fri: x.names.fri || friName(serverL(locale)) };
  const also = (k: RideKind) => `${en[k]} ${ar[k]}`;
  const o = { sessions: x.sessions, names, locale, words };
  return { items: xpSearchRides({ ...o, weekly, also, today: x.today }), prices: xpSearchPrices(o) };
}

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
  // a result is one link, so an address inside an answer is left out of its line
  const qa = (rows: Sec[], href: string, values: Record<string, string> = {}) => {
    for (const x of rows) if (S(x.q)) items.push({ title: fill(S(x.q), values), text: plainAnswer(fill(S(x.a), values)), href });
  };
  const tx = serverL(L), site = resolvePage(siteSchema, content, L), c = site.contact as Sec;
  const join = (...x: string[]) => x.filter(Boolean).join(" · ");
  // Home's Find us holds both places; in Ramadan the hours are the month's, as the footer's (components/site/PublicHours.tsx)
  const ramadan = S(c.hoursRam) && seasonNow(bizOf(content).season, riyadhClock(new Date()).slice(0, 10)) === "ramadan";
  items.push({ title: tx("Opening hours and address", "ساعات العمل والعنوان"), text: join(S(c.address), S(ramadan ? c.hoursRam : c.hoursText)), href: "/#visit", words: HOURS_WORDS, first: true });
  // the circuit is not where every ride starts (the community rides meet elsewhere, lib/wed.ts): the line names Open Sports Day
  if (S(c.jccName) || S(c.jccAddress)) items.push({ title: tx("Where rides start", "نقطة انطلاق الجولات"), text: join(kindNames(resolvePage(experiencesSchema, content, L).dates).jcc, S(c.jccName), S(c.jccAddress)), href: "/#visit", words: START_WORDS, first: true });
  const xp = on("experiences") ? await rides(content, L) : null;
  if (xp) items.push({ title: tx("Prices", "الأسعار"), text: xp.prices, href: "/experiences", words: PRICE_WORDS, first: true });
  const phone = S(c.phone), wa = S((site.social as Sec).whatsapp) || (phone ? `https://wa.me/${phone.replace(/\D/g, "")}` : "");
  if (wa) items.push({ title: tx("WhatsApp", "واتساب"), text: phoneText(phone), href: wa, words: WA_WORDS, first: true, out: true });
  if (xp) items.push(...xp.items);
  if (on("help")) {
    const h = resolvePage(helpSchema, content, L);
    for (const t of HELP_TOPICS) qa(list(h.topics[t]), `/help#${t}`);
    qa(weatherAnswers(content, L, riyadhClock(new Date()).slice(0, 10)), "/help#rides");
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
    if (store) items.push(...storeSearchItems({ products: withRules(store.products, storeRules(content), riyadhToday(), Date.now()) }, L, serverLocalize(StoreT, L), cats)
      .map(({ out, ...x }): SearchItem => (out ? { ...x, gone: true } : x))); // `out` of a search item is another site
  }
  // the Marketplace's listings and shops, while its launch switch is on (lib/market/hooks.ts)
  if (on("marketplace")) items.push(...(await marketSearch(L)));
  kept.set(key, { at: Date.now(), items });
  return items;
}
