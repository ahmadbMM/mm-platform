"use client";

import "@/components/account/form-styles";
import "./sport.css";
import "./cake.css";
import { useState } from "react";
import { useTxLocale } from "@/i18n/TxProvider";
import { cakeProblem, type CakeAnswer, type CakeChoice } from "@/lib/cake";
import { accWords } from "./AccountMenu.words";
import { cakeWords } from "./Cake.words";
import { uploadCakePicture } from "./cakePicture";
import { netSay } from "@/lib/net-words";

// My Account's Birthday cake (lib/cake.ts; the booking app, 2026-12-18): what goes on a Community member's cake in their
// birthday week - a picture of their own, or just their name. An answer reads as one line (the picture's thumbnail, or
// Just my name and the name) with Change; no answer (or Change) is the two choices, with My picture the picker (its
// preview, Choose a picture or Choose another, and its hint) and with Just my name the account's name and its hint, then
// Save, and Cancel when there was an answer. A picked picture is shrunk in the browser and stored at once through
// /api/account/cake/picture; Save posts the choice (and that picture's address) to /api/account/cake. The page reads the
// answer server-side (customer_cake) and shows the card to a member who is asked or anyone who has answered. Its frame and
// buttons are the sport card's (bt-card, sp-yn, ac-go, sp-change).
export default function CakeCard({ initial, name }: { initial: CakeAnswer; name: string }) {
  const locale = useTxLocale();
  const w = cakeWords(locale);
  const aw = accWords(locale);
  const [held, setHeld] = useState<CakeAnswer>(initial);
  const [edit, setEdit] = useState(initial.choice === null);
  const [v, setV] = useState<CakeAnswer>(initial);
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(false);
  const [err, setErr] = useState("");
  const [bad, setBad] = useState<"pick" | "pic" | null>(null);
  const [ok, setOk] = useState(false);
  const say = (p: "pick" | "pic") => { setBad(p); setErr(p === "pick" ? aw.errPick : w.errNoPic); };
  const choose = (c: CakeChoice) => { setV((x) => ({ ...x, choice: c })); setErr(""); setBad(null); setOk(false); };

  async function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || up) return;
    setUp(true); setErr(""); setBad(null); setOk(false);
    const r = await uploadCakePicture(file);
    setUp(false);
    // the choice stays the rider's: Just my name tapped while the picture was on its way is not turned back
    if ("pic" in r) return setV((x) => ({ ...x, pic: r.pic }));
    if (r.error === "signin") return window.location.reload();
    setErr(r.error === "read" || r.error === "invalid" || r.error === "large" ? w.errRead : r.error === "busy" ? aw.errBusy : netSay(aw.errConn, r.error));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy || up) return;
    setErr(""); setBad(null); setOk(false);
    const p = cakeProblem(v);
    if (p) return say(p);
    const now: CakeAnswer = { choice: v.choice, pic: v.choice === "pic" ? v.pic : null };
    setBusy(true);
    try {
      const r = await fetch("/api/account/cake", {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(now),
      });
      const b = (await r.json().catch(() => null)) as { ok?: boolean; error?: string; problem?: "pick" | "pic" } | null;
      if (b?.ok) {
        setHeld(now); setV(now); setEdit(false); setOk(true);
        return;
      }
      // the account's session has ended: the page drawn again is signed out
      if (b?.error === "signin") return window.location.reload();
      if (b?.error === "refused") return say(b.problem ?? "pick");
      setErr(b?.error === "busy" ? aw.errBusy : aw.errConn);
    } catch (e) {
      setErr(netSay(aw.errConn, e));
    } finally { setBusy(false); }
  }

  if (!edit && held.choice) {
    return (
      <div className="bt-card sp-card">
        <div className="sp-held">
          {held.choice === "pic" && held.pic
            ? <div className="sp-held-txt"><img className="ck-thumb" src={held.pic} alt={w.optPic} width={64} height={64} decoding="async" /></div>
            : <div className="sp-held-txt"><p className="sp-held-yn">{w.optName}</p><p className="sp-held-feds ck-name-line">{name}</p></div>}
          <button type="button" className="sp-change" onClick={() => { setV(held); setEdit(true); setOk(false); setErr(""); setBad(null); }}>{aw.change}</button>
        </div>
        {ok && <p className="bt-ok" role="status">{aw.saved}</p>}
      </div>
    );
  }
  return (
    <form className="bt-card sp-card ck-form" onSubmit={save} noValidate>
      <p id="ac-ck-ask" className="sp-ask">{w.ask}</p>
      <p className="ck-sub">{w.sub}</p>
      <div className={`sp-yn${bad === "pick" ? " ck-bad" : ""}`} role="group" aria-labelledby="ac-ck-ask">
        <button type="button" aria-pressed={v.choice === "pic"} disabled={busy} onClick={() => choose("pic")}>{w.optPic}</button>
        <button type="button" aria-pressed={v.choice === "name"} disabled={busy} onClick={() => choose("name")}>{w.optName}</button>
      </div>
      {v.choice === "pic" && (
        <div className="ck-pic">
          {v.pic && <img className="ck-preview" src={v.pic} alt={w.optPic} decoding="async" />}
          <label className={`sp-change ck-pick${bad === "pic" ? " ck-bad" : ""}`} aria-busy={up || undefined}>
            {v.pic ? w.again : w.pick}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/*" className="ck-file" onChange={pickFile} disabled={up || busy} aria-describedby="ac-ck-pichint" />
          </label>
          <p id="ac-ck-pichint" className="ck-hint">{w.picHint}</p>
        </div>
      )}
      {v.choice === "name" && (
        <div className="ck-pic">
          <p className="ck-name">{name}</p>
          <p className="ck-hint">{w.nameHint}</p>
        </div>
      )}
      {err && <p className="eg-err" role="alert">{err}</p>}
      <div className="sp-btns">
        <button type="submit" className="ac-go bt-save" disabled={busy || up} aria-busy={busy || undefined}>{aw.save}</button>
        {held.choice && (
          <button type="button" className="sp-change" disabled={busy || up} onClick={() => { setV(held); setEdit(false); setErr(""); setBad(null); }}>{aw.cancel}</button>
        )}
      </div>
    </form>
  );
}
