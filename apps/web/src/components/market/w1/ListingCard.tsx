import { Link } from "@/i18n/navigation";
import { isMkCondition, isMkSellerKind, listingHref, mkCityName, mkPick, type MkCard } from "@/lib/market/core";
import { w1Ago } from "@/lib/market/w1";
import { MK_CONTACT_HASH } from "@/lib/market/w3";
import MkAmt from "../MkAmt";
import MkIcon from "../MkIcon";
import MkPhoto from "../MkPhoto";
import Fits from "../r2/Fits";
import Heart from "../r2/Heart";
import type { MkWords } from "../Market.text";
import type { W1Words } from "../w1.text";

// One listing on a grid (the browse page, a shop's page, "Similar items", Saved): one white card (round 2, B02-A and
// K02-A). Its photo with the heart (save) and, on a shop's listing, a "Shop" chip; a reserved listing says so over
// the photo, and a bike in the size of the height this browser keeps says "Fits you" (K15). Then the price (with
// "Negotiable"), the title, a line of short facts ("M · 700c · Very good"), who and where ("Private seller · Jeddah ·
// 2 h", a shop's own name instead), and an outlined "Message", which opens the listing with its contact pop-up. Never
// a private seller's name: a card is not given one. The title is the card's link (stretched over the card: w1.css),
// so the heart and Message are controls of their own above it. It draws the same on the server and in the browser
// (the words are handed in); "2 h" is counted where it is drawn.
//   c        the card as market_browse answered it
//   t, w     the shared words and this builder's, in the page's language
//   eager    one of the first cards of a page: its photo is loaded at once
//   anchor   an id for the link, so the keyboard can be taken to the first card "Show more" added
export default function ListingCard({ c, t, w, locale, eager = false, anchor }: { c: MkCard; t: MkWords; w: W1Words; locale: string; eager?: boolean; anchor?: string }) {
  const kind = isMkSellerKind(c.seller_kind) ? c.seller_kind : "private";
  const shop = kind === "shop" && c.shop ? mkPick(locale, c.shop.name_en, c.shop.name_ar) : "";
  const size = typeof c.size === "string" ? c.size.trim() : "";
  const wheel = typeof c.wheel_size === "string" && c.wheel_size !== "other" ? c.wheel_size.trim() : "";
  const ago = w1Ago(c.sort_at || c.published_at);
  const who = kind === "shop" ? shop || t.seller_shop : kind === "company" ? t.seller_company : t.seller_private;
  const cond = isMkCondition(c.condition) ? t[`cond_${c.condition}`] : "";
  return (
    <article className="mk-card mk-w1-card">
      <span className="mk-w1-card-pic">
        <MkPhoto name={c.photo} alt="" small eager={eager} noPhoto={t.noPhoto} />
        {c.status === "reserved" && <span className="mk-status mk-status-reserved mk-w1-card-state">{t.status_reserved}</span>}
        {kind === "shop" && <span className="mk-r2-chip mk-w1-card-shopchip"><MkIcon name="shop" size={13} />{w.shopChip}</span>}
        <Fits category={c.category} size={size} className="mk-w1-card-fits" />
      </span>
      <Heart id={c.id} title={c.title} className="mk-w1-card-heart" />
      <span className="mk-w1-card-body">
        <span className="mk-w1-card-price">
          <MkAmt n={c.price} word={t.sar} />
          {c.negotiable === true && <span className="mk-w1-neg">{t.negotiable}</span>}
        </span>
        <Link href={listingHref(c.id)} id={anchor} className="mk-w1-card-a">
          <span className="mk-w1-card-title mk-user" dir="auto">{c.title}</span>
        </Link>
        {(size || wheel || cond) && (
          <span className="mk-w1-meta">
            {size && <bdi dir="ltr">{size}</bdi>}
            {wheel && <bdi dir="ltr">{wheel}</bdi>}
            {cond && <span>{cond}</span>}
          </span>
        )}
        <span className="mk-w1-meta mk-w1-card-who">
          <span className={kind === "shop" ? "mk-user mk-w1-card-shop" : undefined} dir={kind === "shop" ? "auto" : undefined}>{who}</span>
          {typeof c.city === "string" && c.city && <span>{mkCityName(c.city, locale)}</span>}
          {ago && <span suppressHydrationWarning>{w.ago[ago.unit](ago.n)}</span>}
        </span>
        {c.checked === true && <span className="mk-tags mk-w1-card-checked"><span className="mk-tag mk-tag-checked"><MkIcon name="tick" size={14} />{t.checked}</span></span>}
        <Link href={`${listingHref(c.id)}${MK_CONTACT_HASH}`} className="mk-btn2 mk-w1-card-msg" aria-label={`${w.message}: ${c.title}`}>
          <MkIcon name="chat" size={16} />{w.message}
        </Link>
      </span>
    </article>
  );
}
