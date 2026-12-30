"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cleanName, nameOk, namePartsOk, normalizePhone, rpc } from "@/lib/rpc-client";
import { useLocalize } from "@/i18n/TxProvider";
import { T } from "./AmbassadorApply.text";
import { netSay } from "@/lib/net-words";

// The application (ambassador_apply): it lands in the staff page's Ambassadors section, where
// the team approves it and sends the code on WhatsApp.
type Props = { locale: string; title: string; text: string; button: string; note: string; doneTitle: string; doneText: string };

export default function AmbassadorApply(p: Props) {
  const t = useLocalize(T);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [insta, setInsta] = useState("");
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<"" | "new" | "pending" | "active">("");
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
  // The form gives way to "received": focus follows, so it is not lost with the button pressed.
  const doneBox = useRef<HTMLDivElement>(null);
  useEffect(() => { if (done) doneBox.current?.focus(); }, [done]);

  async function send() {
    if (busy) return;
    fail("");
    const nm = cleanName(name), ph = normalizePhone(phone);
    if (!nameOk(nm)) return fail(t.errors.name, "name");
    if (!namePartsOk(nm)) return fail(t.errors.name_short, "name"); // every part two letters or more: "Ali K" is not a name
    if (!/^\+[1-9]\d{7,14}$/.test(ph) || (ph.startsWith("+966") && !/^\+9665\d{8}$/.test(ph))) return fail(t.errors.phone, "phone");
    setBusy(true);
    try {
      const r = await rpc<{ ok: boolean; status?: string; repeat?: boolean; error?: string }>("ambassador_apply", {
        p: { name: nm, phone: ph, instagram: insta.trim(), why: why.trim(), lang: (p.locale === "ar" ? "ar" : "en") },
      });
      if (r.ok) setDone(r.repeat ? (r.status === "pending" ? "pending" : "active") : "new");
      else fail(t.errors[r.error || ""] || t.errors.generic, r.error === "name_short" ? "name" : r.error || "");
    } catch (e) { fail(netSay(t.errors.generic, e)); }
    setBusy(false);
  }

  return (
    <div className="amb-apply">
      <h2>{p.title}</h2>
      <p className="amb-apply-text">{p.text}</p>
      {done ? (
        <div ref={doneBox} tabIndex={-1} className="amb-done" role="status">
          {done === "new" ? <><strong>{p.doneTitle}</strong><span>{p.doneText}</span></> : <span>{done === "pending" ? t.already : t.active}</span>}
        </div>
      ) : (
        <>
          <div ref={fields} className="amb-fields">
            <input dir="auto" className="amb-input" {...mark("name")} value={name} onChange={(e) => setName(e.target.value.replace(/[-‐-―−]/g, " "))} placeholder={t.name} aria-label={t.name} autoComplete="name" maxLength={120} />
            <input className="amb-input" {...mark("phone")} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t.phone} aria-label={t.phone} inputMode="tel" autoComplete="tel" dir="ltr" maxLength={20} />
            <input className="amb-input amb-wide" {...mark("instagram")} value={insta} onChange={(e) => setInsta(e.target.value)} placeholder={t.insta} aria-label={t.insta} dir="ltr" maxLength={60} />
            <textarea dir="auto" className="amb-input amb-wide" {...mark("why")} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={t.why} aria-label={t.why} rows={3} maxLength={1000} />
          </div>
          {err && <p id={errId} className="amb-err" role="alert">{err}</p>}
          <button type="button" className="amb-btn amb-btn-green amb-full" onClick={send} disabled={busy} aria-busy={busy || undefined}>{p.button}</button>
          <p className="amb-apply-note">{p.note}</p>
        </>
      )}
    </div>
  );
}
