"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useDialogFocus } from "@/components/site/use-dialog-focus";
import { askedFor, bestOf, fold, matchScore } from "@/lib/fold";
import { NAV_LINKS } from "@/lib/links";
import { useL, useLocalize } from "@/i18n/TxProvider";
import { localeInfo } from "@/i18n/locales";
import { phrase } from "@/i18n/tx";
import { searchIndex } from "@/app/[locale]/search-index";
import { folded, snippet, type FoldedItem } from "@/lib/site-search";
import { ArrowIcon, BackIcon, CloseIcon, OutIcon } from "@/components/site/Icons";
import { Amt } from "@/components/store/bits";
import BidiText from "@/components/store/BidiText";
import { T as W1 } from "@/components/store/w1.text";
import { findProducts } from "@/lib/sx-B1-search";
import AlsoLine from "@/components/site/AlsoLine";
import { T as SHOP } from "@/components/site/shop.text";
import { alsoCount, alsoShown } from "@/lib/shell-r2";

// The site's search (SiteNav.dc.html): finds this site's pages by their names - in English,
// Arabic and the page's language - and by what they are about, with them the rides, the hours, the prices and WhatsApp, and,
// below, the answers and articles whose words match (app/[locale]/search-index.ts, asked for once when search opens).
// Matched as lib/fold.ts reads it: the words in any order, Arabic however it is spelled, best first.
// The calendar is still found by the name it had, Events, in every language.
// Pages staff have switched off are not offered. It is the header's dialog, and a field of its own on the not-found page.
// The store build (2026-11-15): the Returns and Complaints pages (L12), and, while the site's own store is open, its category
// pages and products in a group of their own, each product with its price and stock (O06-B), found the way a shopper types
// (lib/sx-B1-search.ts: Arabic written any of its ways, Arabic and English words for one thing, a slip of the finger). On a
// phone the dialog is a page of its own over the whole screen, with its own Back at the start (SM11-B, P23, N26).
const EXTRA = [
  { key: "privacy", href: "/privacy", ...phrase("Privacy Notice", "إشعار الخصوصية") },
  { key: "account", href: "/account", ...phrase("Account", "الحساب") },
  { key: "terms", href: "/terms", ...phrase("Terms & Conditions", "الشروط والأحكام") },
  { key: "returns", href: "/returns", en: W1.en.returnsTitle, ar: W1.ar.returnsTitle },
  { key: "complaints", href: "/complaints", en: W1.en.complaints, ar: W1.ar.complaints },
];
const WORDS: Record<string, string> = {
  store: "shop buy bikes accessories helmet gear متجر شراء دراجات إكسسوارات",
  bikes: "catalogue catalog models specs specifications road mountain hybrid gravel kids carbon موديلات مواصفات طريق جبلية هجينة أطفال",
  experiences: "rides rental rent book bike session circuit jcc sports day تأجير حجز جولة حلبة دراجة يوم الرياضة",
  workshop: "service repair maintenance fix tune صيانة إصلاح ورشة",
  club: "membership members community credits عضوية أعضاء مجتمع رصيد",
  ambassadors: "code referral points rewards رمز نقاط سفير مكافآت",
  business: "corporate company companies fleet events b2b شركات أسطول فعاليات",
  about: "contact address hours location map jobs careers team تواصل عنوان ساعات موقع وظائف فريق",
  help: "faq warranty support question returns الضمان أسئلة دعم مساعدة",
  events: "events calendar dates schedule مواعيد الفعاليات",
  results: "race results standings podium winners competition times leaderboard leaderboards ranking my results نتائج سباق مراكز فائزين منافسة المتصدرين ترتيب",
  gallery: "photos pictures صور",
  routes: "maps where to ride paths مسارات خرائط",
  journal: "blog articles news tips guides مقالات مدونة نصائح أدلة",
  testimonials: "reviews ratings stars opinions what riders say شهادات آراء تقييمات نجوم",
  marketplace: "used second hand pre-owned pre-loved buy sell selling listings gear bikes مستعمل مستعملة بيع شراء سوق إعلانات أغراض",
  privacy: "data policy personal بيانات خصوصية",
  account: "sign in login bookings profile تسجيل الدخول حجوزاتي حساب",
  terms: "conditions rules legal policy returns refund الشروط الأحكام سياسة استرجاع",
  returns: "return returns refund exchange money back policy إرجاع استرجاع استبدال استرداد سياسة",
  complaints: "complaint complain problem issue wrong report شكوى شكاوى مشكلة بلاغ",
};
const MAX_PRODUCTS = 6;
const inStore = (x: { href: string }) => x.href === "/store" || x.href.startsWith("/store/");
const MAX_ITEMS = 8;

