"use client";

import { useCallback, useRef, useState } from "react";
import { fill } from "@/i18n/tx";
import { sized, srcSet } from "@/lib/img";
import XpkIcon from "./XpKindIcons";

// A kind's own photos at the top of its page (the owner's pick XB06-C, 2026-12-01): staff's photos as one strip at
// 4:3 that is swiped, or stepped with the two arrow buttons, with "1 / 5" saying where it stands. It never moves by
// itself. The strip is the browser's own sideways scroll with a stop at each photo, so a finger, a trackpad and the
// keyboard (the strip takes focus; the arrow keys scroll it) all work without a script; the script only steps it for
// the buttons and keeps the counter. A step glides, or jumps for a visitor who asked for less motion. One photo is
// shown alone, with no buttons and no counter. Mirrored for Arabic and Urdu: the first photo is at the right.

export type XpPhoto = { src: string; alt: string };
type Words = { photos: string; photoOf: string; prev: string; next: string };

export default function XpKindPhotos({ photos, words }: { photos: readonly XpPhoto[]; words: Words }) {
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const n = photos.length;

  const onScroll = useCallback(() => {
    const el = strip.current;
    if (!el || !el.clientWidth) return;
    // a right-to-left strip scrolls into negative numbers
    setAt(Math.max(0, Math.min(n - 1, Math.round(Math.abs(el.scrollLeft) / el.clientWidth))));
  }, [n]);

  const go = (i: number) => {
    const el = strip.current, to = el?.children[Math.max(0, Math.min(n - 1, i))] as HTMLElement | undefined;
    if (!el || !to) return;
    const calm = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: to.offsetLeft, behavior: calm ? "auto" : "smooth" });
  };

  if (!n) return null;
  return (
    <div className="xpk-photos" role="group" aria-label={words.photos}>
      <div ref={strip} className="xpk-strip" tabIndex={n > 1 ? 0 : undefined} onScroll={onScroll}>
        {photos.map((p, i) => (
          <figure key={i} className="xpk-photo" aria-label={n > 1 ? fill(words.photoOf, i + 1, n) : undefined}>
            <img src={sized(p.src, 1280)} srcSet={srcSet(p.src)} sizes="(min-width: 900px) 720px, 100vw" alt={p.alt} width={1280} height={960}
              loading={i === 0 ? "eager" : "lazy"} decoding="async" fetchPriority={i === 0 ? "high" : undefined} />
          </figure>
        ))}
      </div>
      {n > 1 && (
        <>
          <button type="button" className="xpk-photo-nav prev" aria-label={words.prev} disabled={at === 0} onClick={() => go(at - 1)}><XpkIcon name="chevron" size={20} /></button>
          <button type="button" className="xpk-photo-nav next" aria-label={words.next} disabled={at === n - 1} onClick={() => go(at + 1)}><XpkIcon name="chevron" size={20} /></button>
          <span className="xpk-photo-count" aria-hidden="true"><bdi dir="ltr">{at + 1} / {n}</bdi></span>
        </>
      )}
    </div>
  );
}
