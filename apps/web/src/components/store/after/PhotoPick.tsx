"use client";

import { useEffect, useRef, useState } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { PHOTO_MAX } from "@/lib/sx-B4";
import { T } from "../sx-B4.text";
import { AfterIcon } from "./icons";
import { shrinkPhoto, uploadPhoto } from "./net";

// Photos for a warranty claim or a return (N08): "Take photo" opens the camera at once (accept="image/*" capture, on a
// phone), "Choose photo" the library; each is shrunk on the phone and shows as a small square with a Remove button. Up
// to three. A photo is stored in the order's folder only when the form is sent (storePhotos), so one that is removed,
// or a form closed unsent, leaves nothing in the store's files and uses none of the order's uploads for the day (full
// review 2026-12-24: each was stored as soon as it was picked and nothing took it away). `path` is "" until stored.
export type Picked = { path: string; url: string; blob?: Blob };

/** Stores the photos not stored yet, in order, as the form is sent: the photos with their paths (a photo stored stays
 *  so when a later one fails, and is not sent twice on the next try), and the error code of the one that failed. */
export async function storePhotos(no: number, k: string, photos: Picked[]): Promise<{ photos: Picked[]; error?: string }> {
  const out = [...photos];
  for (let i = 0; i < out.length; i++) {
    const p = out[i];
    if (p.path || !p.blob) continue;
    const r = await uploadPhoto(no, k, p.blob);
    if (!("path" in r)) return { photos: out.filter((x, j) => j >= i || x.path), error: r.error };
    out[i] = { path: r.path, url: p.url };
  }
  return { photos: out.filter((x) => x.path) };
}

/** The previews are the browser's own copies: the form that holds the photos lets go of them when it goes (not the
 *  picker, which a pop-up closes while the form keeps its photos for the next time it opens). */
export function usePhotoRelease(photos: Picked[]) {
  const live = useRef(photos);
  useEffect(() => { live.current = photos; });
  useEffect(() => () => { for (const p of live.current) URL.revokeObjectURL(p.url); }, []);
}

/** `sending`: the form is being sent, its photos stored one after another. What was there at the tap is what goes, so none
 *  is added or taken off until the answer: one removed meanwhile went to staff all the same, and one added was lost.
 *  `onAdding`: a photo is still being shrunk. Send waits for it, or it would come in after the tap and be lost too. */
export default function PhotoPick({ photos, onChange, id, sending = false, onAdding }: {
  photos: Picked[]; onChange: (p: Picked[]) => void; id: string; sending?: boolean; onAdding?: (adding: boolean) => void;
}) {
  const t = useLocalize(T);
  const [busy, setBusy] = useState(false);
  const off = busy || sending;
  const [err, setErr] = useState("");
  const live = useRef(photos);
  useEffect(() => { live.current = photos; });

  async function pick(input: HTMLInputElement) {
    const files = [...(input.files ?? [])].slice(0, PHOTO_MAX - photos.length);
    input.value = "";
    if (!files.length) return;
    setBusy(true); onAdding?.(true); setErr("");
    const added: Picked[] = [];
    for (const f of files) {
      const blob = await shrinkPhoto(f);
      if (blob) added.push({ path: "", url: URL.createObjectURL(blob), blob });
      else { setErr(t.errs.photos); break; }
    }
    setBusy(false);
    if (added.length) onChange([...live.current, ...added].slice(0, PHOTO_MAX));
    onAdding?.(false);
  }
  const remove = (i: number) => {
    const p = photos[i];
    if (p) URL.revokeObjectURL(p.url);
    onChange(photos.filter((_, j) => j !== i));
  };

  return (
    <fieldset className={`sxb-photos${sending ? " is-off" : ""}`} aria-describedby={err ? `${id}-err` : undefined}>
      <legend>{t.photos}</legend>
      {photos.length > 0 && (
        <ul className="sxb-thumbs">
          {photos.map((p, i) => (
            <li key={p.url}>
              <img src={p.url} alt={t.photoN(i + 1)} />
              <button type="button" className="sxb-thumb-x" onClick={() => remove(i)} aria-label={`${t.removePhoto} ${i + 1}`} disabled={off}><AfterIcon name="close" size={16} /></button>
            </li>
          ))}
        </ul>
      )}
      {photos.length < PHOTO_MAX && (
        <div className="sxb-photo-btns">
          {/* the camera at once on a phone; a computer has none, so only "Choose photo" shows there (sx-B4.css) */}
          <label className="bk-btn2 sxb-cam" aria-busy={busy || undefined}>
            <input type="file" accept="image/*" capture="environment" className="sxb-file" disabled={off} onChange={(e) => pick(e.currentTarget)} />
            <AfterIcon name="camera" size={18} />{t.takePhoto}
          </label>
          <label className="bk-btn2" aria-busy={busy || undefined}>
            <input type="file" accept="image/*" multiple className="sxb-file" disabled={off} onChange={(e) => pick(e.currentTarget)} />
            <AfterIcon name="image" size={18} />{t.choosePhoto}
          </label>
        </div>
      )}
      {err && <p id={`${id}-err`} className="bk-err" role="alert">{err}</p>}
    </fieldset>
  );
}