type Rows = { locale: string; hidden: string[]; labels?: Record<string, string> };

/** What a search finds, as rows. `items`: the answers, null until they are in (nothing is "not found" before that). `all`: every
 *  page is listed while nothing is typed (the dialog). */
function Found({ locale, hidden, labels = {}, q, items, all, onClose }: Rows & { q: string; items: FoldedItem[] | null; all?: boolean; onClose?: () => void }) {
  const tx = useL();
  const pages = [...NAV_LINKS, ...EXTRA].filter((p) => !hidden.includes(p.key));
  const name = (p: { key: string; en: string; ar: string }) => labels[p.key] || tx(p.en, p.ar);
  const words = (k: string) => `${WORDS[k] ?? ""} ${k === "help" && hidden.includes("about") ? WORDS.about : k === "events" ? tx("Events", "الفعاليات") : ""}`; // Help answers for About while it is off; the calendar by the name it had
  const w = useLocalize(W1), sh = useLocalize(SHOP);
  const products = useMemo(() => findProducts((items ?? []).filter(inStore), q).slice(0, MAX_PRODUCTS), [items, q]);
  // B09-A (staging): the Marketplace's count for the same words, under the store's products (api/also), asked once the
  // typing pauses; only while the Marketplace's switch is on and the site's own store lists products here
  const mkOn = !hidden.includes("marketplace") && !!items?.some(inStore);
  const [also, setAlso] = useState<{ q: string; n: number; more: boolean } | null>(null);
  const typed = q.trim();
  useEffect(() => {
    if (!mkOn || typed.length < 2) return;
    let gone = false;
    const t = setTimeout(() => {
      fetch(`/api/also?q=${encodeURIComponent(typed)}`).then((r) => (r.ok ? r.json() : null))
        .then((d: { market?: unknown; more?: unknown } | null) => { if (!gone) setAlso({ q: typed, n: typeof d?.market === "number" ? d.market : 0, more: d?.more === true }); }).catch(() => {});
    }, 350);
    return () => { gone = true; clearTimeout(t); };
  }, [mkOn, typed]);
  const alsoN = also && also.q === typed ? also.n : null, alsoOn = mkOn && alsoShown(typed, alsoN);
  const asked = askedFor(q), blank = !typed;
  if (blank && !all) return null;
  // a page found by its name, then the direct answers, then a page found by what it is about, then the rest
  const inName = (p: { key: string; en: string; ar: string }) => fold(`${name(p)} ${p.en} ${p.ar}`);
  const found = blank ? pages : bestOf(pages, (p) => matchScore(asked, inName(p), fold(words(p.key))));
  const named = blank ? pages : found.filter((p) => matchScore(asked, inName(p)) >= 3), about = found.filter((p) => !named.includes(p));
  const hits = asked.all.length > 1 ? bestOf((items ?? []).filter((x) => !inStore(x)), (x) => matchScore(asked, x.t, x.rest)) : [];
  const direct = hits.filter((x) => x.first); // best first, so the Friday Ride before the hours that say Friday
  const answers = hits.filter((x) => !x.first).slice(0, MAX_ITEMS);
  const page = (p: { key: string; href: string; en: string; ar: string }) => <a key={p.key} href={p.href} onClick={onClose}>{name(p)}<ArrowIcon size={16} /></a>;
  const answer = (x: FoldedItem) => (
    <a key={x.href + x.title} href={x.href} onClick={onClose} className="mm-search-item" {...(x.out ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      <span><strong>{x.title}</strong>{x.text && <small>{x.out ? <bdi dir="ltr">{x.text}</bdi> : x.first ? x.text : snippet(x.text, asked)}</small>}</span>
      {x.out ? <OutIcon size={16} /> : <ArrowIcon size={16} />}
    </a>
  );
  return (
    <div className="mm-search-list">
      {items && !named.length && !about.length && !hits.length && !products.length && !alsoOn && <p>{tx("Nothing found.", "لا نتائج.")}</p>}
      {named.map(page)}
      {direct.map(answer)}
      {about.map(page)}
      {products.length > 0 && (
        <>
          <p className="mm-search-h">{w.products}</p>
          {products.map((x) => (
            <a key={x.href} href={x.href} onClick={onClose} className="mm-search-item">
              <span>
                <strong><BidiText text={x.title} locale={locale} /></strong>
                {x.price ? (
                  <span className="mm-search-facts"><Amt>{x.price}</Amt>{x.stock && <small className={x.gone ? "is-out" : undefined}>{x.stock}</small>}</span>
                ) : x.text && <small>{x.text}</small>}
              </span>
              <ArrowIcon size={16} />
            </a>
          ))}
        </>
      )}
      {alsoOn && <AlsoLine where="market" q={typed} label={sh.alsoMarket(alsoCount(alsoN, also?.more === true))} onClick={onClose} />}
      {answers.length > 0 && <><p className="mm-search-h">{tx("Answers and articles", "إجابات ومقالات")}</p>{answers.map(answer)}</>}
    </div>
  );
}

const Glass = ({ className }: { className?: string }) => <svg className={className} viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.8-3.8" /></svg>;

/** The search open on a page (the not-found page, the owner's pick 110): its answers are asked for when the field is first used. */
export function SearchField(p: Rows) {
  const tx = useL();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<FoldedItem[] | null>(null);
  const asked = useRef(false);
  const ask = () => {
    if (asked.current) return;
    asked.current = true;
    searchIndex(p.locale).then((x) => setItems(folded(x))).catch(() => { asked.current = false; setItems([]); });
  };
  const label = tx("Search the site", "البحث في الموقع");
  return (
    <div className="mm-search-in" role="search" aria-label={tx("Search", "بحث")}>
      <label className="mm-search-row">
        <Glass />
        <input dir="auto" type="search" enterKeyHint="search" value={q} onFocus={ask} onChange={(e) => { ask(); setQ(e.target.value); }}
          // the results are in the page under the field: the keyboard's Search key closes the keyboard that covers them
          onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur(); }}
          placeholder={label} aria-label={label} />
      </label>
      <Found locale={p.locale} hidden={p.hidden} labels={p.labels} q={q} items={items} />
    </div>
  );
}

