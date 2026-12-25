"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import SiteSearch from "@/components/site/SiteSearch";
import { menuFocus, menuKeys } from "@/components/site/menu-keys";
import { useL } from "@/i18n/TxProvider";
import { LOCALES, localeInfo } from "@/i18n/locales";
import { raceDot } from "@/lib/race-dot";
import { BOOKING_URL, COMMUNITY, HEADER, NAV_LINKS, STORE_CART_URL, bookingLink, type NavLink } from "@/lib/links";
import { ArrowIcon } from "@/components/site/Icons";
import { useCart, useHydrated } from "@/components/store/useCart";
import SavedLink from "@/components/store/SavedLink";
import { cartCount } from "@/lib/cart";
import { fill } from "@/i18n/tx";
import "./sx-B1-nav.css";
import { bookingsWord } from "@/components/site/Bookings.words";
import UnreadBadge from "@/components/market/UnreadBadge";
import { MK_SELL } from "@/lib/market/core";
import { T as SHOP } from "@/components/site/shop.text";
import { useLocalize } from "@/i18n/TxProvider";
import { PRE_OWNED_HREF } from "@/lib/store-r2";
import "./shop-menu.css";
import { onUnread, unreadNow } from "@/components/account/pending-any";

type NavProps = {
  locale: string;
  hidden?: string[];
  /** The words staff set for each section (Website > Whole site > Header menu), in this language. */
  labels?: Record<string, string>;
  /** The booking app and the store's cart, as staff set them. */
  booking?: string;
  cart?: string;
  /** The site's own store is open (lib/store-core.ts storeOpen): Store and the cart are its pages, the cart with its count. */
  shop?: boolean;
  /** A registration form's page: no store cart (nothing is bought there). */
  noCart?: boolean;
  /** staging: the Shop menu's Trade in row, a WhatsApp chat with the store (lib/store-sections.ts waNumber), "" for none. */
  trade?: string;
};

