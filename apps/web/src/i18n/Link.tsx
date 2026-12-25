"use client";

import { useRef, useState, type ComponentProps } from "react";
import { createNavigation } from "next-intl/navigation";
import { HOVER_MS, aheadOf, isOut } from "@/lib/ahead";
import { routing } from "./routing";

const { Link: Base } = createNavigation(routing);

/** Whether a link has the focus a keyboard gives (a browser that cannot say: no). */
const byKeyboard = (el: Element) => { try { return el.matches(":focus-visible"); } catch { return false; } };

/** The site's link. It fetches its page ahead only once a visitor goes to it, and only a page the edge answers
 *  (lib/ahead.ts); never for being in view. The keyboard's focus counts at once, a mouse when it rests there. Not a finger, nor
 *  the focus a press gives a link: the press is often let go before what it asked for is back, and Next then asks for the
 *  page again, two or three times for one tap.
 *  `prefetch` still overrules it. data-nav: the layout's speculation rules, made for plain links, leave this one out. */
export function Link({ href, locale, prefetch, onPointerEnter, onPointerLeave, onFocus, ...rest }: ComponentProps<typeof Base>) {
  const [meant, setMeant] = useState<unknown>(null); // the address it was meant for: a link given another starts again
  const resting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const mean = () => { if (locale === undefined && aheadOf(href, isOut())) setMeant(href); };
  return (
    <Base {...rest} href={href} locale={locale} data-nav="" prefetch={prefetch ?? (meant !== null && meant === href)}
      onPointerEnter={(e) => {
        onPointerEnter?.(e);
        clearTimeout(resting.current);
        if (e.pointerType === "mouse") resting.current = setTimeout(mean, HOVER_MS);
      }}
      onPointerLeave={(e) => { onPointerLeave?.(e); clearTimeout(resting.current); }}
      onFocus={(e) => { onFocus?.(e); if (byKeyboard(e.currentTarget)) mean(); }} />
  );
}
