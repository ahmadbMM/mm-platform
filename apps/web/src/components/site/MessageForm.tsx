"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { cleanName, nameOk, namePartsOk, normalizePhone, rpc, toAsciiDigits } from "@/lib/rpc-client";
import { useLocalize } from "@/i18n/TxProvider";
import { GROUP_LINES_ROOM, groupEmpty, groupLines, groupOf, type Group, type GroupBikes, type GroupCity } from "@/lib/group-enquiry";
import { intlOf } from "@/i18n/locales";
import { waWith } from "@/lib/wa";
import { riyadhClock } from "@/lib/workshop-days";
import { T } from "./MessageForm.text";
import { netSay } from "@/lib/net-words";

// A message to the team (site_message_send): the business enquiry, the help centre's form and a
// job application (About). All land in the staff page's Messages. A name, the message and one
// way to answer (email or mobile) are required; the database checks everything again. The help centre's asks for the mobile
// first and needs it, the email a second way (2026-12-30): riders and the team talk on WhatsApp.
// `topics` lets the sender pick the topic (a job application's role); the first is preselected.
type Props = {
  locale: string;
  kind: "business" | "help" | "jobs";
  topic: string;
  topics?: { id: string; label: string }[];
  topicLabel?: string;
  placeholder?: string;
  /** What the message is about, already written on its first line; nothing added to it is no message yet. */
  start?: string;
  withCompany?: boolean;
  /** A company's or group's enquiry: the wanted date, how many people, the city and whose bikes, all optional (lib/group-enquiry.ts). */
  withGroup?: boolean;
  /** The site's WhatsApp link: a company's sent request then shows whole, with Share and WhatsApp carrying its reference. */
  whatsapp?: string;
  sendLabel: string;
  doneTitle: string;
  doneText: string;
  className?: string;
};

const never = () => () => {};
const todayHere = () => riyadhClock(new Date()).slice(0, 10);

