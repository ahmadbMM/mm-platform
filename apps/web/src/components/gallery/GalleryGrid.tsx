"use client";

import { useEffect, useRef, useState } from "react";
import { sized, srcSet } from "@/lib/img";
import { fill } from "@/lib/fill";
import { useDialogFocus } from "@/components/site/use-dialog-focus";
import { CloseIcon } from "@/components/site/Icons";

// The gallery grid: tag filters (once there are two tags), photos in columns, and a photo opens
// large with its caption. Escape or a tap closes it.
type Photo = { src: string; caption: string; tag: string };
// Each photo is drawn in a box of known shape (the Home photo wall's staggered ratios), filled and cropped
// to fit: a photo's own size is not known until it arrives, and the columns used to jump as each one did
// (layout shift 0.16 on a computer, 0.24 on a phone). The photo opened large is never cropped.
const RATIOS = ["4 / 5", "3 / 4", "1 / 1", "2 / 3", "5 / 6"];

export default function GalleryGrid({ photos, allLabel, closeLabel, photoLabel, filterLabel }: { photos: Photo[]; allLabel: string; closeLabel: string; photoLabel: string; filterLabel: string }) {
  const tags = [...new Set(photos.map((p) => p.tag).filter(Boolean))];
  const [tag, setTag] = useState("");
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
  const shown = tag ? photos.filter((p) => p.tag === tag) : photos;
  // A photo without a caption is named by its place among all the photos ("Photo 3 of 12", as Home's photo wall), the
  // same whichever tag is picked.
  const nameOf = (p: Photo) => p.caption || fill(photoLabel, { n: photos.indexOf(p) + 1, total: photos.length });
  return (
    <>
      {tags.length > 1 && (
        <div className="pg-chips" role="group" aria-label={filterLabel}>
          {["", ...tags].map((t) => (
            <button key={t || "all"} type="button" aria-pressed={tag === t} onClick={() => setTag(t)}>{t || allLabel}</button>
          ))}
        </div>
      )}
      <div className="pg-grid">
        {shown.map((p, i) => (
          <figure key={p.src + i}>
            <button type="button" style={{ aspectRatio: RATIOS[i % RATIOS.length] }} onClick={(e) => { opener.current = e.currentTarget; setOpen(p); }} aria-label={nameOf(p)}>
              <img src={sized(p.src, 640)} srcSet={srcSet(p.src)} sizes="(max-width: 640px) 100vw, (max-width: 960px) 50vw, 33vw" alt={p.caption} loading="lazy" />
            </button>
            {(p.caption || p.tag) && <figcaption>{p.tag && <span>{p.tag}</span>}{p.caption}</figcaption>}
          </figure>
        ))}
      </div>
      {open && (
        <div ref={box} className="pg-lightbox" role="dialog" aria-modal="true" aria-label={nameOf(open)} onClick={() => setOpen(null)}>
          <button ref={closeBtn} type="button" className="pg-close" aria-label={closeLabel} onClick={() => setOpen(null)}><CloseIcon size={20} /></button>
          <img src={sized(open.src, 1280)} alt={open.caption} />
          {open.caption && <p>{open.caption}</p>}
        </div>
      )}
    </>
  );
}
