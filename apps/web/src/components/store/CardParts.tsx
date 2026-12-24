"use client";

import { useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { sized, srcSet } from "@/lib/img";
import { quickRoom } from "@/lib/store-listing";
import { Ic, NoPhoto } from "./bits";
import { StIcon } from "./icons";
import { ADDED_MS } from "@/lib/cart";
import { cartAdd, useCart } from "./useCart";
import { savedToggle, useSaved } from "./useLists";
import { photoLoad } from "@/lib/sx-B1-list";
import type { AddedSet, PriceMap } from "@/lib/store-r2";
import AddedPop, { type AddedItem } from "./r2-added";

// The moving parts of a product card on the store's lists (chain w2): its photo strip (D06-C), its heart (F07) and its
// quick add (F06). The card itself (ProductCard) is plain markup around them.

/** The card's photos in a strip that swipes sideways (D06-C), with dots for where it is and small arrows to tap instead
 *  (WCAG 2.5.7; each a 44px target around its drawn circle, P12). The list's first photo loads at once and first, every
 *  other one as it nears the screen (SM12-B: lib/sx-B1-list.ts photoLoad); `sizes` follows the card's width (cardSizes). Each photo opens the product; the keyboard reaches the product by the card's name, so the photos are out
 *  of the tab order, and one without a description is hidden from screen readers (the name says it; X10). On a
 *  right-to-left page the strip runs right to left and the arrows point that way (A06-A); a photo is never mirrored. */
export function CardStrip({ photos, alts, href, eager, sizes, prev, next }: {
  photos: string[]; alts: string[]; href: string; eager?: boolean; sizes: string; prev: string; next: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const prevBtn = useRef<HTMLButtonElement>(null);
  const nextBtn = useRef<HTMLButtonElement>(null);
  const turn = useRef<"prev" | "next" | null>(null);
  const [at, setAt] = useState(0);
  const n = photos.length;
  const onScroll = () => {
    const el = box.current;
    if (!el || !el.clientWidth) return;
    // a right-to-left strip scrolls to negative offsets
    const to = Math.max(0, Math.min(n - 1, Math.round(Math.abs(el.scrollLeft) / el.clientWidth)));
    // the arrow that holds the keyboard is about to be hidden (the strip's end): the other arrow takes the focus
    const f = document.activeElement;
    if (to >= n - 1 && f === nextBtn.current) turn.current = "prev";
    else if (to === 0 && f === prevBtn.current) turn.current = "next";
    setAt(to);
  };
  useEffect(() => {
    const t = turn.current;
    turn.current = null;
    if (t) (t === "prev" ? prevBtn : nextBtn).current?.focus({ preventScroll: true });
  }, [at]);
  const go = (i: number) => {
    const el = box.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === "rtl";
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: (rtl ? -i : i) * el.clientWidth, behavior: calm ? "auto" : "smooth" });
  };
  if (!n) return <Link href={href} className="st-strip-i st-strip-one" tabIndex={-1} aria-hidden="true"><NoPhoto /></Link>;
  return (
    <>
      <div ref={box} className="st-strip" onScroll={n > 1 ? onScroll : undefined}>
        {photos.map((src, i) => (
          <Link key={src + i} href={href} className="st-strip-i" tabIndex={-1} aria-hidden={alts[i] ? undefined : true} draggable={false}>
            <img src={sized(src, 640)} srcSet={srcSet(src)} sizes={sizes} alt={alts[i]} {...photoLoad(!!eager, i)} decoding="async" draggable={false} />
          </Link>
        ))}
      </div>
      {n > 1 && (
        <>
          <button ref={prevBtn} type="button" className="st-strip-arrow is-prev" aria-label={prev} hidden={at === 0} onClick={() => go(at - 1)}>
            <StIcon name="prev" size={16} flip />
          </button>
          <button ref={nextBtn} type="button" className="st-strip-arrow is-next" aria-label={next} hidden={at >= n - 1} onClick={() => go(at + 1)}>
            <StIcon name="next" size={16} flip />
          </button>
          <span className="st-strip-dots" aria-hidden="true">
            {photos.map((src, i) => <i key={src + i} className={i === at ? "on" : undefined} />)}
          </span>
        </>
      )}
    </>
  );
}

/** The heart on a card's photo (F07): saves the product in this browser, no account needed, or takes it out of Saved. */
export function SaveHeart({ slug, label }: { slug: string; label: string }) {
  const saved = useSaved().includes(slug);
  return (
    <button type="button" className={`st-heart${saved ? " on" : ""}`} aria-pressed={saved} aria-label={label} title={label} onClick={() => savedToggle(slug)}>
      <StIcon name="heart" size={20} filled={saved} />
    </button>
  );
}

/** Add to cart from the card (F06), for gear sold in one size and one colour: a green "Add" (round 2, B02-A) that opens
 *  the centred Added pop-up (ST07-A: the photo, the price, the cart's total, Keep shopping / Checkout), or says the cart
 *  cannot take more of it for a moment: the cart is full, or it already holds all that is in stock (10 a line at most),
 *  as the product page's Add counts. Without the pop-up's facts (`pop` null) it says Added with a tick for that moment. */
export function QuickAdd({ variant, stock, limit = null, label, added, cant, word, pop = null }: {
  variant: string; stock: number; limit?: number | null; label: string; added: string; cant: string; word: string;
  pop?: { item: AddedItem; prices: PriceMap; freeOver: number | null; sets?: AddedSet[] } | null;
}) {
  const [state, setState] = useState<"" | "added" | "cant">("");
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cart = useCart();
  useEffect(() => () => clearTimeout(timer.current), []);
  const add = () => {
    const got = quickRoom(cart, { id: variant, stock }, limit) > 0 ? cartAdd(variant, 1) : 0;
    const ok = got !== null && got > 0;
    setState(ok ? "added" : "cant");
    if (ok && pop) setOpen(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState(""), ADDED_MS);
  };
  return (
    <>
      <button type="button" className={`st-quick${state ? ` is-${state}` : ""}`} aria-label={state ? undefined : label} title={state ? undefined : label} onClick={add}>
        {state === "added" ? <><Ic name="tick" size={16} /><span>{added}</span></> : state === "cant" ? <span>{cant}</span> : <span>{word}</span>}
      </button>
      <span className="mm-sr" aria-live="polite">{state === "added" ? added : state === "cant" ? cant : ""}</span>
      {open && pop && <AddedPop item={pop.item} prices={pop.prices} freeOver={pop.freeOver} sets={pop.sets} onClose={() => setOpen(false)} />}
    </>
  );
}

/** A card whose product has a choice to make (a size, a colour), or is a bike: the same green "Add" (B02-A), leading to
 *  its page, where the choice is made. */
export function ChooseAdd({ href, label, word }: { href: string; label: string; word: string }) {
  return <Link href={href} className="st-quick is-choose" aria-label={label} title={label}><span>{word}</span></Link>;
}
