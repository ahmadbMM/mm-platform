"use client";

import { useEffect, useRef, useState } from "react";
import { bg } from "@/lib/img";
import { fill } from "@/lib/fill";
import { CloseIcon } from "@/components/site/Icons";
import { useDialogFocus } from "@/components/site/use-dialog-focus";

// The community photo wall: six staggered columns (three on a phone); a photo opens large, with its caption
// when staff wrote one. The caption is the photo's name too; without one it is "Photo 3 of 12", as on the Gallery page. The
// photos are fetched as the visitor nears the wall (data-bg, components/site/LazyBackgrounds.tsx).
// A phone gets every photo too, in order, three to a row (hm-wall-flat; bug hunt 2026-11-18: hiding columns
// four to six had hidden every other three photos there); the hidden wall's photos are never fetched.
const RATIOS = ["3 / 4", "2 / 3", "4 / 5", "3 / 5", "5 / 6"];

type Photo = { src: string; caption: string };

export default function PhotoWall({ photos, closeLabel, photoLabel }: { photos: Photo[]; closeLabel: string; photoLabel: string }) {
  const [open, setOpen] = useState<Photo | null>(null);
  // The photo opened takes the focus to its close button, keeps it inside, and gives it back to the
  // photo the visitor opened when it closes.
  const box = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  useDialogFocus(box, !!open, { first: closeBtn, back: opener });
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open]);
  const cols = Array.from({ length: 6 }, (_, c) => photos.map((p, i) => ({ p, i })).filter(({ i }) => i % 6 === c));
  const nameOf = (p: Photo) => p.caption || fill(photoLabel, { n: photos.indexOf(p) + 1, total: photos.length });
  const tile = (p: Photo, i: number) => (
    <button key={i} type="button" className="hm-tile" aria-label={nameOf(p)} onClick={(e) => { opener.current = e.currentTarget; setOpen(p); }}
      data-bg={`url('${bg(p.src, 640)}')`} style={{ aspectRatio: RATIOS[i % RATIOS.length] }} />
  );
  return (
    <>
      <div className="hm-wall hm-wall-cols">
        {cols.map((col, c) => (
          <div className="hm-wall-col" key={c}>
            {col.map(({ p, i }) => tile(p, i))}
          </div>
        ))}
      </div>
      <div className="hm-wall hm-wall-flat">{photos.map(tile)}</div>
      {open && (
        <div ref={box} className="hm-lightbox" role="dialog" aria-modal="true" aria-label={nameOf(open)} onClick={() => setOpen(null)}>
          <div role="img" aria-label={nameOf(open)} style={{ backgroundImage: `url('${bg(open.src)}')` }} />
          {open.caption && <p>{open.caption}</p>}
          <button ref={closeBtn} type="button" aria-label={closeLabel} onClick={() => setOpen(null)}><CloseIcon size={20} /></button>
        </div>
      )}
    </>
  );
}
