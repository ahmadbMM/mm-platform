"use client";

import "@/components/account/form-styles";
import "./sport.css";
import "@/components/account/pop-styles";
import { useState } from "react";
import { useL, useTxLocale } from "@/i18n/TxProvider";
import type { ShirtSize } from "@/lib/shirt";
import ShirtSizes from "./ShirtSizes";
import { shirtWords } from "./Shirt.words";
import { netSay } from "@/lib/net-words";

// My Account's T-shirt size (lib/shirt.ts; the user, 2026-12-18: "add it as a field in account page but optional for
// now"): a size held reads as itself with Change; none (or Change) is the six sizes with Save, and Remove and Cancel when
// there was one. Optional here - except that a ride the rider is booked on that asks it needs it kept, which the database
// says by refusing to clear it (shown in its words). The page reads it server-side (customer_shirt) and leaves the card
// out while the database has no such function; Save posts to /api/account/shirt. Its frame and buttons are the sport
// card's (bt-card, ac-go, sp-change).
export default function ShirtCard({ initial, asked }: { initial: ShirtSize | null; asked: boolean }) {
  const locale = useTxLocale();
  const w = shirtWords(locale);
  const tx = useL();
  const [held, setHeld] = useState<ShirtSize | null>(initial);
  const [edit, setEdit] = useState(initial === null);
  const [v, setV] = useState<ShirtSize | null>(initial);
  const [busy, setBusy] = useState<"" | "save" | "remove">(""); // which of the two is on its way
  const [err, setErr] = useState("");
  const [ok, setOk] = useState(false);

  async function send(size: ShirtSize | "") {
    if (busy) return;
    setErr(""); setOk(false);
    setBusy(size ? "save" : "remove");
    try {
      const r = await fetch("/api/account/shirt", {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ size }),
      });
      const b = (await r.json().catch(() => null)) as { ok?: boolean; error?: string; problem?: "size" | "owed" } | null;
      if (b?.ok) {
        const now = size || null;
        setHeld(now); setV(now); setEdit(now === null); setOk(true);
        return;
      }
      // the account's session has ended: the page drawn again is signed out
      if (b?.error === "signin") return window.location.reload();
      if (b?.error === "refused") return setErr(b.problem === "owed" ? w.owed : w.pick);
      setErr(b?.error === "busy" ? tx("Too many tries. Please wait a few minutes and try again.", "محاولات كثيرة. يُرجى الانتظار بضع دقائق ثم المحاولة مرة أخرى.") : w.failed);
    } catch (e) {
      setErr(netSay(w.failed, e));
    } finally { setBusy(""); }
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!v) return setErr(w.pick);
    void send(v);
  }

  if (!edit && held) {
    return (
      <div className="bt-card sp-card">
        <div className="sp-held">
          <div className="sp-held-txt"><p className="sh-held">{held}</p></div>
          <button type="button" className="sp-change" onClick={() => { setV(held); setEdit(true); setOk(false); setErr(""); }}>{w.change}</button>
        </div>
        {ok && <p className="bt-ok" role="status">{w.saved}</p>}
      </div>
    );
  }
  return (
    <form className="bt-card sp-card sh-form" onSubmit={save} noValidate>
      <p id="ac-sh-ask" className="sp-ask">{w.ask}</p>
      {asked ? <p className="sh-why">{w.gateText}</p> : <p className="sh-opt">{w.optional}</p>}
      <ShirtSizes value={v} labelledBy="ac-sh-ask" disabled={!!busy} bad={!!err && !v} onPick={(s) => { setV(s); setErr(""); setOk(false); }} />
      {err && <p className="eg-err" role="alert">{err}</p>}
      {ok && <p className="bt-ok" role="status">{w.saved}</p>}
      <div className="sp-btns">
        <button type="submit" className="ac-go bt-save" disabled={!!busy} aria-busy={busy === "save" || undefined}>{w.save}</button>
        {held && (
          <>
            {!asked && <button type="button" className="sp-change" disabled={!!busy} aria-busy={busy === "remove" || undefined} onClick={() => void send("")}>{w.remove}</button>}
            <button type="button" className="sp-change" disabled={!!busy} onClick={() => { setV(held); setEdit(false); setErr(""); }}>{w.cancel}</button>
          </>
        )}
      </div>
    </form>
  );
}
