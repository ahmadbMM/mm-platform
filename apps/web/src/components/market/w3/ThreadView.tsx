"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import { fmtPattern } from "@/lib/date-pattern";
import {
  MK_INBOX, MK_MESSAGE_MAX, mkCityName, mkClean, mkErrorKey, mkHasId, mkWaHref, type MkMessage, type MkThread, type MkThreadGet,
} from "@/lib/market/core";
import {
  bodyProblem, canAnswerOffer, dayStarts, isOffer, isToday, lastId, lastTheirs, listingMark, mergeMessages, offerAmount, offerHoursLeft, offerStatus, onSale, savedAfterAll,
  otherName, pollDelay, quickReplies, sendOutcome, threadListingHref,
  type MkPending,
} from "@/lib/market/w3";
import { mkGet, mkPost } from "@/lib/market/w3-client";
import MkAmt from "../MkAmt";
import MkIcon from "../MkIcon";
import MkModal from "../MkModal";
import MkPhoto from "../MkPhoto";
import SellerTag from "../SellerTag";
import SoldFlow from "../r2/SoldFlow";
import RulesLink from "../w4/RulesLink";
import { T as S, mkErrorText } from "../Market.text";
import { T } from "../w3.text";
import { useFocusAfter } from "./focus";
import ReportPop from "./ReportPop";
import type { InboxFmt } from "./Inbox";
import { refreshUnread } from "./unread";
import "../w3.css";

