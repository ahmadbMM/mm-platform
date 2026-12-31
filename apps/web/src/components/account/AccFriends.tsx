"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { friendCode } from "@/lib/friends";
import type { AccWords } from "./AccountMenu.words";
import type { FriendsWords } from "./Friends.words";
import { reloadSignedOut } from "./AccForm";
import { takeFriendCode } from "./FriendLink";

// My Account's Friends (the user, 2026-12-31; the booking app's _palPaint): the account's code with Share, Copy link and New
// code, a box for a friend's code, the friends, each with Remove, and the rides booked for them, each with Cancel while it
// may still be taken back. A code, typed or from a friend's link, is asked about by its owner's first name before the two
// connect. Every question is one centred pop-up.
export type FriendRow = { id: string; name: string; what: string; can?: boolean };
type Ref = { yourCode: string; share: string; copy: string; copied: string };
type Ask = { title: string; name: string; text?: string; yes: string; no: string; red?: boolean; go: () => Promise<void> };
type Answer = { ok?: boolean; error?: string; first?: string; code?: string };

export default function AccFriends({ w, fw, removeAsk, ref_, code: code0, friends, rides }: { w: AccWords; fw: FriendsWords; removeAsk: string; ref_: Ref; code: string; friends: FriendRow[]; rides: FriendRow[] }) {
  const router = useRouter();
  const [made, setMade] = useState("");
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState("");
  const [say, setSay] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const dlg = useRef<HTMLDialogElement>(null), box = useRef<HTMLInputElement>(null);
  const code = made || code0;
  const link = () => `${window.location.origin}/account/friends?friend=${encodeURIComponent(code)}`;

  /** The route's answer; null once the page is on its way to the sign-in. */
  async function call(body: Record<string, unknown>): Promise<Answer | null> {
    try {
      const res = await fetch("/api/account/friends", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (res.status === 401) { reloadSignedOut(); return null; }
      return (await res.json().catch(() => ({}))) as Answer;
    } catch { return {}; }
  }
  const why = (e: string | undefined) => (e === "none" ? fw.errNone : e === "self" ? fw.errSelf : e === "already" ? fw.errDone : e === "full" ? fw.errFull : e === "busy" ? w.errBusy : e === "late" ? fw.offNo : w.errConn);
  /** One write, then the page drawn again from the server. */
  async function run(body: Record<string, unknown>, done: (b: Answer) => string) {
    if (busy) return;
    setBusy(true); setErr(""); setSay("");
    const b = await call(body);
    if (!b) return;
    setBusy(false);
    if (b.ok) setSay(done(b)); else setErr(why(b.error));
    router.refresh();
  }
  async function connect(k: string) {
    if (busy) return;
    if (!k) { box.current?.focus(); return; }
    setBusy(true); setErr(""); setSay("");
    const b = await call({ op: "peek", code: k });
    if (!b) return;
    setBusy(false);
    if (!b.ok) { setErr(why(b.error)); return; }
    setAsk({ title: fw.ask, name: b.first ?? "", text: fw.askText, yes: fw.connect, no: w.cancel, go: () => run({ op: "connect", code: k }, (r) => { setTyped(""); return fw.done.replace("{0}", r.first ?? ""); }) });
  }
  useEffect(() => { if (ask) dlg.current?.showModal(); }, [ask]); // each question a new object, asked as it is set
  useEffect(() => {
    // once, as the page opens (after the first paint, so a development double mount takes the code once)
    const t = window.setTimeout(() => { const k = takeFriendCode(); if (k) { setTyped(k); void connect(k); } }, 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function copy() { try { await navigator.clipboard.writeText(link()); setNote(ref_.copied); } catch { setNote(link()); } }
  async function share() {
    const text = fw.msg.replace("{0}", link()).replace("{1}", code);
    if (!navigator.share) { window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener"); return; }
    try { await navigator.share({ text }); } catch (e) { if ((e as Error)?.name !== "AbortError") await copy(); }
  }

  const rows = (l: FriendRow[], label: string, word: string, tap: (r: FriendRow) => void) => (
    <ul className="acm-card acm-card-list acm-rd" aria-label={label}>
      {l.map((r) => (
        <li key={r.id}>
          <span className="acm-rd-w"><span className="acm-rd-n"><bdi translate="no">{r.name}</bdi></span>{r.what && <span className="acm-rd-d">{r.what}</span>}</span>
          {r.can !== false && <button type="button" className="acm-rd-x" aria-label={`${word} · ${r.name}`} aria-disabled={busy || undefined} onClick={() => { if (!busy) tap(r); }}>{word}</button>}
        </li>
      ))}
    </ul>
  );
  const [t0, t1 = ""] = (ask?.title ?? "").split("{0}");
  return (
    <>
      <div className="acm-card acm-host">
        <section className="ac-ref" aria-label={fw.title}>
          <div className="ac-ref-code"><span>{ref_.yourCode}</span><strong dir="ltr">{code}</strong></div>
          <div className="ac-ref-btns">
            <button type="button" className="ac-go" onClick={() => void share()}>{ref_.share}</button>
            <button type="button" className="ac-ref-copy" onClick={() => void copy()}>{ref_.copy}</button>
          </div>
          {note && <p className="ac-ref-note" role="status">{note}</p>}
          <button type="button" className="acm-fr-new" aria-disabled={busy || undefined}
            onClick={() => { if (!busy) setAsk({ title: fw.freshAsk, name: "", text: fw.freshText, yes: fw.fresh, no: w.cancel, go: () => run({ op: "new" }, (b) => { setMade(b.code ?? ""); setNote(""); return ""; }) }); }}>{fw.fresh}</button>
          <form className="ac-ref-enter" noValidate onSubmit={(e) => { e.preventDefault(); void connect(friendCode(typed)); }}>
            <label htmlFor="acm-fr-in">{fw.enter}</label>
            <div className="ac-ref-row">
              <input ref={box} id="acm-fr-in" type="text" dir="ltr" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={120} value={typed} onChange={(e) => { setTyped(e.target.value); setErr(""); }} />
              <button type="submit" className="ac-ref-copy" aria-busy={busy || undefined}>{fw.connect}</button>
            </div>
          </form>
        </section>
      </div>
      {err && <p className="acm-err" role="alert">{err}</p>}
      <p className="acm-fr-say" role="status">{say}</p>
      {friends.length ? rows(friends, fw.title, w.remove, (r) => setAsk({ title: removeAsk, name: r.name, yes: w.remove, no: w.cancel, red: true, go: () => run({ op: "remove", id: r.id }, () => "") }))
        : <div className="acm-card"><p className="acm-text acm-rd-none">{fw.none}</p></div>}
      {rides.length > 0 && <><h3 className="acm-fr-h">{fw.rides}</h3>
        {rows(rides, fw.rides, w.cancel, (r) => setAsk({ title: fw.offAsk, name: r.name, yes: fw.off, no: fw.close, red: true, go: () => run({ op: "cancel", id: r.id }, () => fw.offOk) }))}</>}
      <dialog ref={dlg} className="acm-dlg" aria-labelledby="acm-fr-dh" onClick={(e) => { if (e.target === e.currentTarget) dlg.current?.close(); }}>
        <h2 id="acm-fr-dh">{t0}<bdi translate="no">{ask?.name}</bdi>{t1}</h2>
        {ask?.text && <p className="acm-text">{ask.text}</p>}
        <div className="acm-dlg-btns">
          <button type="button" className={`acm-btn${ask?.red ? " acm-btn-red" : ""}`} onClick={() => { dlg.current?.close(); void ask?.go(); }}>{ask?.yes}</button>
          <button type="button" className="acm-btn acm-btn-line" onClick={() => dlg.current?.close()}>{ask?.no}</button>
        </div>
      </dialog>
    </>
  );
}