export default function MessageForm(p: Props) {
  const t = useLocalize(T), byPhone = p.kind === "help";
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState(p.start ? `${p.start}\n` : "");
  const [gDate, setGDate] = useState("");
  const [gPeople, setGPeople] = useState("");
  const [gCity, setGCity] = useState<GroupCity>("");
  const [gBikes, setGBikes] = useState<GroupBikes>("");
  // the first day the picker offers, known in the browser alone: the page itself may be a copy kept since yesterday
  const today = useSyncExternalStore(never, todayHere, () => "");
  const [topic, setTopic] = useState(p.topics?.[0]?.id ?? p.topic);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");
  const [sent, setSent] = useState<[string, string][]>([]);
  const [copied, setCopied] = useState(false);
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
  // "contact" (neither an email nor a mobile) is about both boxes
  const mark = (f: string) => (bad && (bad.f === f || (bad.f === "contact" && (f === "email" || f === "phone"))) ? { "aria-invalid": true as const, "aria-describedby": errId } : {});
  // The form gives way to "sent" (and back again): focus follows, so it is not lost with the
  // button that was pressed.
  const doneBox = useRef<HTMLDivElement>(null);
  const nameBox = useRef<HTMLInputElement>(null);
  const dateBox = useRef<HTMLInputElement>(null);
  const again = useRef(false);
  // the references this form has shown: the server answers a message it already has (same contact, kind and text within
  // 10 minutes) with that one's reference and `repeat`, and after "Send another" that is no new message (WorkshopForm's)
  const shown = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (done) doneBox.current?.focus();
    else if (again.current) { again.current = false; nameBox.current?.focus(); }
  }, [done]);

  // what was asked, as the page's own labels say it, for the sent view and for whoever it is passed on to
  const recap = (nm: string, em: string, ph: string, g: Group | null): [string, string][] => ([
    [t.company, p.withCompany ? company.trim() : ""], [t.name, nm], [t.email, em], [t.phone, ph],
    [t.gdate, g?.date ? new Intl.DateTimeFormat(p.locale === "en" ? "en-GB" : intlOf(p.locale), { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${g.date}T12:00:00Z`)) : ""],
    [t.gpeople, g?.people != null ? String(g.people) : ""], [t.gcity, g?.city ? t[g.city] : ""], [t.gbikes, g?.bikes ? (g.bikes === "own" ? t.bikesOwn : t.bikesOurs) : ""],
    [t.message, message.trim()],
  ] as [string, string][]).filter(([, v]) => v);

  async function share() {
    const text = [`MicroMobility · ${t.ref}: ${done}`, ...sent.map(([k, v]) => `${k}: ${v}`)].join("\n");
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setCopied(true); }
    } catch { /* closed without sharing, or refused: the request stays on the screen */ }
  }

  async function send() {
    fail("");
    const nm = cleanName(name), em = email.trim().toLowerCase(), ph = phone.trim() ? normalizePhone(phone) : "";
    if (!nameOk(nm)) return fail(t.errors.name, "name");
    if (!namePartsOk(nm)) return fail(t.errors.name_short, "name"); // every part two letters or more: "Ali K" is not a name
    const badEmail = !!em && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(em);
    if (byPhone && !ph) return fail(t.errors.need_phone, "phone");
    if (badEmail && !byPhone) return fail(t.errors.email, "email"); // what is wrong is said in the order the boxes stand
    if (ph && (!/^\+[1-9]\d{7,14}$/.test(ph) || (ph.startsWith("+966") && !/^\+9665\d{8}$/.test(ph)))) return fail(t.errors.phone, "phone");
    if (badEmail) return fail(t.errors.email, "email");
    if (!em && !ph) return fail(t.errors.contact, "contact");
    if (!message.trim() || message.trim() === p.start) return fail(t.errors.message, "message");
    // a date typed in part reads as "" here, as no date does: only the box itself tells the two apart
    if (dateBox.current?.validity.badInput) return fail(t.errors.gdate, "gdate");
    const g = p.withGroup ? groupOf({ date: gDate, people: gPeople, city: gCity, bikes: gBikes }, todayHere()) : null;
    if (g && !g.ok) return fail(g.error === "date" ? t.errors.gdate : t.errors.gpeople, g.error === "date" ? "gdate" : "gpeople");
    const group = g && g.ok && !groupEmpty(g.group) ? g.group : null;
    setBusy(true);
    try {
      const r = await rpc<{ ok: boolean; ref?: string; error?: string; repeat?: boolean }>("site_message_send", {
        p: { kind: p.kind, topic: p.topics ? topic : p.topic, name: nm, company: p.withCompany ? company.trim() : "", email: em, phone: ph, message: message.trim() + (group ? groupLines(group) : ""), ...(group ? { group } : {}), lang: (p.locale === "ar" ? "ar" : "en") },
      });
      if (r.ok && r.ref && r.repeat && shown.current.has(r.ref)) fail(t.repeat(r.ref));
      else if (r.ok && r.ref) { shown.current.add(r.ref); setSent(recap(nm, em, ph, group)); setCopied(false); setDone(r.ref); }
      else fail(t.errors[r.error || ""] || t.errors.generic, r.error === "name_short" ? "name" : r.error || "");
    } catch (e) {
      fail(netSay(t.errors.generic, e));
    }
    setBusy(false);
  }

  if (done) {
    return (
      <div ref={doneBox} tabIndex={-1} className={`mf-done ${p.className || ""}`} role="status">
        <strong>{p.doneTitle}</strong>
        {p.doneText && <span>{p.doneText}</span>}
        <small>{t.ref}: <b className="mm-lat">{done}</b></small>
        {p.withGroup && (
          <>
            <dl className="mf-recap">{sent.map(([k, v]) => <div key={k}><dt>{k}</dt><dd dir="auto">{v}</dd></div>)}</dl>
            <div className="mf-pass">
              <button type="button" className="mf-again" onClick={share}>{copied ? t.copied : t.share}</button>
              {p.whatsapp && <a className="mf-again" href={waWith(p.whatsapp, [`MicroMobility · ${t.ref}: ${done}`, ...sent.filter(([k]) => k === t.company || k === t.name).map(([, v]) => v)].join("\n"))} target="_blank" rel="noopener noreferrer">{t.whatsapp}</a>}
            </div>
          </>
        )}
        <button type="button" className="mf-again" onClick={() => { again.current = true; setDone(""); setMessage(""); setGDate(""); setGPeople(""); setGCity(""); setGBikes(""); }}>{t.another}</button>
      </div>
    );
  }

  const phoneBox = (
    <input className="mf-input" {...mark("phone")} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t.phone} aria-label={t.phone} aria-required={byPhone || undefined} inputMode="tel" autoComplete="tel" dir="ltr" maxLength={20} />
  );
  return (
    <div ref={fields} className={`mf-fields ${p.className || ""}`}>
      <input dir="auto" ref={nameBox} className={`mf-input${p.withCompany ? "" : " mf-wide"}`} {...mark("name")} value={name} onChange={(e) => setName(e.target.value.replace(/[-‐-―]/g, " "))} placeholder={t.name} aria-label={t.name} autoComplete="name" maxLength={120} />
      {p.withCompany && <input dir="auto" className="mf-input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder={t.company} aria-label={t.company} autoComplete="organization" maxLength={120} />}
      {byPhone && phoneBox}
      <input className="mf-input" {...mark("email")} value={email} onChange={(e) => setEmail(e.target.value)} placeholder={byPhone ? t.emailOpt : t.email} aria-label={byPhone ? t.emailOpt : t.email} type="email" autoComplete="email" dir="ltr" maxLength={254} />
      {!byPhone && phoneBox}
      {p.withGroup && (
        <>
          <label className="mf-lab">
            <span>{t.gdate}</span>
            <input ref={dateBox} className="mf-input" {...mark("gdate")} type="date" value={gDate} min={today || undefined} onChange={(e) => setGDate(e.target.value)} dir="ltr" />
          </label>
          <label className="mf-lab">
            <span>{t.gpeople}</span>
            {/* kept as typed and read when sent (groupOf): stripped here, "5-10" became 510 */}
            <input className="mf-input" {...mark("gpeople")} value={gPeople} onChange={(e) => setGPeople(toAsciiDigits(e.target.value))} inputMode="numeric" dir="ltr" />
          </label>
          <label className="mf-lab">
            <span>{t.gcity}</span>
            <select className="mf-input" value={gCity} onChange={(e) => setGCity(e.target.value as GroupCity)}>
              <option value="">{t.gnone}</option>
              <option value="jeddah">{t.jeddah}</option>
              <option value="riyadh">{t.riyadh}</option>
            </select>
          </label>
          <label className="mf-lab">
            <span>{t.gbikes}</span>
            <select className="mf-input" value={gBikes} onChange={(e) => setGBikes(e.target.value as GroupBikes)}>
              <option value="">{t.gnone}</option>
              <option value="ours">{t.bikesOurs}</option>
              <option value="own">{t.bikesOwn}</option>
            </select>
          </label>
        </>
      )}
      {p.topics && p.topics.length > 1 && (
        <select className="mf-input mf-wide" value={topic} onChange={(e) => setTopic(e.target.value)} aria-label={p.topicLabel || t.message}>
          {p.topics.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      )}
      <textarea dir="auto" className="mf-input mf-wide" {...mark("message")} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={p.placeholder || (p.kind === "business" ? t.placeholderBiz : t.placeholderHelp)} aria-label={t.message} rows={p.kind === "jobs" ? 5 : 4} maxLength={p.withGroup ? 2000 - GROUP_LINES_ROOM : 2000} />
      {err && <p id={errId} className="mf-err mf-wide" role="alert">{err}</p>}
      <button type="button" className="mf-send mf-wide" onClick={send} disabled={busy} aria-busy={busy || undefined}>{p.sendLabel}</button>
    </div>
  );
}
