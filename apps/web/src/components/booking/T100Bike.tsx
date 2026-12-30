"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toAsciiDigits } from "@/lib/digits";
import { t100Bike, t100BikeOpen } from "@/lib/t100";
import type { TicketRow } from "@/lib/tickets";
import type { T100BikeWords } from "@/content/t100-bike.words";
import { ManageDialog } from "./ManageDialog";
import { netCode, netSay } from "@/lib/net-words";

// The bike on a T100 ticket (card 61, 2026-12-27; the booking app's _t1KnowHtml and _t1BikeOpen): the bike the registration
// asked of us, "type not chosen" while it is any, or the rider's own. While the prices are not out (t100.bikes) it says that
// they come later; once they are, a pop-up in the middle of the page takes the type with its price, or their own bike, and
// the height that sizes a rental. The database checks it again and nothing shows as saved before it answered.
export type T100BikeText = { out: boolean; height: number | null; types: { type: string; name: string; price: string }[]; w: T100BikeWords };

export default function T100Bike({ row, b, t }: { row: TicketRow; b: T100BikeText; t: { change: string; close: string } }) {
  const router = useRouter();
  const { w } = b;
  const kind = t100Bike(row.type), of = b.types.find((x) => x.type === row.type);
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("");
  const [h, setH] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const hBox = useRef<HTMLInputElement>(null);
  if (!kind) return null;
  const can = t100BikeOpen(row, b.out), rent = !!type && type !== "Own";
  const start = () => { setType(kind === "any" ? "" : row.type); setH(String(row.height ?? b.height ?? "")); setErr(""); setOpen(true); };

  async function save() {
    if (busy) return;
    const n = Number(toAsciiDigits(h).replace(/\D/g, ""));
    if (!type) return setErr(w.errBike);
    if (rent && !(n >= 100 && n <= 250)) { setErr(w.errHeight); hBox.current?.focus(); return; }
    setBusy(true); setErr("");
    const a = await (async (): Promise<{ ok?: boolean; error?: string } | null> => {
      const r = await fetch("/api/account/t100-bike", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ entryId: row.id, type, height: rent ? n : null }) });
      return (await r.json()) as { ok?: boolean; error?: string } | null;
    })().catch((e: unknown) => ({ ok: false, error: netCode(e) })); // no answer is said below
    setBusy(false);
    if (a?.ok === true) { setOpen(false); router.refresh(); return; }
    if (a?.error === "signin") { window.location.reload(); return; }
    setErr(a?.error === "full" ? w.full : a?.error === "late" ? w.late : a?.error === "early" ? w.prices : a?.error === "changed" ? w.changed : netSay(w.conn, a?.error));
    if (a?.error === "changed" || a?.error === "early") router.refresh();
  }

  const line = kind === "own" ? w.ownRow : kind === "any" ? w.ours : [of?.name ?? row.type, row.size, b.out ? of?.price : ""].filter(Boolean).join(" · ");
  return (
    <>
      <p className="tk-t1-bk">
        <span className="tk-t1-k">{w.yourK}</span><span className="tk-t1-v">{line}</span>
        {can && kind !== "any" && <button type="button" className="tk-t1-ch" aria-haspopup="dialog" aria-label={`${t.change} · ${w.yourK}`} onClick={start}>{t.change}</button>}
      </p>
      {can && kind === "any" && <button type="button" className="tk-t1-pick" aria-haspopup="dialog" onClick={start}>{w.pick}</button>}
      {!b.out && kind !== "own" && row.status !== "done" && <p><span className="tk-t1-k">{w.rentK}</span><span className="tk-t1-d">{kind === "any" ? w.later : w.prices}</span></p>}
      {kind === "rent" && row.type === "Road Carbon" && row.status !== "done" && <p className="tk-t1-note">{w.carbon}</p>}
      <ManageDialog open={open} onClose={() => { if (!busy) setOpen(false); }} title={w.pick} closeLabel={t.close} lock={busy} className="t1b-dlg">
        <div className="t1b-l" role="radiogroup" aria-label={w.pick}>
          {[...b.types, { type: "Own", name: w.own, price: "" }].map((x) => (
            <label key={x.type} className="t1b-o"><input type="radio" name={`t1b-${row.id}`} checked={type === x.type} disabled={busy} onChange={() => { setType(x.type); setErr(""); }} /><span className="t1b-n">{x.name}</span>{x.price && <bdi>{x.price}</bdi>}</label>
          ))}
        </div>
        {type === "Road Carbon" && <p className="t1b-note" role="note">{w.carbon}</p>}
        {rent && (
          <label className="t1b-h"><span>{w.height}</span>
            <span className="t1b-hi"><input ref={hBox} type="text" inputMode="numeric" maxLength={3} autoComplete="off" value={h} disabled={busy} aria-invalid={err === w.errHeight || undefined} onChange={(e) => { setH(toAsciiDigits(e.target.value).replace(/\D/g, "")); setErr(""); }} /><span aria-hidden="true">{w.cm}</span></span>
          </label>
        )}
        <p className="t1b-err" role="alert">{err}</p>
        <button type="button" className="t1b-save" disabled={busy} aria-busy={busy || undefined} onClick={() => void save()}>{w.save}</button>
      </ManageDialog>
    </>
  );
}