// The header from SiteNav.dc.html: logo, the site's sections in the middle, and the design's
// round icons on the end - search, language (with the one word between English and Arabic), account and the cart (the Salla store's cart);
// below 1180px the sections open as a full-height dark sheet. Community opens the pages its
// riders use (links.ts, COMMUNITY); the globe opens every language the site speaks.
// On every screen (the user, 2026-11-18: "do all", SM11-B, P12): each round icon is a 44px target; below 360px the globe
// leaves the bar for the menu, so the rest keep theirs; a section is marked where its pages are (the Store on a category
// page or a product too).
export default function SiteNav({ locale, hidden = [], labels = {}, booking = BOOKING_URL, cart = STORE_CART_URL, shop = false, noCart = false, trade = "" }: NavProps) {
  const tx = useL();
  const sw = useLocalize(SHOP);
  const name = (l: { key: string; en: string; ar: string }) => labels[l.key] || tx(l.en, l.ar);
  const arrow = <ArrowIcon size={18} />;
  const byKey = (k: string) => NAV_LINKS.find((l) => l.key === k && !hidden.includes(l.key));
  const community = COMMUNITY.pages.map(byKey).filter((l): l is NavLink => !!l);
  // The account page, once staff switch it on; until then the booking app's own account.
  const accountHref = hidden.includes("account") ? bookingLink(booking, locale) : null;
  const bookingsHref = accountHref ? (() => { try { const u = new URL(booking); u.searchParams.set("tab", "bookings"); return bookingLink(u.toString(), locale); } catch { return accountHref; } })() : null;
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(false);
  // Which menu is open, and on which page: a menu opened on one page is shut on the next.
  type Menu = "" | "community" | "lang" | "shop";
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
  const shopBtn = useRef<HTMLButtonElement>(null);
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
    // The sheet is the narrow screen's menu (site.css, 1180px; 1319px for a bar of eight or more sections): a screen
    // that grows past it - an iPad turned on its side - closes the sheet and lets the page scroll again.
    const narrow = window.matchMedia(`(max-width: ${bar.current?.classList.contains("mm-nav-8") ? 1319 : 1180}px)`);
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
    // Escape gives the focus back to the button that opened the menu: the Shop panel sits apart from its button, and
    // the globe when the focus was on a language, now gone
    if (menu === "lang") menuFocus(langMenu.current);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (menu === "shop") shopBtn.current?.focus();
      else if (langMenu.current?.contains(document.activeElement)) (globe.current?.offsetParent ? globe : burger).current?.focus(); // the globe is not there on a phone's English page
      setMenu("");
    };
    const away = (e: MouseEvent) => { if (bar.current && !bar.current.contains(e.target as Node)) setMenu(""); };
    document.addEventListener("keydown", esc);
    document.addEventListener("mousedown", away);
    return () => { document.removeEventListener("keydown", esc); document.removeEventListener("mousedown", away); };
  }, [menu, setMenu]);

  // News of a race the account has not opened: a dot on Results, and on the phone's menu button (card 53, lib/race-dot.ts)
  const news = useSyncExternalStore(raceDot.hear, raceDot.get, raceDot.off) && !!byKey("results");
  const isAt = (href: string) => path === href || (href !== "/" && path.startsWith(`${href}/`));
  const item = (l: NavLink, onClick?: () => void, tail?: React.ReactNode) => l.external && !(shop && l.key === "store")
    ? <a key={l.key} href={l.href} onClick={onClick}>{name(l)}{tail}</a>
    : news && l.key === "results"
      ? <Link key={l.key} href={`${l.href}?via=dot`} onClick={onClick} aria-label={tx("Results, new", "النتائج، جديد")}><span className="mm-nav-new">{name(l)}<span className="mm-nav-dot" aria-hidden="true" /></span>{tail}</Link>
      : <Link key={l.key} href={l.href} onClick={onClick} aria-current={isAt(l.href) ? "page" : undefined}>{name(l)}{tail}</Link>;
  const inCommunity = community.some((l) => isAt(l.href));
  const here = localeInfo(locale);
  // staging (B01-D, the owner's pick 2026-12-01): with the site's own store open, Store and the Marketplace are one Shop
  // section opening a centred panel - Store, Pre-owned (the store's certified pre-owned products), Marketplace and Sell
  // an item (only while the Marketplace's switch is on), Trade in (WhatsApp, where the site has a number). Each row keeps
  // its own page. While the store is closed (it forwards to the Salla shop) the header keeps main's two links.
  const mkOn = !!byKey("marketplace");
  const shopRows: { key: string; href: string; label: string; icon: ShopIconName; out?: boolean; badge?: boolean }[] = shop ? [
    { key: "store", href: "/store", label: labels.store || sw.store, icon: "bag" },
    { key: "preowned", href: PRE_OWNED_HREF, label: sw.preowned, icon: "badge" },
    // the custom bike designer (staging, 2026-12-01): a DA54 in the customer's own paint, sent for a quote
    { key: "custom", href: "/custom-bike", label: sw.customBike, icon: "brush" },
    ...(mkOn ? [
      { key: "marketplace", href: "/marketplace", label: labels.marketplace || sw.marketplace, icon: "people" as const, badge: true },
      { key: "sell", href: MK_SELL, label: sw.sell, icon: "tag" as const },
    ] : []),
    ...(trade ? [{ key: "trade", href: trade, label: sw.tradeIn, icon: "swap" as const, out: true }] : []),
  ] : [];
  const header = shop ? HEADER.filter((k) => k !== "marketplace").map((k) => (k === "store" ? "shop" : k)) : HEADER;
  // the sections the bar shows (a section whose link is off is not drawn)
  const sections = header.filter((k) => k === "shop" || (k === COMMUNITY.key ? community.length > 0 : !!byKey(k))).length;
  const inShop = path === "/store" || path.startsWith("/store/") || path === "/marketplace" || path.startsWith("/marketplace/") || path === "/custom-bike";
  const shopRow = (r: (typeof shopRows)[number], onClick: () => void, where: "header" | "sheet", tail?: React.ReactNode) => {
    const body = <><span className="mm-shop-ic" aria-hidden="true"><ShopIcon name={r.icon} /></span><span className="mm-shop-t">{r.label}</span>{r.badge && <UnreadBadge where={where} />}{tail}</>;
    if (r.out) return <a key={r.key} href={r.href} target="_blank" rel="noopener noreferrer" onClick={onClick}>{body}</a>;
    const at = r.key === "preowned" ? false : r.key === "store" ? path === "/store" || (path.startsWith("/store/") && !path.startsWith("/store/saved")) : isAt(r.href);
    return <Link key={r.key} href={r.href} onClick={onClick} aria-current={at ? "page" : undefined}>{body}</Link>;
  };
  // One tap between the two languages almost everybody here reads (the booking app's, 2026-12-25): العربية on an English
  // page, English on an Arabic one. A page in another language has the globe alone.
  const other = locale === "en" ? "ar" : locale === "ar" ? "en" : null;

  return (
    <>
      <a href="#mm-main" className="mm-skip">{tx("Skip to content", "الانتقال إلى المحتوى")}</a>
      <header className={`mm-nav${sections >= 8 ? " mm-nav-8" : ""}`} dir={here.dir} ref={bar}>
        <Link href="/" className="mm-nav-logo" aria-label="Micromobility">
          <img src="/site/logo-mark-dark.png" alt="Micromobility" width={40} height={26} />
        </Link>
        {/* staging: with the site's own store open, Store and the Marketplace are one Shop section; a bar of eight or more
            sections opens as the sheet up to 1319px and sits between the logo and the icons up to 1599px (site.css), with
            room for the sixth icon (Saved) when the store is open */}
        <nav className={`mm-nav-links${sections >= 8 ? ` mm-nav-links-8${shop ? " mm-nav-links-shop" : ""}` : ""}`} aria-label={tx("Sections", "الأقسام")}>
          {header.map((k) => {
            if (k === "shop") {
              const shopName = labels.shop || sw.shop;
              return (
                <div key={k} className={`mm-nav-drop mm-shop${menu === "shop" ? " open" : ""}`}>
                  <button ref={shopBtn} type="button" aria-expanded={menu === "shop"} aria-controls="mm-nav-shop" aria-current={inShop ? "page" : undefined}
                    onClick={() => setMenu((m) => (m === "shop" ? "" : "shop"))}>
                    {shopName}
                    <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                  <div id="mm-nav-shop" className="mm-shop-panel" role="group" aria-label={shopName}>
                    {shopRows.map((r) => shopRow(r, () => setMenu(""), "header"))}
                  </div>
                </div>
              );
            }
            // the Marketplace's link carries its inbox's unread number (components/market/UnreadBadge.tsx)
            if (k !== COMMUNITY.key) { const l = byKey(k); return l ? item(l, undefined, k === "marketplace" ? <UnreadBadge where="header" /> : undefined) : null; }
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
              onPointerDown={keepTail} onFocus={keepTail}>{localeInfo(other).name}</Link>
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
                    aria-checked={l.code === locale} className={l.code === locale ? "on" : undefined} onClick={() => setMenu("")}>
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
              ? <a href={bookingsHref} className="mm-nav-icon mm-nav-tk" title={label} aria-label={label}>{ticket}</a>
              : <Link href="/bookings" className="mm-nav-icon mm-nav-tk" title={label} aria-label={label} aria-current={path === "/bookings" ? "page" : undefined}>{ticket}</Link>;
          })()}
          {(() => {
            const icon = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="3.6" /><path d="M5 20c1.4-3.6 4.4-5.4 7-5.4s5.6 1.8 7 5.4" /></svg>;
            const label = tx("Account", "الحساب");
            const named = dot ? tx("Account, new updates", "الحساب، تحديثات جديدة") : label;
            return accountHref
              ? <a href={accountHref} className="mm-nav-icon" title={label} aria-label={label}>{icon}</a>
              : <Link href="/account" className={`mm-nav-icon${dot ? " mm-nav-unread" : ""}`} title={label} aria-label={named}>{icon}{dot && <span className="mm-nav-dot" aria-hidden="true" />}</Link>;
          })()}
          {shop && !noCart && <SavedLink />}
          {noCart ? null : shop ? <CartLink /> : (
            <a href={cart} className="mm-nav-icon" title={tx("Cart", "السلة")} aria-label={tx("Cart", "السلة")}>{CART_ICON}</a>
          )}
          <button ref={burger} type="button" className={`mm-nav-burger${news ? " mm-nav-unread" : ""}`} aria-expanded={open} aria-controls="mm-nav-sheet" aria-label={tx("Menu", "القائمة")} onClick={() => { keepTail(); setOpen((o) => !o); }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
            {news && !open && <span className="mm-nav-dot" aria-hidden="true" />}
          </button>
        </div>
      </header>
      {search && <SiteSearch locale={locale} hidden={hidden} labels={labels} onClose={() => setSearch(false)} back={searchBtn} />}
      {open && (
        <nav ref={sheet} id="mm-nav-sheet" className={`mm-nav-sheet${sections >= 8 ? " mm-nav-sheet-8" : ""}`} dir={here.dir} aria-label={tx("Sections", "الأقسام")}>
          {header.map((k) => {
            const close = () => setOpen(false);
            const tail = arrow;
            if (k === "shop") return (
              <div key={k} className="mm-nav-sheet-group mm-shop-sheet">
                <p>{labels.shop || sw.shop}</p>
                {shopRows.map((r) => shopRow(r, close, "sheet", tail))}
              </div>
            );
            if (k !== COMMUNITY.key) { const l = byKey(k); return l ? item(l, close, k === "marketplace" ? <><UnreadBadge where="sheet" />{tail}</> : tail) : null; }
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
          <details className="mm-nav-sheet-lang">
            <summary>{tx("Language", "اللغة")}<bdi lang={here.html}>{here.name}</bdi></summary>
            {LOCALES.map((l) => (
              <Link key={l.code} href={path + tail} locale={l.code} hrefLang={l.html} aria-current={l.code === locale ? "true" : undefined} onClick={() => setOpen(false)}>
                <bdi lang={l.html}>{l.name}</bdi>
              </Link>
            ))}
          </details>
          <button type="button" className="mm-sheet-lang" onClick={() => { keepTail(); setOpen(false); setMenu("lang"); }}>{tx("Language", "اللغة")}{arrow}</button>
        </nav>
      )}
    </>
  );
}

const CART_ICON = <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M5.5 8.5h13L17.4 20a1.5 1.5 0 0 1-1.5 1.3H8.1A1.5 1.5 0 0 1 6.6 20L5.5 8.5z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></svg>;

// The site's own cart, with how many things are in it. A change while the page is open (Add to cart, a
// quantity in the cart) is read out; the count a page opens with is not.
function CartLink() {
  const tx = useL();
  const n = cartCount(useCart());
  const ready = useHydrated();
  const label = n === 0 ? tx("Cart", "السلة") : n === 1 ? tx("Cart, 1 item", "السلة، منتج واحد") : fill(tx("Cart, {0} items", "السلة، عدد المنتجات: {0}"), n);
  const seen = useRef<number | null>(null);
  const [said, setSaid] = useState("");
  useEffect(() => {
    if (!ready) return;
    if (seen.current !== null && seen.current !== n) setSaid(label);
    seen.current = n;
  }, [ready, n, label]);
  return (
    <>
      <Link href="/store/cart" className="mm-nav-icon mm-nav-cart" title={label} aria-label={label}>
        {CART_ICON}
        {/* keyed by the count, so a change while the page is open (said) plays the pulse again (SM09-B) */}
        {n > 0 && <span key={said ? n : "n"} className={`mm-cart-n${said ? " is-new" : ""}`} aria-hidden="true">{n > 99 ? "99+" : n}</span>}
      </Link>
      <span className="mm-sr" aria-live="polite">{said}</span>
    </>
  );
}

// The Shop panel's drawn marks (no emoji): a bag, a ribbon badge, a paint brush, two people, a price tag, two arrows turning.
type ShopIconName = "bag" | "badge" | "brush" | "people" | "tag" | "swap";
function ShopIcon({ name }: { name: ShopIconName }) {
  const d: Record<ShopIconName, React.ReactNode> = {
    bag: <><path d="M5.5 8.5h13L17.4 20a1.5 1.5 0 0 1-1.5 1.3H8.1A1.5 1.5 0 0 1 6.6 20L5.5 8.5z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></>,
    badge: <><circle cx="12" cy="9" r="5.5" /><path d="M9.6 9.2l1.6 1.6 3.2-3.3" /><path d="M8.6 13.6L7.5 21l4.5-2.4 4.5 2.4-1.1-7.4" /></>,
    brush: <><path d="M14.2 4.2l5.6 5.6-7.4 7.4-5.6-5.6z" /><path d="M6.8 11.6l-2.6 2.6a2 2 0 0 0 0 2.8l2.8 2.8a2 2 0 0 0 2.8 0l2.6-2.6" /><path d="M17 7l2.4-2.4" /></>,
    people: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19.5c.9-3.3 3.1-5 5.5-5s4.6 1.7 5.5 5" /><circle cx="16.8" cy="9.2" r="2.6" /><path d="M16.4 14.3c2 .1 3.6 1.6 4.2 4.4" /></>,
    tag: <><path d="M3.5 12.2V4.8a1.3 1.3 0 0 1 1.3-1.3h7.4l8.3 8.3a1.3 1.3 0 0 1 0 1.8l-7.4 7.4a1.3 1.3 0 0 1-1.8 0z" /><circle cx="8.2" cy="8.2" r="1.5" /></>,
    swap: <><path d="M4 9h13.5M14 5.5L17.5 9 14 12.5" /><path d="M20 15H6.5M10 11.5L6.5 15l3.5 3.5" /></>,
  };
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{d[name]}</svg>;
}
