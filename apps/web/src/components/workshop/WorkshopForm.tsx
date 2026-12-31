"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cleanName, nameOk, namePartsOk, normalizePhone, rpc, toAsciiDigits } from "@/lib/rpc-client";
import type { Hours } from "@/lib/store-hours";
import { dayOptions, riyadhClock, timesFor } from "@/lib/workshop-days";
import { fmtPattern, type DatePattern } from "@/lib/date-pattern";
import { fmtClock } from "@/lib/clock";
import { fmtSar } from "@/lib/fill";
import { useLocalize } from "@/i18n/TxProvider";
import { T } from "./WorkshopForm.text";
import { netSay } from "@/lib/net-words";

// The Workshop request card (Workshop.dc.html, right column). The customer picks how the bike
// gets to us, a service (or describes the problem and gets one suggested), optional parts, a
// preferred day and time, and leaves a name and phone. It goes to the staff page through
// workshop_request(); the team confirms by phone. Nothing is charged online.
// pos: the service's place (from 1) in the staff list, which a symptom's "service no." names
export type Service = { id: string; pos: number; name: string; sub: string; price: number; mins: number; includes: string[] };
export type WorkshopFormProps = {
  locale: string;
  formTitle: string; formSub: string;
  services: Service[];
  symptoms: { label: string; service: number }[];
  parts: { id: string; label: string; price: number }[];
  wait: boolean; pickup: boolean; pickupFee: number;
  /** Riyadh wall clock when the page was made, "YYYY-MM-DDTHH:MM" (see lib/workshop-days). */
  now: string; days: number; times: string[]; hours: Hours;
  /** How the page's language writes a day ("Mon 5 Oct"), described by the server (lib/date-pattern). */
  dayFmt: DatePattern;
  doneTitle: string; doneText: string;
  /** The notes as the form opens: a store order's free first check-up names its order (builder B4, N12). */
  startNotes?: string;
};


type Lane = "dropoff" | "wait" | "pickup";
// Two Riyadh clocks ("YYYY-MM-DDTHH:MM") compare as they read: the later of the two.
const later = (a: string, b: string) => (a > b ? a : b);

