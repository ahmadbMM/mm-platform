"use client";

import "@/components/account/rating.css";
import "./care.css";
import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { useTxLocale } from "@/i18n/TxProvider";
import { CARE_CAUSES, FEEDBACK_KINDS, FEEDBACK_NAME_MAX, FEEDBACK_TEXT_MAX, cleanFeedback, type CareCause, type FeedbackError, type FeedbackKind } from "@/lib/care";
import { dialOptions, emPhone } from "@/lib/emergency";
import { careWords } from "./Care.words";
import CareEnd from "./CareEnd";

// micromobility.sa/feedback (Care, 2026-12-03; W03): the form a QR at the return desk opens, no account needed - name,
// mobile under its dial code, which ride (its date if they like; the circuit, Petromin or another), a score from 1 to
// 10, what went wrong under a low score (the rating's chips) and their words. It goes to /api/feedback, which hands it
// to public_feedback_send; the database opens a case for staff's Care section. The thank-you follows ('limit' too, the
// owner's rule), after a low score the team's promise to message. Each problem is said under its own box.
const never = () => () => {};

export default function FeedbackForm({ today, careLow }: { today: string; careLow: number }) {
  const locale = useTxLocale();
  const w = careWords(locale), f = w.fb;
  const id = useId();
  const onClient = useSyncExternalStore(never, () => true, () => false);
  const dials = useMemo(() => (onClient ? dialOptions(locale) : [{ value: "+966", label: "+966" }]), [onClient, locale]);
  const [name, setName] = useState("");
  const [cc, setCc] = useState("+966");
  const [phone, setPhone] = useState("");
  const [date, setDate] = useState("");
  const [kind, setKind] = useState<FeedbackKind | "">("");
  const [score, setScore] = useState(0);
  const [causes, setCauses] = useState<CareCause[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState<FeedbackError | null>(null);
  const [fail, setFail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<"low" | "ok" | null>(null);
  const low = score > 0 && score <= careLow;

  if (done) return <div className="fb-card"><CareEnd low={done === "low"} text={f.thanks} /></div>;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setFail("");
    const body = { name, phone: emPhone(cc, phone), date, kind, score, causes: low ? causes : [], text, lang: locale };
    const c = cleanFeedback(body, today, careLow);
    if ("error" in c) {
      setErr(c.error);
      requestAnimationFrame(() => document.getElementById(`${id}-${c.error}`)?.focus());
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      const r = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const b = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (b.ok) { setDone(low ? "low" : "ok"); return; }
      setFail(b.error === "bad" ? f.errors.bad : f.errors.generic);
    } catch {
      setFail(f.errors.generic);
    }
    setBusy(false);
  }

  const under = (k: FeedbackError) => (err === k ? <p className="ac-err" role="alert">{f.errors[k]}</p> : null);
  const bad = (k: FeedbackError) => (err === k ? { "aria-invalid": true as const } : {});

  return (
    <form className="fb-card rg-form" onSubmit={send} noValidate>
      <label className="fb-field">
        <span>{f.name}</span>
        <input id={`${id}-name`} className="fb-input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={FEEDBACK_NAME_MAX} {...bad("name")} />
        {under("name")}
      </label>
      <div className="fb-field">
        <label htmlFor={`${id}-phone`}>{f.phone}</label>
        <div className="fb-phone" dir="ltr">
          <select className="fb-input fb-cc" aria-label={f.dialCode} value={cc} onChange={(e) => setCc(e.target.value)}>
            {dials.map((o, i) => <option key={`${i}-${o.value}`} value={o.value}>{o.label}</option>)}
          </select>
          <input id={`${id}-phone`} className="fb-input" value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel-national" maxLength={20} {...bad("phone")} />
        </div>
        {under("phone")}
      </div>
      <div className="fb-field">
        <span id={`${id}-kl`}>{f.kind}</span>
        <div id={`${id}-kind`} className="rg-yn" role="group" aria-labelledby={`${id}-kl`} tabIndex={-1}>
          {FEEDBACK_KINDS.map((k) => (
            <button key={k} type="button" className={kind === k ? "on" : ""} aria-pressed={kind === k} data-kind={k} onClick={() => setKind(k)}>{f.kinds[k]}</button>
          ))}
        </div>
        {under("kind")}
      </div>
      <label className="fb-field">
        <span>{f.date}</span>
        <input id={`${id}-date`} className="fb-input fb-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} {...bad("date")} />
        {under("date")}
      </label>
      <div className="fb-field">
        <span id={`${id}-sl`}>{f.score}</span>
        <div id={`${id}-score`} className="rg-scale" role="group" aria-labelledby={`${id}-sl`} tabIndex={-1}>
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" className={score === n ? "on" : ""} aria-pressed={score === n} onClick={() => setScore(n)}>{n}</button>
          ))}
        </div>
        {under("score")}
      </div>
      {low && (
        <div className="fb-field">
          <span id={`${id}-cl`}>{w.causesQ}</span>
          <div className="rg-chips" role="group" aria-labelledby={`${id}-cl`}>
            {CARE_CAUSES.map((c) => {
              const on = causes.includes(c);
              return <button key={c} type="button" className={on ? "on" : ""} aria-pressed={on} data-cause={c} onClick={() => setCauses((x) => (on ? x.filter((y) => y !== c) : CARE_CAUSES.filter((y) => y === c || x.includes(y))))}>{w.cause[c]}</button>;
            })}
          </div>
        </div>
      )}
      <label className="rr-note">{f.text}<textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={FEEDBACK_TEXT_MAX} rows={4} /></label>
      {fail && <p className="ac-err" role="alert">{fail}</p>}
      <button type="submit" className="rr-send" disabled={busy}>{busy ? f.sending : f.send}</button>
    </form>
  );
}