// One thread of the Marketplace inbox (/marketplace/inbox/<id>): who it is with (the name they chose, never more), the
// listing's card on top (it stays once the listing is gone, with its state said), the messages, and the box to write
// in with its quick replies. The page draws it with what it read on the server; while it is in view it asks again at a
// gentle interval (/api/market/thread/get: 15 seconds while the talk is going, slower when it is quiet, never while
// the page is hidden), which also brings the other person's WhatsApp button the moment they share it.
//   A message is shown at once as "Sending", then as sent, or "Not sent" with Try again. Words the database refuses
//   (a link) go back in the box with the reason; a phone number opens the centred notice that points at "Share my
//   WhatsApp"; a cap is said in words.
//   "Share my WhatsApp" is offered only when the thread says it may be (the other person has replied and the account
//   is allowed to) and is confirmed in a centred pop-up with the one safety sentence; once shared, the number stays on
//   the thread (the contract's market_share_whatsapp has no way back), which the sharer is told in one line.
//   Block is confirmed in a centred pop-up; only the one who blocked is told there is a block, and may lift it.
//   Report opens the report pop-up for this conversation.
// Round 2: the listing's mini-card with its state stays at the top (K08-A); "Is this still available?" and "Where can
// we meet?" lead the quick replies; Share my WhatsApp, Mark sold to this buyer (the seller, while it is on sale: K13),
// Report and Block are in one menu (a centred pop-up, like every pop-up here). An offer is a card in the conversation
// (K07-A): "Offer 2,900 · Accept / Counter / Decline · ends in 24 h" for the side that did not make it; not binding,
// and accepting reserves or sells nothing.
export default function ThreadView({ initial, fmt }: { initial: MkThreadGet; fmt: InboxFmt }) {
  const s = useLocalize(S);
  const w = useLocalize(T);
  const locale = useTxLocale();
  const id = initial.thread.id;
  const [thread, setThread] = useState<MkThread>(initial.thread);
  const [messages, setMessages] = useState<MkMessage[]>(() => mergeMessages([], initial.messages.filter(mkHasId)));
  const [more, setMore] = useState(initial.more === true);
  const [pending, setPending] = useState<MkPending[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [pop, setPop] = useState<"" | "share" | "block" | "phone" | "menu" | "report" | "sold" | "counter">("");
  const [reportSent, setReportSent] = useState(initial.thread.reported);
  const [answering, setAnswering] = useState<number | null>(null);
  const [counterOf, setCounterOf] = useState<MkMessage | null>(null);
  const [counter, setCounter] = useState("");
  const [popErr, setPopErr] = useState("");
  const [busy, setBusy] = useState<"" | "older" | "share" | "block" | "offer">("");
  const chat = useRef<HTMLElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);              // the list is at its end: a new message keeps it there
  const keep = useRef<number | null>(null); // the list's height before earlier messages were put above
  const seq = useRef(0);
  const active = useRef(0);                // when something last happened here (a message came or went)
  const asking = useRef(false);
  const again = useRef(false);             // a reading was asked for while one was on its way: one more follows it
  const changed = useRef(0);               // counts what this page changed itself (a block, a share, an answer, sold)
  const errId = useId();

  /* ---- reading it again ---- */
  const refresh = useCallback(async () => {
    if (asking.current) { again.current = true; return; }
    asking.current = true;
    let on = true;
    while (on) {
      again.current = false;
      const was = changed.current;
      const r = await mkGet<MkThreadGet>(`/api/market/thread/get?id=${id}`);
      on = again.current;
      if (!r.ok || !mkHasId(r.thread) || !Array.isArray(r.messages)) continue; // a reading that fails leaves the page as it is
      // a reading that set off before this page's own last change (a block, a share) is older than what is on screen:
      // its messages are taken, its thread state is not, and one more reading follows
      if (was === changed.current) setThread(r.thread); else on = true;
      const got = r.messages.filter(mkHasId);
      setMessages((have) => mergeMessages(have, got));
    }
    asking.current = false;
  }, [id]);

  const newest = lastId(messages);
  const arrived = lastTheirs(messages);
  // something came or went: the asking stays quick
  useEffect(() => { active.current = Date.now(); }, [newest]);
  // the page opened, or the other person wrote: the header's unread number is asked for again (this page's readings
  // mark the thread read). The reader's own messages do not change that number, so sending one asks nothing more.
  useEffect(() => { refreshUnread(); }, [arrived]);
  // a pop-up that closed gives the keyboard back to what opened it; "Share my WhatsApp" is gone once the number is
  // shared, and the keyboard then goes to the messages (./focus.ts)
  useFocusAfter(pop !== "", log);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = () => { if (timer) clearTimeout(timer); timer = null; };
    const wait = () => {
      stop();
      if (!live || document.visibilityState !== "visible") return;
      timer = setTimeout(() => { void refresh().then(wait); }, pollDelay(Date.now() - active.current));
    };
    const seen = () => { if (document.visibilityState === "visible") void refresh().then(wait); else stop(); };
    document.addEventListener("visibilitychange", seen);
    wait();
    return () => { live = false; stop(); document.removeEventListener("visibilitychange", seen); };
  }, [refresh]);

  /* ---- where the list is scrolled ---- */
  // The page opens on the conversation: when the box to write in would be below the screen, the page is moved so the
  // messages and the box are both in view (nothing is pinned; the listing's card stays above, a scroll away).
  useEffect(() => {
    const el = chat.current;
    if (el && el.getBoundingClientRect().bottom > window.innerHeight) el.scrollIntoView({ block: "end" });
  }, []);
  useLayoutEffect(() => {
    const el = log.current;
    if (!el) return;
    if (keep.current !== null) { el.scrollTop += el.scrollHeight - keep.current; keep.current = null; }
    else if (stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, pending]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  async function older() {
    if (busy || !messages.length) return;
    setBusy("older");
    const r = await mkGet<MkThreadGet>(`/api/market/thread/get?id=${id}&before=${messages[0].id}`);
    setBusy("");
    if (!r.ok || !Array.isArray(r.messages)) { setErr(r.ok ? "generic" : mkErrorKey(r.error, r.detail)); return; }
    keep.current = log.current?.scrollHeight ?? null;
    setMore(r.more === true);
    setMessages((have) => mergeMessages(have, r.messages.filter(mkHasId)));
  }

  /* ---- sending ---- */
  async function deliver(p: MkPending) {
    const r = await mkPost<{ message: MkMessage }>("/api/market/thread/send", { thread: id, body: p.body });
    if (r.ok && mkHasId(r.message)) {
      const sent = r.message;
      setPending((list) => list.filter((x) => x.key !== p.key));
      setMessages((have) => mergeMessages(have, [sent]));
      return;
    }
    const error = r.ok ? "generic" : r.error;
    const detail = r.ok ? "" : r.detail;
    const out = sendOutcome(error);
    if (out === "edit") {
      setPending((list) => list.filter((x) => x.key !== p.key));
      setText((now) => now || p.body); // back in the box, unless something else was typed meanwhile
      if (error === "phone") setPop("phone"); else setErr(mkErrorKey(error, detail));
      return;
    }
    setPending((list) => list.map((x) => (x.key === p.key ? { ...x, state: "failed", error, detail, retry: out === "retry" } : x)));
    setErr(mkErrorKey(error, detail));
    if (out === "closed") void refresh(); // the thread says for itself whether anything can still be sent
  }
  function send() {
    const problem = bodyProblem(text);
    if (problem === "empty") { box.current?.focus(); return; }
    if (problem === "phone") { setErr(""); setPop("phone"); return; }
    if (problem) { setErr(problem === "link" ? "link" : "input"); return; }
    const item: MkPending = { key: `p${++seq.current}`, body: mkClean(text), state: "sending", after: lastId(messages) };
    setErr("");
    setText("");
    stick.current = true;
    active.current = Date.now();
    setPending((list) => [...list, item]);
    void deliver(item);
  }
  async function retry(p: MkPending) {
    const item: MkPending = { key: p.key, body: p.body, state: "sending", after: p.after };
    setErr("");
    setPending((list) => list.map((x) => (x.key === p.key ? item : x)));
    // the first send may have been saved with its answer lost (a timeout): look before sending a second copy
    const r = await mkGet<MkThreadGet>(`/api/market/thread/get?id=${id}`);
    if (!r.ok || !Array.isArray(r.messages)) {
      // the look itself failed: nothing is known, so nothing is sent (it may be there already); Try again stays
      const error = r.ok ? "generic" : r.error, detail = r.ok ? "" : r.detail;
      setPending((list) => list.map((x) => (x.key === p.key ? { ...item, state: "failed", error, detail, retry: true } : x)));
      setErr(mkErrorKey(error, detail));
      return;
    }
    const got = r.messages.filter(mkHasId);
    const saved = savedAfterAll(item, got);
    if (saved) {
      setPending((list) => list.filter((x) => x.key !== p.key));
      setMessages((have) => mergeMessages(have, got));
      return;
    }
    void deliver(item);
  }

  /* ---- Share my WhatsApp ---- */
  async function share() {
    setBusy("share");
    setPopErr("");
    const r = await mkPost<{ shared: boolean }>("/api/market/thread/whatsapp", { thread: id });
    setBusy("");
    if (!r.ok) { setPopErr(mkErrorKey(r.error, r.detail)); return; }
    changed.current++;
    setThread((t) => ({ ...t, my_wa_shared: true, can_share_wa: false }));
    setPop("");
    void refresh();
  }

  /* ---- offers (round 2, K07) ---- */
  async function answer(m: MkMessage, action: "accept" | "decline" | "counter", amount: number | null = null) {
    setBusy("offer");
    setAnswering(m.id);
    setErr("");
    setPopErr("");
    const r = await mkPost<{ message: MkMessage }>("/api/market/offer/answer", { message: m.id, action, ...(amount !== null ? { amount } : {}) });
    setBusy("");
    setAnswering(null);
    if (!r.ok) { const key = mkErrorKey(r.error, r.detail); if (action === "counter") setPopErr(key); else setErr(key); return; }
    if (mkHasId(r.message)) { const got = r.message; setMessages((have) => mergeMessages(have, [got])); }
    if (action === "counter") { setPop(""); setCounterOf(null); }
    stick.current = true;
    changed.current++;
    void refresh();
  }

  /* ---- block ---- */
  async function block(on: boolean) {
    setBusy("block");
    setPopErr("");
    setErr("");
    const r = await mkPost<{ blocked: boolean }>("/api/market/block", { thread: id, on });
    setBusy("");
    if (!r.ok) { const key = mkErrorKey(r.error, r.detail); if (on) setPopErr(key); else setErr(key); return; }
    const blocked = r.blocked === true;
    changed.current++;
    setThread((t) => ({ ...t, blocked_by_me: blocked, can_send: blocked ? false : t.can_send }));
    setPop("");
    void refresh();
    refreshUnread();
  }

  const l = thread.listing;
  const name = otherName(thread.other, locale, { buyer: w.buyer, seller: s.seller_private });
  const href = threadListingHref(l, thread.role);
  const mark = listingMark(l.status);
  const waHref = thread.other_wa ? mkWaHref(thread.other_wa, w.waHello(l.title)) : null;
  const days = dayStarts(messages);
  const canShare = thread.can_share_wa && !thread.my_wa_shared;
  const canSell = thread.role === "seller" && onSale(l.status);
  const offerCard = (m: MkMessage) => {
    const st = offerStatus(m);
    const left = st === "open" ? offerHoursLeft(m.offer_expires) : null;
    const mayAnswer = canAnswerOffer(m) && thread.can_send;
    return (
      <div className={`mk-r2-offer is-${st}`}>
        <p className="mk-r2-offer-head">
          <span>{m.offer_mine ? w.yourOffer : w.theirOffer}</span>
          <MkAmt n={typeof m.amount === "number" ? m.amount : 0} word={s.sar} className="mk-r2-offer-amt" />
        </p>
        {mayAnswer ? (
          <div className="mk-r2-offer-acts">
            <button type="button" className="mk-btn" disabled={busy === "offer"} aria-busy={answering === m.id || undefined} onClick={() => void answer(m, "accept")}>{w.accept}</button>
            <button type="button" className="mk-btn2" disabled={busy === "offer"} onClick={() => { setCounterOf(m); setCounter(typeof m.amount === "number" ? String(m.amount) : ""); setPopErr(""); setPop("counter"); }}>{w.counter}</button>
            <button type="button" className="mk-btn2" disabled={busy === "offer"} onClick={() => void answer(m, "decline")}>{w.decline}</button>
          </div>
        ) : null}
        <p className="mk-r2-offer-state">{st === "open" ? (left !== null ? w.endsIn(left) : w.offerState.open) : w.offerState[st]}</p>
      </div>
    );
  };
  const item = (
    <>
      <MkPhoto name={l.photo} alt="" small noPhoto={s.noPhoto} className="mk-w3-item-ph" />
      <span className="mk-w3-item-main">
        <span className="mk-w3-item-title mk-user" dir="auto">{l.title}</span>
        <span className="mk-w3-item-sub"><MkAmt n={l.price} word={s.sar} /><span aria-hidden="true">·</span><span>{mkCityName(l.city, locale)}</span></span>
        {mark && <span className={`mk-status${mark === "offSale" ? "" : ` mk-${mark.replace("_", "-")}`}`}>{mark === "offSale" ? w.offSale : s[mark]}</span>}
      </span>
      {href && <MkIcon name="next" size={18} flip className="mk-w3-item-go" />}
    </>
  );

  return (
    <div className="mk-w3-thread">
      <Link className="mk-link mk-w3-back" href={MK_INBOX}><MkIcon name="back" size={16} flip />{s.inbox}</Link>
      <div className="mk-w3-who">
        <h1 className="mk-w3-h mk-user" dir="auto">{name}</h1>
        {(thread.other.kind === "shop" || (thread.other.kind === "private" && !!thread.other.name?.trim())) && <SellerTag kind={thread.other.kind} t={s} />}
        <button type="button" className="mk-r2-more" aria-label={w.more} title={w.more} aria-haspopup="dialog" onClick={() => { setPopErr(""); setPop("menu"); }}>
          <svg viewBox="0 0 24 24" width={22} height={22} fill="currentColor" aria-hidden="true" focusable="false"><circle cx="5.5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="18.5" cy="12" r="1.8" /></svg>
        </button>
      </div>
      {href ? <Link className="mk-card mk-w3-item" href={href}>{item}</Link> : <div className="mk-card mk-w3-item">{item}</div>}

      {waHref && <a className="mk-btn mk-btn-wide" href={waHref} target="_blank" rel="noopener noreferrer"><MkIcon name="whatsapp" size={18} />{w.waOpen}</a>}

      <section ref={chat} className="mk-w3-chat" aria-label={w.messages}>
        <div ref={log} className="mk-w3-log" role="log" aria-label={w.messages} aria-live="polite" tabIndex={0}
          onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
          {more && (
            <button type="button" className="mk-link mk-w3-older" onClick={() => void older()} disabled={busy === "older"} aria-busy={busy === "older" || undefined}>
              <MkIcon name="clock" size={16} />{w.earlier}
            </button>
          )}
          {messages.map((m) => (
            <div key={m.id} className="mk-w3-turn">
              {days.has(m.id) && <p className="mk-w3-day" suppressHydrationWarning>{isToday(m.at) ? w.today : fmtPattern(fmt.day, m.at)}</p>}
              <div className={`mk-w3-msg${m.mine ? " is-mine" : ""}`}>
                {isOffer(m) ? offerCard(m) : <p className="mk-w3-bubble"><span className="mk-user" dir="auto">{m.body}</span></p>}
                <time className="mk-w3-when" dateTime={m.at}>{fmtPattern(fmt.time, m.at)}</time>
              </div>
            </div>
          ))}
          {pending.map((p) => (
            <div key={p.key} className={`mk-w3-msg is-mine ${p.state === "failed" ? "is-failed" : "is-pending"}`}>
              <p className="mk-w3-bubble"><span className="mk-user" dir="auto">{p.body}</span></p>
              {p.state === "sending"
                ? <span className="mk-w3-when" role="status">{w.sending}</span>
                : (
                  <span className="mk-w3-when mk-w3-fail">
                    <MkIcon name="alert" size={14} />{w.notSent}
                    {p.retry && <button type="button" className="mk-link" onClick={() => { void retry(p); }}>{s.retry}</button>}
                  </span>
                )}
            </div>
          ))}
        </div>

        {thread.can_send ? (
          <form className="mk-w3-send" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <div className="mk-chips mk-w3-quick" role="group" aria-label={w.quick}>
              {canShare && (
                <button type="button" className="mk-chip mk-w3-wa-chip" onClick={() => { setPopErr(""); setPop("share"); }} aria-haspopup="dialog"><MkIcon name="whatsapp" size={16} />{w.shareWa}</button>
              )}
              {quickReplies(thread.role, thread.hub).map((k) => (
                <button key={k} type="button" className="mk-chip" onClick={() => { setText(w[k]); setErr(""); box.current?.focus(); }}>{w[k]}</button>
              ))}
            </div>
            {err && <p id={errId} className="mk-err" role="alert">{mkErrorText(s, err)}</p>}
            <div className="mk-w3-box">
              <textarea ref={box} dir="auto" rows={1} maxLength={MK_MESSAGE_MAX} value={text} aria-label={w.write} placeholder={w.write} enterKeyHint="send"
                aria-invalid={err ? true : undefined} aria-describedby={err ? errId : undefined}
                onChange={(e) => { setText(e.target.value); if (err) setErr(""); }}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
              <button type="submit" className="mk-btn mk-w3-go" aria-label={w.send}><MkIcon name="send" size={20} flip /></button>
            </div>
          </form>
        ) : (
          <div className="mk-w3-closed">
            {err && <p className="mk-err" role="alert">{mkErrorText(s, err)}</p>}
            <p>{thread.blocked_by_me ? w.blockedByMe : w.closed}</p>
            {canShare && (
              <button type="button" className="mk-btn2" onClick={() => { setPopErr(""); setPop("share"); }} aria-haspopup="dialog"><MkIcon name="whatsapp" size={18} />{w.shareWa}</button>
            )}
          </div>
        )}
      </section>

      {thread.my_wa_shared && (
        <p className="mk-w3-shared">
          <span><MkIcon name="whatsapp" size={16} />{w.waShared}</span>
        </p>
      )}
      <div className="mk-w3-acts">
        {thread.blocked_by_me && <button type="button" className="mk-link" onClick={() => void block(false)} disabled={busy === "block"}><MkIcon name="block" size={16} />{w.unblock}</button>}
        <RulesLink t={s} anchor="safety" />
      </div>

      {pop === "menu" && (
        <MkModal title={w.options} onClose={() => setPop("")}>
          <div className="mk-r2-menu">
            {canShare && <button type="button" className="mk-btn2" onClick={() => { setPopErr(""); setPop("share"); }}><MkIcon name="whatsapp" size={18} />{w.shareWa}</button>}
            {canSell && <button type="button" className="mk-btn2" onClick={() => setPop("sold")}><MkIcon name="tick" size={18} />{w.markSoldTo}</button>}
            {reportSent
              ? <span className="mk-w3-reported"><MkIcon name="tick" size={16} />{w.reported}</span>
              : <button type="button" className="mk-btn2" onClick={() => setPop("report")}><MkIcon name="flag" size={18} />{s.report}</button>}
            {!thread.blocked_by_me && <button type="button" className="mk-btn2 mk-btn-red" onClick={() => { setPopErr(""); setPop("block"); }}><MkIcon name="block" size={18} />{w.block}</button>}
          </div>
        </MkModal>
      )}
      {pop === "report" && <ReportPop target="thread" refId={id} onClose={() => setPop("")} onSent={() => setReportSent(true)} />}
      {pop === "sold" && (
        <SoldFlow listing={{ id: l.id, title: l.title, price: l.price }} thread={id}
          onSold={() => setThread((x) => ({ ...x, listing: { ...x.listing, status: "sold" } }))} onClose={() => { setPop(""); changed.current++; void refresh(); }} />
      )}
      {pop === "counter" && counterOf && (
        <MkModal title={w.counterTitle} onClose={() => setPop("")} busy={busy === "offer"}>
          <form onSubmit={(e) => { e.preventDefault(); const n = offerAmount(counter); if (n === null) { setPopErr("input"); return; } void answer(counterOf, "counter", n); }} noValidate>
            <div className="mk-field">
              <label htmlFor={`${errId}-c`}>{w.offerAmount}</label>
              <span className="mk-w2-money">
                <span className="mk-amt" aria-hidden="true">{"⃁"}</span>
                <input id={`${errId}-c`} type="text" inputMode="numeric" dir="ltr" autoComplete="off" maxLength={9} value={counter} onChange={(e) => { setCounter(e.target.value); setPopErr(""); }} />
              </span>
            </div>
            {popErr && <p className="mk-err" role="alert">{mkErrorText(s, popErr)}</p>}
            <div className="mk-pop-acts">
              <button type="button" className="mk-btn2" onClick={() => setPop("")} disabled={busy === "offer"}>{s.cancel}</button>
              <button type="submit" className="mk-btn" disabled={busy === "offer"} aria-busy={busy === "offer" || undefined}>{w.counterSend}</button>
            </div>
          </form>
        </MkModal>
      )}

      {pop === "phone" && (
        <MkModal title={w.phoneTitle} onClose={() => setPop("")}>
          <p>{w.phoneBody}</p>
          <div className="mk-pop-acts">
            {canShare && <button type="button" className="mk-btn" onClick={() => { setPopErr(""); setPop("share"); }}><MkIcon name="whatsapp" size={18} />{w.shareWa}</button>}
            <button type="button" className={canShare ? "mk-btn2" : "mk-btn"} onClick={() => setPop("")}>{w.ok}</button>
          </div>
        </MkModal>
      )}
      {pop === "share" && (
        <MkModal title={w.shareWa} onClose={() => setPop("")} busy={busy === "share"}>
          <p>{w.shareWaBody}</p>
          <p className="mk-w3-safety"><MkIcon name="shield" size={18} /><span>{s.safety}</span></p>
          {popErr && <p className="mk-err" role="alert">{mkErrorText(s, popErr)}</p>}
          <div className="mk-pop-acts">
            <button type="button" className="mk-btn" onClick={() => void share()} disabled={busy === "share"} aria-busy={busy === "share" || undefined}><MkIcon name="whatsapp" size={18} />{w.share}</button>
            <button type="button" className="mk-btn2" onClick={() => setPop("")} disabled={busy === "share"}>{s.cancel}</button>
          </div>
        </MkModal>
      )}
      {pop === "block" && (
        <MkModal title={w.blockTitle} onClose={() => setPop("")} busy={busy === "block"}>
          <p>{w.blockBody}</p>
          {popErr && <p className="mk-err" role="alert">{mkErrorText(s, popErr)}</p>}
          <div className="mk-pop-acts">
            <button type="button" className="mk-btn2 mk-btn-red" onClick={() => void block(true)} disabled={busy === "block"} aria-busy={busy === "block" || undefined}><MkIcon name="block" size={18} />{w.block}</button>
            <button type="button" className="mk-btn2" onClick={() => setPop("")} disabled={busy === "block"}>{s.cancel}</button>
          </div>
        </MkModal>
      )}
    </div>
  );
}