export default function WorkshopForm(p: WorkshopFormProps) {
  const t = useLocalize(T);
  const [lane, setLane] = useState<Lane>("dropoff");
  const [addr, setAddr] = useState("");
  const [svc, setSvc] = useState(0);
  const [symptom, setSymptom] = useState(-1);
  const svcAt = (n: number) => (n >= 1 ? p.services.findIndex((x) => x.pos === n) : -1); // a symptom's service, by its place in the staff list
  const [parts, setParts] = useState<Record<string, boolean>>({});
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [bike, setBike] = useState("");
  const [notes, setNotes] = useState(p.startNotes ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");
  const [codeIn, setCodeIn] = useState("");
  // mine: a code that belongs to the signed-in rider (promo_codes.customer_id), looked up and sent with their own id and
  // token through the site's server (/api/booking/promo, /api/booking/workshop), as the booking flow does
  const [promo, setPromo] = useState<{ code: string; kind: string; value: number; mine?: boolean } | null>(null);
  const [codeErr, setCodeErr] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);
  // The box a message is about is marked invalid, described by the message and takes the keyboard (LearnForm's way).
  const errId = useId();
  const fields = useRef<HTMLDivElement>(null);
  const [bad, setBad] = useState<{ f: string } | null>(null);
  useEffect(() => {
    if (!bad) return;
    const el = fields.current?.querySelector<HTMLElement>("[aria-invalid='true']");
    el?.scrollIntoView({ block: "center" });
    el?.focus({ preventScroll: true });
  }, [bad]);
  const fail = (msg: string, f = "") => { setErr(msg); setBad(f ? { f } : null); };
  const mark = (f: string) => (bad?.f === f ? { "aria-invalid": true as const, "aria-describedby": errId } : {});
  // The form gives way to its reference (and back again): focus follows, so it is not lost with
  // the button that was pressed.
  const doneBox = useRef<HTMLDivElement>(null);
  const formTitle = useRef<HTMLHeadingElement>(null);
  const again = useRef(false);
  // the references this page has shown: the server answers a request it already has (same phone, service and day
  // within 10 minutes) with that one's reference and `repeat`, and after "Request another" that is no new request
  const shown = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (done) doneBox.current?.focus();
    else if (again.current) { again.current = false; formTitle.current?.focus(); }
  }, [done]);

  // The clock the days and times count from: the page's, then Riyadh's as the browser reads it once
  // the page has drawn, and again whenever the visitor comes back to the tab - a page kept in a cache
  // or left open overnight would otherwise offer days that have passed. The later of the two, so a
  // phone whose clock runs behind never brings a past day back.
  const [now, setNow] = useState(p.now);
  useEffect(() => {
    const tick = () => setNow((n) => later(riyadhClock(new Date()), n));
    const first = setTimeout(tick, 0);
    const back = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", back);
    return () => { clearTimeout(first); document.removeEventListener("visibilitychange", back); };
  }, []);

  const money = (n: number) => (n === 0 ? t.free : fmtSar(n, p.locale));
  const dayList = useMemo(
    () => dayOptions(now, p.days, p.hours, p.times).map((iso) => ({ iso, label: fmtPattern(p.dayFmt, iso) })),
    [p.dayFmt, now, p.days, p.hours, p.times],
  );
  const timeList = day ? timesFor(day, now, p.times, p.hours) : p.times;
  function pickDay(iso: string) {
    setDay(iso);
    if (time && !timesFor(iso, now, p.times, p.hours).includes(time)) setTime("");
  }

  const service = p.services[svc];
  const partsTotal = p.parts.reduce((s, x) => s + (parts[x.id] ? x.price : 0), 0);
  const gross = (service ? service.price : 0) + partsTotal + (lane === "pickup" ? p.pickupFee : 0);
  // A code (an ambassador's, or any promo code the booking app takes) comes off the estimate;
  // the workshop confirms the final price.
  const off = !promo ? 0 : promo.kind === "flat" ? Math.min(promo.value, gross) : Math.round(gross * promo.value) / 100;
  const total = Math.max(0, Math.round(gross - off)); // an estimate: whole riyals
  async function applyCode() {
    setCodeErr("");
    const v = toAsciiDigits(codeIn.trim());
    if (!v || codeBusy) return;
    setCodeBusy(true);
    try {
      type Look = { ok: boolean; code?: string; kind?: string; value?: number; applies_to?: string | null; session_id?: string | null; ride_kind?: string | null; reason?: string };
      let r = await rpc<Look>("promo_lookup", { p_code: v });
      let mine = false;
      if (!r.ok && r.reason === "not_yours") {
        // a code that belongs to one account: asked again with the signed-in rider's own id and token (signed out: 401)
        const res = await fetch("/api/booking/promo", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: v }) });
        if (res.status >= 500) throw new Error(`http ${res.status}`);
        const b = (await res.json().catch(() => null)) as Look | null;
        if (b?.ok === true) { r = b; mine = true; }
        else if (res.status === 429) r = { ok: false, reason: "busy" };
      }
      // A code limited to one rental bike type (applies_to), one session (session_id) or one kind of session (ride_kind,
      // "workshop" included: a workshop session in the booking app) is for those bookings, never a workshop job.
      if (r.ok && r.code && (r.applies_to || r.session_id || r.ride_kind)) { setPromo(null); setCodeErr(t.errors.code); }
      else if (r.ok && r.code) setPromo({ code: r.code, kind: r.kind || "percent", value: Number(r.value) || 0, mine });
      else if (r.reason === "busy") setCodeErr(t.errors.throttled); // a meter is full (promo_lookup's own, or the route's 429): the code was not looked at
      else { setPromo(null); setCodeErr(t.codeBad); }
    } catch (e) { setCodeErr(netSay(t.codeFail, e)); } // the lookup did not get through: not a verdict on the code
    setCodeBusy(false);
  }
  const lanes: { id: Lane; label: string; sub: string }[] = [
    { id: "dropoff", label: t.dropoff, sub: t.dropoffSub },
    ...(p.wait ? [{ id: "wait" as Lane, label: t.wait, sub: t.waitSub }] : []),
    ...(p.pickup ? [{ id: "pickup" as Lane, label: t.pickup, sub: p.pickupFee ? `+${money(p.pickupFee)} · ${t.pickupSub}` : t.pickupSub }] : []),
  ];

  async function send() {
    fail("");
    const nm = cleanName(name), ph = normalizePhone(phone);
    if (!nameOk(nm)) return fail(t.errors.name, "name");
    if (!namePartsOk(nm)) return fail(t.errors.name_short, "name"); // every part two letters or more: "Ali K" is not a name
    if (!/^\+[1-9]\d{7,14}$/.test(ph) || (ph.startsWith("+966") && !/^\+9665\d{8}$/.test(ph))) return fail(t.errors.phone, "phone");
    if (!service) return fail(t.errors.service);
    if (!day) return fail(t.errors.day);
    // The day and time are checked against the clock now, not when the page was made.
    const clock = later(riyadhClock(new Date()), now);
    if (clock !== now) setNow(clock);
    if (!dayOptions(clock, p.days, p.hours, p.times).includes(day)) { setDay(""); setTime(""); return fail(t.errors.date); }
    if (time && !timesFor(day, clock, p.times, p.hours).includes(time)) { setTime(""); return fail(t.errors.time); }
    if (lane === "pickup" && !addr.trim()) return fail(t.errors.pickup_address, "pickup_address");
    setBusy(true);
    try {
      type Sent = { ok: boolean; ref?: string; error?: string; repeat?: boolean };
      const ask = {
        p: {
          name: nm, phone: ph, service: service.id, service_label: service.name, price: total, // the estimate the customer saw
          parts: p.parts.filter((x) => parts[x.id]).map((x) => ({ id: x.id, label: x.label, price: x.price })),
          lane, pickup_address: lane === "pickup" ? addr.trim() : "", preferred_date: day, preferred_time: time,
          bike: bike.trim(), notes: notes.trim(), lang: (p.locale === "ar" ? "ar" : "en"), code: promo ? promo.code : "",
        },
      };
      // Sent through the site's server, which adds a signed-in rider's id and token from the cookie: the request is then on
      // their account (My Bookings, My Account > Workshop), and a code of their own is known as theirs. Nobody signed in
      // (401): the request goes to the database itself, as it always did.
      const res = await fetch("/api/booking/workshop", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(ask) });
      const r: Sent = res.status === 401 && !promo?.mine
        ? await rpc<Sent>("workshop_request", ask)
        : ((await res.json().catch(() => null)) as Sent | null) ?? { ok: false, error: "generic" };
      if (r.ok && r.ref && r.repeat && shown.current.has(r.ref)) fail(t.repeat(r.ref));
      else if (r.ok && r.ref) { shown.current.add(r.ref); setDone(r.ref); }
      else {
        // What the server refused is cleared, to be picked again: a day or time it no longer
        // takes, a code it does not take for the workshop ("code": for rentals or sessions only;
        // "code_bad": no longer valid - expired or used up since it was applied).
        if (r.error === "date") { setDay(""); setTime(""); }
        if (r.error === "time") setTime("");
        if (r.error === "code" || r.error === "code_bad") setPromo(null);
        // ("busy": the site's own server, too many saves in a minute; the database's word for it is "throttled")
        fail(r.error === "code_bad" ? t.codeBad : t.errors[r.error === "busy" ? "throttled" : r.error || ""] || t.errors.generic, r.error === "name_short" ? "name" : r.error || "");
      }
    } catch (e) {
      fail(netSay(t.errors.generic, e));
    }
    setBusy(false);
  }

  if (done) {
    return (
      <div ref={doneBox} tabIndex={-1} className="ws-card ws-done" role="status">
        <span className="ws-eyebrow">{p.doneTitle}</span>
        <p className="ws-ref-label">{t.ref}</p>
        <strong className="ws-ref mm-lat">{done}</strong>
        <p className="ws-done-text">{p.doneText}</p>
        <button type="button" className="ws-btn ws-btn-line" onClick={() => { again.current = true; setDone(""); setSymptom(-1); setParts({}); setNotes(""); }}>{t.another}</button>
      </div>
    );
  }

  return (
    <div ref={fields} className="ws-card">
      <h2 ref={formTitle} tabIndex={-1}>{p.formTitle}</h2>
      <p className="ws-sub">{p.formSub}</p>

      {lanes.length > 1 && (
        <>
          <span className="ws-label">{t.lane}</span>
          <div className="ws-lanes" role="radiogroup" aria-label={t.lane}>
            {lanes.map((l) => (
              <button key={l.id} type="button" role="radio" aria-checked={lane === l.id} className="ws-lane" onClick={() => setLane(l.id)}>
                <strong>{l.label}</strong><span>{l.sub}</span>
              </button>
            ))}
          </div>
          {lane === "pickup" && <input dir="auto" className="ws-input" {...mark("pickup_address")} value={addr} onChange={(e) => setAddr(e.target.value)} placeholder={t.pickupAddr} aria-label={t.pickupAddr} maxLength={200} />}
        </>
      )}

      {p.symptoms.length > 0 && (
        <>
          <span className="ws-label">{t.notSure}</span>
          <p className="ws-hint">{t.notSureHint}</p>
          <div className="ws-chips">
            {p.symptoms.map((s, i) => (
              <button key={i} type="button" aria-pressed={symptom === i} onClick={() => { setSymptom(i); const k = svcAt(s.service); if (k >= 0) setSvc(k); }}>{s.label}</button>
            ))}
          </div>
          {symptom >= 0 && svcAt(p.symptoms[symptom].service) >= 0 && (
            <p className="ws-suggest">{t.suggested}: {p.services[svcAt(p.symptoms[symptom].service)].name}</p>
          )}
        </>
      )}

      <div className="ws-services" role="radiogroup" aria-label={p.formTitle}>
        {p.services.map((s, i) => (
          <div key={s.id} className={`ws-svc${svc === i ? " on" : ""}`}>
            <button type="button" role="radio" aria-checked={svc === i} onClick={() => setSvc(i)}>
              <span><strong>{s.name}</strong><small>{s.sub}{s.mins ? ` · ${t.about(s.mins)}` : ""}</small></span>
              <span className="ws-price">{money(s.price)}</span>
            </button>
            {svc === i && s.includes.length > 0 && (
              <div className="ws-incl">
                <span>{t.included}</span>
                <ul>{s.includes.map((x, j) => <li key={j}>{x}</li>)}</ul>
              </div>
            )}
          </div>
        ))}
      </div>

      {p.parts.length > 0 && (
        <>
          <span className="ws-label">{t.parts}</span>
          <div className="ws-parts">
            {p.parts.map((x) => (
              <label key={x.id} className="ws-part">
                <input type="checkbox" checked={!!parts[x.id]} onChange={(e) => setParts({ ...parts, [x.id]: e.target.checked })} />
                <span>{x.label}</span><span className="ws-price">{money(x.price)}</span>
              </label>
            ))}
          </div>
        </>
      )}

      <span className="ws-label">{t.day}</span>
      <div className="ws-days">
        {dayList.map((d) => <button key={d.iso} type="button" aria-pressed={day === d.iso} onClick={() => pickDay(d.iso)}>{d.label}</button>)}
      </div>
      {timeList.length > 0 && (
        <>
          <span className="ws-label">{t.time}</span>
          <div className="ws-days">
            {timeList.map((x) => <button key={x} type="button" aria-pressed={time === x} onClick={() => setTime(time === x ? "" : x)}>{fmtClock(x, p.locale)}</button>)}
          </div>
        </>
      )}

      <div className="ws-fields">
        <input dir="auto" className="ws-input" {...mark("name")} value={name} onChange={(e) => setName(e.target.value.replace(/[-‐-―]/g, " "))} placeholder={t.name} aria-label={t.name} autoComplete="name" maxLength={120} />
        <input className="ws-input" {...mark("phone")} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t.phone} aria-label={t.phone} inputMode="tel" autoComplete="tel" dir="ltr" maxLength={20} />
        <input dir="auto" className="ws-input" {...mark("bike")} value={bike} onChange={(e) => setBike(e.target.value)} placeholder={t.bike} aria-label={t.bike} maxLength={80} />
        <textarea dir="auto" className="ws-input" {...mark("notes")} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t.notes} aria-label={t.notes} rows={3} maxLength={600} />
      </div>

      {promo ? (
        <p className="ws-code-on"><span>{t.codeOn(promo.code, promo.kind === "flat" ? money(promo.value) : `${promo.value}%`)}</span><button type="button" onClick={() => { setPromo(null); setCodeIn(""); }}>{t.codeRemove}</button></p>
      ) : (
        <div className="ws-code">
          <input className="ws-input" value={codeIn} onChange={(e) => { setCodeIn(e.target.value); setCodeErr(""); }} placeholder={t.code} aria-label={t.code} dir="ltr" maxLength={40} autoCapitalize="characters" />
          <button type="button" className="ws-btn ws-btn-line" onClick={applyCode} disabled={!codeIn.trim() || codeBusy} aria-busy={codeBusy || undefined}>{t.apply}</button>
        </div>
      )}
      {codeErr && <p className="ws-err" role="alert">{codeErr}</p>}
      <div className="ws-total"><span>{t.total}</span><strong>{money(total)}</strong></div>
      {err && <p id={errId} className="ws-err" role="alert">{err}</p>}
      <button type="button" className="ws-btn ws-btn-green" onClick={send} disabled={busy} aria-busy={busy || undefined}>{t.send}</button>
    </div>
  );
}
