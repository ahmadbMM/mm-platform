"use client";

import { useEffect, useId, useRef, useState } from "react";
import { mkPhotoSrc } from "@/lib/market/core";
import MkIcon from "../MkIcon";
import type { W2Words } from "../w2.text";
import type { W2Refused } from "./api";
import { w2Shrink, w2Upload, type W2Copies } from "./photo-client";

// The photo of a frame or serial number, beside the number it shows (2026-12-25): one place, for our team alone, who
// match the two before the listing shows the number at all. It is never one of the listing's photos (no buyer is ever
// told its name), but it goes the way they do (PhotoGrid.tsx): from the camera or the library, drawn again in the
// browser into its two copies and sent; one that could not be sent stays, with "Try again".
//   name       the photo's name, or "" (the parent's state)
//   ensureId   the listing's number; a refusal when there is none and the draft could not be made
//   onChange   the new name, "" when it was taken off
//   onRefused  something stood in the way (the parent says it in words)
//   onPending  1 while the photo is on its way, so the parent can wait for it
type Pending = { url: string; state: "work" | "fail"; file: Blob; copies: W2Copies | null };
export type SerialPhotoProps = {
  name: string;
  m: W2Words;
  retry: string;
  ensureId: () => Promise<number | W2Refused>;
  onChange: (name: string) => void;
  onRefused: (r: W2Refused) => void;
  onPending: (n: number) => void;
};

export default function SerialPhoto({ name, m, retry, ensureId, onChange, onRefused, onPending }: SerialPhotoProps) {
  const id = useId();
  const [pend, setPend] = useState<Pending | null>(null);
  // the phone's own copy of the photo sent in this visit, shown in place of the stored one (no second download)
  const [local, setLocal] = useState<{ name: string; url: string } | null>(null);
  const cam = useRef<HTMLInputElement>(null);
  const lib = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  useEffect(() => { onPending(pend?.state === "work" ? 1 : 0); }, [pend, onPending]);
  useEffect(() => () => onPending(0), [onPending]);
  useEffect(() => () => { for (const u of urls.current) URL.revokeObjectURL(u); }, []);

  async function send(it: Pending) {
    setPend({ ...it, state: "work" });
    const copies = it.copies ?? (await w2Shrink(it.file));
    if (!copies) {
      setPend(null);
      onRefused({ ok: false, error: "unreadable", detail: "" });
      return;
    }
    const failed = (r: W2Refused) => {
      setPend({ ...it, state: "fail", copies });
      onRefused(r);
    };
    const listing = await ensureId();
    if (typeof listing !== "number") return failed(listing);
    const r = await w2Upload("listing", listing, copies);
    if (!r.ok) return failed(r);
    setLocal({ name: r.name, url: it.url });
    setPend(null);
    onChange(r.name);
  }
  function add(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const url = URL.createObjectURL(file);
    urls.current.push(url);
    void send({ url, state: "work", file, copies: null });
  }

  const src = pend ? pend.url : name ? (local?.name === name ? local.url : mkPhotoSrc(name, true)) : null;
  return (
    <div className="mk-field" data-f="serial_photo" role="group" aria-labelledby={id}>
      <span id={id} className="mk-label">{m.serialPhoto}</span>
      {src ? (
        <div className="mk-w2-grid">
          <div className={`mk-w2-tile${pend ? ` mk-w2-tile-${pend.state}` : ""}`}>
            <span className="mk-w2-pic">
              <img src={src} alt={m.serialPhoto} draggable={false} />
              {pend?.state === "work" && <span className="mk-w2-wait" role="status"><span className="mm-ring" aria-hidden="true" /><span className="mm-sr">{m.uploading}</span></span>}
              {pend?.state === "fail" && <span className="mk-w2-failed">{m.notUploaded}</span>}
            </span>
            <span className="mk-w2-tile-acts">
              {pend?.state === "fail" && <button type="button" className="mk-w2-ib mk-w2-ib-text" onClick={() => void send(pend)}><MkIcon name="again" size={18} />{retry}</button>}
              {pend?.state !== "work" && (
                <button type="button" className="mk-w2-ib mk-w2-ib-red mk-w2-push" aria-label={m.removePhoto} onClick={() => (pend ? setPend(null) : onChange(""))}><MkIcon name="trash" size={18} /></button>
              )}
            </span>
          </div>
        </div>
      ) : (
        <div className="mk-w2-add">
          <button type="button" className="mk-btn2 mk-w2-cam" onClick={() => cam.current?.click()}><MkIcon name="camera" size={18} />{m.takePhoto}</button>
          <button type="button" className="mk-btn2" onClick={() => lib.current?.click()}><MkIcon name="photo" size={18} />{m.addPhoto}</button>
        </div>
      )}
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden tabIndex={-1} aria-hidden="true" onChange={(e) => add(e.currentTarget)} />
      <input ref={lib} type="file" accept="image/*" hidden tabIndex={-1} aria-hidden="true" onChange={(e) => add(e.currentTarget)} />
    </div>
  );
}