// back: the button that opened the search, which takes the focus again when it closes.
// labels: the names staff set for the header's sections (SiteNav's), so a page is listed and found under the name the header shows.
export default function SiteSearch({ locale, hidden, labels = {}, onClose, back }: Rows & { onClose: () => void; back?: RefObject<HTMLElement | null> }) {
  const tx = useL();
  const info = localeInfo(locale);
  const [q, setQ] = useState("");
  const [items, setItems] = useState<FoldedItem[] | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useDialogFocus(box, true, { first: input, back });
  useEffect(() => {
    let gone = false;
    searchIndex(locale).then((x) => { if (!gone) setItems(folded(x)); }).catch(() => { if (!gone) setItems([]); });
    return () => { gone = true; };
  }, [locale]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div ref={box} className="mm-search" role="dialog" aria-modal="true" aria-label={tx("Search", "بحث")} dir={info.dir}>
      <div className="mm-search-box">
        <div className="mm-search-row">
          <button type="button" className="mm-search-back" onClick={onClose} aria-label={tx("Back", "رجوع")}><BackIcon size={22} /></button>
          <Glass className="mm-search-mag" />
          <input dir="auto" ref={input} enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx("Search the site", "البحث في الموقع")} aria-label={tx("Search the site", "البحث في الموقع")} />
          <button type="button" className="mm-search-x" onClick={onClose} aria-label={tx("Close", "إغلاق")}><CloseIcon size={20} /></button>
        </div>
        <Found locale={locale} hidden={hidden} labels={labels} q={q} items={items} all onClose={onClose} />
      </div>
      <button type="button" className="mm-search-scrim" aria-label={tx("Close", "إغلاق")} onClick={onClose} />
    </div>
  );
}
