"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import SiteSearch from "@/components/site/SiteSearch";
import { menuFocus, menuKeys } from "@/components/site/menu-keys";
import { useL } from "@/i18n/TxProvider";
import { LOCALES, localeInfo } from "@/i18n/locales";
import { markPlace, returnToPlace } from "@/lib/keep-place";
import { raceDot } from "@/lib/race-dot";
import { BOOKING_URL, COMMUNITY, HEADER, NAV_LINKS, STORE_CART_URL, bookingLink, type NavLink } from "@/lib/links";
import { ArrowIcon, OutIcon } from "@/components/site/Icons";
import { bookWord, bookingsWord } from "@/components/site/Bookings.words";
import { onUnread, unreadNow } from "@/components/account/pending-any";

type NavProps = {
  locale: string;
  hidden?: string[];
  /** The words staff set for each section (Website > Whole site > Header menu), in this language. */
  labels?: Record<string, string>;
  /** The booking app and the store's cart, as staff set them. */
  booking?: string;
  cart?: string;
  /** The footer's click-to-chat address, for the phone menu; "" leaves the row out. */
  whatsapp?: string;
  /** A registration form's page: no store cart (nothing is bought there). */
  noCart?: boolean;
};

// The header from SiteNav.dc.html: logo, the site's sections in the middle, and the design's
// round icons on the end - search, language (with the one word between English and Arabic), account and the cart (the Salla store's cart);
// Book (2026-12-30) is on every page but Experiences, the booking steps under it and the booking forms; on a phone it stands in the cart's
// place, and the cart is a row of the menu. The store is another site: its links carry the outward arrow and open a tab.
// Below 1180px the sections open as a full-height dark sheet. Community opens the pages its
// riders use (links.ts, COMMUNITY); the globe opens every language the site speaks. The menu ends with Help and WhatsApp.
export default function SiteNav({ locale, hidden = [], labels = {}, booking = BOOKING_URL, cart = STORE_CART_URL, whatsapp = "", noCart = false }: NavProps) {
  const tx = useL();
  const name = (l: { key: string; en: string; ar: string }) => labels[l.key] || tx(l.en, l.ar);
  const arrow = <ArrowIcon size={18} />, out = <OutIcon size={18} />;
  const byKey = (k: string) => NAV_LINKS.find((l) => l.key === k && !hidden.includes(l.key));
  const community = COMMUNITY.pages.map(byKey).filter((l): l is NavLink => !!l);
  // The account page, once staff switch it on; until then the booking app's own account.
  const accountHref = hidden.includes("account") ? bookingLink(booking, locale) : null;
  const bookingsHref = accountHref ? (() => { try { const u = new URL(booking); u.searchParams.set("tab", "bookings"); return bookingLink(u.toString(), locale); } catch { return accountHref; } })() : null;
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(false);
  // Which menu is open, and on which page: a menu opened on one page is shut on the next.
  type Menu = "" | "community" | "lang";
  const [opened, setOpened] = useState<{ menu: Menu; at: string }>({ menu: "", at: "" });
  const menu: Menu = opened.at === path ? opened.menu : "";
  // Stable between renders (it changes only with the page), so the effect below can depend on it.
  const setMenu = useCallback((next: Menu | ((m: Menu) => Menu)) =>
    setOpened((o) => ({ menu: typeof next === "function" ? next(o.at === path ? o.menu : "") : next, at: path })), [path]);
  // A page of My Account gives way to another under the same header (app/[locale]/account/layout.tsx): Back on a phone, with
  // the sheet or the search open, must not leave it lying over the page before. Whatever is open belongs to the page it was
  // opened on, and is shut for good when that page is left (not open again on the way back to it).
  const [on, setOn] = useState(path);
  if (on !== path) { setOn(path); setOpen(false); setSearch(false); setOpened({ menu: "", at: "" }); }
  const bar = useRef<HTMLElement>(null);
  const searchBtn = useRef<HTMLButtonElement>(null);
  const burger = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const globe = useRef<HTMLButtonElement>(null);
  const langMenu = useRef<HTMLDivElement>(null);
  // The address's query and hash, taken when the language menu opens: another language is the same
  // page (/live?session=… keeps its ride), less any ?lang=, which would pick the old language again.
  const [tail, setTail] = useState("");
  const keepTail = () => {
    const q = new URLSearchParams(window.location.search);
    q.delete("lang");
    const s = q.toString(); // not q.size: Safari before 17 has none, and every query was dropped there
    setTail((s ? `?${s}` : "") + window.location.hash);
  };
  // A mouse opens Community by hovering, and the click that naturally follows must not shut it
  // again; a tap or the keyboard (no hover) toggles it. A touch screen fires hover too, for the tap
  // itself, so only a mouse's hover counts - else its own button could never close the menu.
  const hovering = useRef(false);
  // Unread updates (engagement-9): a dot on the account button, from the answer the pop-ups already ask for on every
  // page (/api/account/pending) and from what My Account and The Club read themselves (account/pending-any.ts) - the
  // header only listens, so it adds no request. The page's HTML never has the dot and stays the same for everyone (the
  // edge cache, lib/page-cache.ts); a move inside the site draws a new header, and that one has it from its first paint.
  const unread = useSyncExternalStore(onUnread, unreadNow, () => 0);
  const dot = !accountHref && unread > 0;
  // drawn in another language: back to the heading being read (keepPlace below)
  useEffect(() => { returnToPlace(); }, [locale]);
  useEffect(() => {
    if (!open) return;
    // The sheet covers the page (full review 2026-12-24, web-a11y-1): while it is open the page behind it is inert, so
    // Tab and a screen reader stay in the header and the sheet (the header's button closes it), and Escape hands the
    // focus back to that button - it was on a link of the sheet, now gone.
    const made: Element[] = [];
    for (let n: Element | null = sheet.current; n && n !== document.body; n = n.parentElement) {
      for (const sib of Array.from(n.parentElement?.children ?? [])) {
        if (sib !== n && sib !== bar.current && !sib.contains(bar.current) && !sib.hasAttribute("inert") && sib.tagName !== "SCRIPT") { sib.setAttribute("inert", ""); made.push(sib); }
      }
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (sheet.current?.contains(document.activeElement)) burger.current?.focus();
      setOpen(false);
    };
    // The sheet is the narrow screen's menu (site.css, 1180px): a screen that grows past it - an
    // iPad turned on its side - closes the sheet and lets the page scroll again.
    const narrow = window.matchMedia("(max-width: 1180px)");
    const wide = () => { if (!narrow.matches) setOpen(false); };
    document.addEventListener("keydown", esc);
    narrow.addEventListener("change", wide);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", esc); narrow.removeEventListener("change", wide); document.body.style.overflow = "";
      for (const sib of made) sib.removeAttribute("inert");
    };
  }, [open]);
  // A menu closes on Escape, on a click anywhere else, and when the page changes.
  useEffect(() => {
    if (!menu) return;
    // the language list is a menu: the keyboard starts on the language in use and the arrows move (menu-keys.ts);
    // Escape gives the focus back to the globe when it was on a language, now gone
    if (menu === "lang") menuFocus(langMenu.current);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (langMenu.current?.contains(document.activeElement)) (globe.current?.offsetParent ? globe : burger).current?.focus(); // the globe is not there on a phone's English page
      setMenu("");
    };
    const away = (e: MouseEvent) => { if (bar.current && !bar.current.contains(e.target as Node)) setMenu(""); };
    document.addEventListener("keydown", esc);
    document.addEventListener("mousedown", away);
    return () => { document.removeEventListener("keydown", esc); document.removeEventListener("mousedown", away); };
  }, [menu, setMenu]);

  // News of a race the account has not opened: a dot on Results, and on the phone's menu button (card 53, lib/race-dot.ts)
  const news = useSyncExternalStore(raceDot.hear, raceDot.get, raceDot.off) && !!byKey("results");
  const item = (l: NavLink, onClick?: () => void, tail?: React.ReactNode) => l.external
    ? <a key={l.key} href={l.href} target="_blank" rel="noopener" className="mm-nav-out" onClick={onClick}>{name(l)}{tail ? out : <OutIcon size={13} />}</a>
    : news && l.key === "results"
      ? <Link key={l.key} href={`${l.href}?via=dot`} onClick={onClick} aria-label={tx("Results, new", "النتائج، جديد")}><span className="mm-nav-new">{name(l)}<span className="mm-nav-dot" aria-hidden="true" /></span>{tail}</Link>
      : <Link key={l.key} href={l.href} onClick={onClick} aria-current={path === l.href ? "page" : undefined}>{name(l)}{tail}</Link>;
  // Book opens Experiences: not on it, nor on a ride's page or the booking steps, all under its address, nor on its calendar
  // (/events), nor on the forms that book by themselves (the Saturday ride, Petromin, the farmhouse, the lockers)
  const book = /^\/(experiences|events|saturday|petromin|farmhouse|lockers)(\/|$)/i.test(path) ? undefined : byKey("experiences");
  // More sections than the five of today, or Tagalog's and Russian's long words, leave less room for words beside the icons;
  // both together leave none (site.css, data-long)
  const wordy = locale === "ru" || locale === "tl", shown = HEADER.filter((k) => (k === COMMUNITY.key ? community.length : byKey(k))).length;
  const long = wordy && shown > 5 ? "more" : wordy || shown > 5 ? "" : undefined;
  const help = byKey("help");
  const cartWord = tx("Store cart", "سلة المتجر");
  // Another language is the same page, at the heading being read (lib/keep-place.ts); a link opened in a tab of its own leaves no note.
  const keepPlace = (e: React.MouseEvent) => { if (!(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) markPlace(); };
  const inCommunity = community.some((l) => l.href === path);
  const here = localeInfo(locale);
  // One tap between the two languages almost everybody here reads (the booking app's, 2026-12-25): العربية on an English
  // page, English on an Arabic one. A page in another language has the globe alone.
  const other = locale === "en" ? "ar" : locale === "ar" ? "en" : null;

  return (
    <>
      <a href="#mm-main" className="mm-skip">{tx("Skip to content", "الانتقال إلى المحتوى")}</a>
      <header className="mm-nav" data-book={book ? "" : undefined} data-long={long} dir={here.dir} ref={bar}>
        <Link href="/" className="mm-nav-logo" aria-label="MicroMobility">
          <img src="/site/logo-mark-dark.webp" alt="MicroMobility" width={40} height={26} />
        </Link>
        <nav className="mm-nav-links" aria-label={tx("Sections", "الأقسام")}>
          {HEADER.map((k) => {
            if (k !== COMMUNITY.key) { const l = byKey(k); return l ? item(l) : null; }
            if (!community.length) return null;
            return (
              <div key={k} className={`mm-nav-drop${menu === "community" ? " open" : ""}`}
                onPointerEnter={(e) => { if (e.pointerType !== "mouse") return; hovering.current = true; setMenu("community"); }}
                onPointerLeave={(e) => { if (e.pointerType !== "mouse") return; hovering.current = false; setMenu((m) => (m === "community" ? "" : m)); }}>
                <button type="button" aria-expanded={menu === "community"} aria-controls="mm-nav-community" aria-current={inCommunity ? "page" : undefined}
                  onClick={() => setMenu((m) => (m === "community" && !hovering.current ? "" : "community"))}>
                  {name(COMMUNITY)}
                  <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
                <div id="mm-nav-community" className="mm-nav-panel">
                  {community.map((l) => item(l, () => setMenu("")))}
                </div>
              </div>
            );
          })}
        </nav>
        <div className="mm-nav-end">
          <button ref={searchBtn} type="button" className="mm-nav-icon" title={tx("Search", "بحث")} aria-label={tx("Search", "بحث")} onClick={() => setSearch(true)}>
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.8-3.8" /></svg>
          </button>
          {other && (
            <Link href={path + (tail || "")} locale={other} hrefLang={other} lang={other} dir={localeInfo(other).dir} translate="no" className="mm-lang-sw"
              onPointerDown={keepTail} onFocus={keepTail} onClick={keepPlace}>{localeInfo(other).name}</Link>
          )}
          <div className={`mm-lang${menu === "lang" ? " open" : ""}`}>
            <button ref={globe} type="button" className="mm-nav-icon mm-nav-globe" aria-expanded={menu === "lang"} aria-controls="mm-lang-menu"
              title={tx("Language", "اللغة")} aria-label={`${tx("Language", "اللغة")}: ${here.name}`} onClick={() => { keepTail(); setMenu((m) => (m === "lang" ? "" : "lang")); }}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" /><path d="M3 12h18" />
                <g className="mm-globe-spin"><path d="M12 3a14.5 14.5 0 0 1 0 18a14.5 14.5 0 0 1 0-18" /><path d="M12 3a14.5 14.5 0 0 0 0 18" /><ellipse cx="12" cy="12" rx="4.2" ry="9" /></g>
              </svg>
            </button>
            {menu === "lang" && (
              <div ref={langMenu} id="mm-lang-menu" className="mm-lang-menu" role="menu" aria-label={tx("Language", "اللغة")} onKeyDown={menuKeys}>
                {LOCALES.map((l) => (
                  <Link key={l.code} href={path + tail} locale={l.code} hrefLang={l.html} role="menuitemradio"
                    aria-checked={l.code === locale} className={l.code === locale ? "on" : undefined} onClick={(e) => { keepPlace(e); setMenu(""); }}>
                    <bdi lang={l.html}>{l.name}</bdi>
                  </Link>
                ))}
              </div>
            )}
          </div>
          {(() => {
            // Bookings (/bookings, 2026-11-19): a ticket beside the account, as the booking app's header has; while the
            // account page is off, the booking app's own Bookings tab
            const ticket = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.6 7.6A1.6 1.6 0 0 1 5.2 6h13.6a1.6 1.6 0 0 1 1.6 1.6V10a2 2 0 0 0 0 4v2.4a1.6 1.6 0 0 1-1.6 1.6H5.2a1.6 1.6 0 0 1-1.6-1.6V14a2 2 0 0 0 0-4zM14.4 6.6v1.6M14.4 11.2v1.6M14.4 15.8v1.6" /></svg>;
            const label = bookingsWord(locale);
            return bookingsHref
              ? <a href={bookingsHref} className="mm-nav-icon mm-nav-named mm-nav-tk" title={label} aria-label={label}>{ticket}<span className="mm-nav-word">{label}</span></a>
              : <Link href="/bookings" className="mm-nav-icon mm-nav-named mm-nav-tk" title={label} aria-label={label} aria-current={path === "/bookings" ? "page" : undefined}>{ticket}<span className="mm-nav-word">{label}</span></Link>;
          })()}
          {(() => {
            const icon = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="3.6" /><path d="M5 20c1.4-3.6 4.4-5.4 7-5.4s5.6 1.8 7 5.4" /></svg>;
            const label = tx("Account", "الحساب");
            const named = dot ? tx("Account, new updates", "الحساب، تحديثات جديدة") : label;
            return accountHref
              ? <a href={accountHref} className="mm-nav-icon mm-nav-named" title={label} aria-label={label}>{icon}<span className="mm-nav-word">{label}</span></a>
              : <Link href="/account" className={`mm-nav-icon mm-nav-named${dot ? " mm-nav-unread" : ""}`} title={label} aria-label={named}>{icon}<span className="mm-nav-word">{label}</span>{dot && <span className="mm-nav-dot" aria-hidden="true" />}</Link>;
          })()}
          {!noCart && (
            <a href={cart} target="_blank" rel="noopener" className="mm-nav-icon mm-nav-named mm-nav-cart" title={cartWord} aria-label={cartWord}>
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M5.5 8.5h13L17.4 20a1.5 1.5 0 0 1-1.5 1.3H8.1A1.5 1.5 0 0 1 6.6 20L5.5 8.5z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></svg>
              <span className="mm-nav-word">{cartWord}</span>
            </a>
          )}
          {book && <Link href={book.href} className="mm-nav-book">{bookWord(locale, tx("Book", "حجز"))}</Link>}
          <button ref={burger} type="button" className={`mm-nav-burger${news ? " mm-nav-unread" : ""}`} aria-expanded={open} aria-controls="mm-nav-sheet" aria-label={tx("Menu", "القائمة")} onClick={() => setOpen((o) => !o)}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
            {news && !open && <span className="mm-nav-dot" aria-hidden="true" />}
          </button>
        </div>
      </header>
      {search && <SiteSearch locale={locale} hidden={hidden} labels={labels} onClose={() => setSearch(false)} back={searchBtn} />}
      {open && (
        <nav ref={sheet} id="mm-nav-sheet" className="mm-nav-sheet" dir={here.dir} aria-label={tx("Sections", "الأقسام")}>
          {HEADER.map((k) => {
            const close = () => setOpen(false);
            const tail = arrow;
            if (k !== COMMUNITY.key) { const l = byKey(k); return l ? item(l, close, tail) : null; }
            if (!community.length) return null;
            return (
              <div key={k} className="mm-nav-sheet-group">
                <p>{name(COMMUNITY)}</p>
                {community.map((l) => item(l, close, tail))}
              </div>
            );
          })}
          {bookingsHref
            ? <a href={bookingsHref}>{bookingsWord(locale)}{arrow}</a>
            : <Link href="/bookings" onClick={() => setOpen(false)}>{bookingsWord(locale)}{arrow}</Link>}
          {accountHref
            ? <a href={accountHref}>{tx("Account", "الحساب")}{arrow}</a>
            : <Link href="/account" onClick={() => setOpen(false)}>{tx("Account", "الحساب")}{arrow}</Link>}
          {!noCart && <a href={cart} target="_blank" rel="noopener" className="mm-sheet-cart" onClick={() => setOpen(false)}>{cartWord}{out}</a>}
          <button type="button" className="mm-sheet-lang" onClick={() => { keepTail(); setOpen(false); setMenu("lang"); }}>{tx("Language", "اللغة")}{arrow}</button>
          {help && item(help, () => setOpen(false), arrow)}
          {whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>{tx("WhatsApp", "واتساب")}{out}</a>}
        </nav>
      )}
    </>
  );
}
