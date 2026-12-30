"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { useDialogFocus } from "@/components/site/use-dialog-focus";
import { askedFor, bestOf, fold, foundAt, matchScore, type Asked } from "@/lib/fold";
import { NAV_LINKS } from "@/lib/links";
import { useL } from "@/i18n/TxProvider";
import { localeInfo } from "@/i18n/locales";
import { phrase } from "@/i18n/tx";
import { searchIndex, type SearchItem } from "@/app/[locale]/search-index";
import { ArrowIcon, CloseIcon } from "@/components/site/Icons";

// The header's search (SiteNav.dc.html): finds this site's pages by their names - in English,
// Arabic and the page's language - and by what they are about, and, below them, the answers and
// articles whose words match (app/[locale]/search-index.ts, asked for once when search opens).
// Matched as lib/fold.ts reads it: the words in any order, Arabic however it is spelled, best first.
// Pages staff have switched off are not offered.
const EXTRA = [
  { key: "privacy", href: "/privacy", ...phrase("Privacy Notice", "إشعار الخصوصية") },
  { key: "account", href: "/account", ...phrase("Account", "الحساب") },
  { key: "terms", href: "/terms", ...phrase("Terms & Conditions", "الشروط والأحكام") },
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
  events: "calendar dates schedule مواعيد فعاليات",
  results: "race results standings podium winners competition times leaderboard leaderboards ranking my results نتائج سباق مراكز فائزين منافسة المتصدرين ترتيب",
  gallery: "photos pictures صور",
  routes: "maps where to ride paths مسارات خرائط",
  journal: "blog articles news tips guides مقالات مدونة نصائح أدلة",
  testimonials: "reviews ratings stars opinions what riders say شهادات آراء تقييمات نجوم",
  privacy: "data policy personal بيانات خصوصية",
  account: "sign in login bookings profile تسجيل الدخول حجوزاتي حساب",
  terms: "conditions rules legal policy returns refund الشروط الأحكام سياسة استرجاع",
};
const MAX_ITEMS = 8;
/** Some 120 letters of an answer around what was typed, cut between words. */
const snippet = (text: string, asked: Asked) => {
  const t = text.replace(/\s+/g, " ").trim();
  const i = foundAt(t, asked);
  const gap = i > 40 ? t.indexOf(" ", i - 40) + 1 : 0;
  const start = i <= 40 ? 0 : gap > 0 && gap <= i ? gap : i - 40;
  const cut = t.lastIndexOf(" ", start + 120);
  const end = start + 120 >= t.length ? t.length : cut > Math.max(i, start) ? cut : start + 120;
  return (start ? "…" : "") + t.slice(start, end) + (end < t.length ? "…" : "");
};

// back: the button that opened the search, which takes the focus again when it closes.
// labels: the names staff set for the header's sections (SiteNav's), so a page is listed and found under the name the header shows.
export default function SiteSearch({ locale, hidden, labels = {}, onClose, back }: { locale: string; hidden: string[]; labels?: Record<string, string>; onClose: () => void; back?: RefObject<HTMLElement | null> }) {
  const tx = useL();
  const info = localeInfo(locale);
  const [q, setQ] = useState("");
  const [items, setItems] = useState<(SearchItem & { t: string; rest: string })[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useDialogFocus(box, true, { first: input, back });
  useEffect(() => {
    let gone = false;
    searchIndex(locale).then((x) => { if (!gone) setItems(x.map((i) => ({ ...i, t: fold(i.title), rest: fold(`${i.text} ${i.words ?? ""}`) }))); }).catch(() => {});
    return () => { gone = true; };
  }, [locale]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  const pages = [...NAV_LINKS, ...EXTRA].filter((p) => !hidden.includes(p.key));
  const asked = askedFor(q);
  const found = q.trim() ? bestOf(pages, (p) => matchScore(asked, fold(`${labels[p.key] ?? ""} ${p.en} ${p.ar} ${tx(p.en, p.ar)}`), fold(WORDS[p.key] ?? ""))) : pages;
  const answers = asked.all.length > 1 ? bestOf(items, (x) => matchScore(asked, x.t, x.rest)).slice(0, MAX_ITEMS) : [];
  return (
    <div ref={box} className="mm-search" role="dialog" aria-modal="true" aria-label={tx("Search", "بحث")} dir={info.dir}>
      <div className="mm-search-box">
        <div className="mm-search-row">
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.8-3.8" /></svg>
          <input dir="auto" ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx("Search the site", "ابحث في الموقع")} aria-label={tx("Search the site", "ابحث في الموقع")} />
          <button type="button" onClick={onClose} aria-label={tx("Close", "إغلاق")}><CloseIcon size={20} /></button>
        </div>
        <div className="mm-search-list">
          {found.length === 0 && answers.length === 0 ? <p>{tx("Nothing found.", "لا نتائج.")}</p> : found.map((p) => (
            <a key={p.key} href={p.href} onClick={onClose}>{labels[p.key] || tx(p.en, p.ar)}<ArrowIcon size={16} /></a>
          ))}
          {answers.length > 0 && (
            <>
              <p className="mm-search-h">{tx("Answers and articles", "إجابات ومقالات")}</p>
              {answers.map((x, i) => (
                <a key={x.href + i} href={x.href} onClick={onClose} className="mm-search-item">
                  <span><strong>{x.title}</strong>{x.text && <small>{snippet(x.text, asked)}</small>}</span>
                  <ArrowIcon size={16} />
                </a>
              ))}
            </>
          )}
        </div>
      </div>
      <button type="button" className="mm-search-scrim" aria-label={tx("Close", "إغلاق")} onClick={onClose} />
    </div>
  );
}
