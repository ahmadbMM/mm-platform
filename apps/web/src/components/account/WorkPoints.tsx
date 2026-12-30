"use client";

import { useRef, useState } from "react";
import { intlOf } from "@/i18n/locales";
import { volunteerWords } from "./Volunteer.words";
import { netSay } from "@/lib/net-words";
import { haveText, levelsText, workWords } from "./WorkPoints.words";

type Level = { points: number; pct: number };
type Code = { code: string; pct: number; expires_at: string | null };
type Held = { points: number; levels: Level[]; until: string | null; codes: Code[] };

const round = (n: unknown) => Math.round((Number(n) || 0) * 100) / 100;

// The work points on the Volunteering card, as the volunteer portal's Home says them: what there are, what they are worth,
// the bar to the next level, "Get my code" once a level is reached, and the way to a ride. The points, the levels and the
// codes are the booking app's own (/api/account/work-points). The bar's own words are the booking app's _wpBar's
// ("Points: 7/10 · 100% off a bike"), for a screen reader.
export default function WorkPoints({ p, locale, book }: { p: { points: number; levels: Level[] }; locale: string; book?: string | null }) {
  const t = volunteerWords(locale), w = workWords(locale);
  const [held, setHeld] = useState<Held | null>(null);
  const [pick, setPick] = useState(0);
  const [fresh, setFresh] = useState<Code | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState("");
  const running = useRef(false); // two taps in one frame both see busy as false
  const day = (d: string) => {
    try { return new Intl.DateTimeFormat(intlOf(locale), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d.slice(0, 10)}T12:00:00Z`)); } catch { return d; }
  };

  const n = round(held?.points ?? p.points), levels = [...(held?.levels.length ? held.levels : p.levels)].sort((a, b) => a.points - b.points);
  const next = levels.find((l) => n < l.points) ?? levels[levels.length - 1];
  const said = `${t.pts.replace("{0}", n < next.points ? `${n}/${next.points}` : String(n))} · ${t.off.replace("{0}", String(next.pct))}`;
  const reached = levels.filter((l) => n >= l.points).reverse(), level = reached.find((l) => l.points === pick) ?? reached[0];
  const codes = [...(fresh ? [fresh] : []), ...(held?.codes ?? []).filter((c) => c.code !== fresh?.code)];
  const asking = !!held && !fresh && !!level;

  async function call<T>(init?: RequestInit): Promise<T | null> {
    if (running.current) return null;
    running.current = true; setBusy(true); setErr("");
    try {
      const r = await fetch("/api/account/work-points", { credentials: "same-origin", ...init });
      const b = (await r.json().catch(() => null)) as (T & { error?: string }) | null;
      if (b?.error === "signin") { window.location.reload(); return null; }
      if (r.ok && b) return b;
      setErr(b?.error === "short" ? w.short : w.failed);
    } catch (e) { setErr(netSay(w.failed, e)); } finally { running.current = false; setBusy(false); }
    return null;
  }
  async function open() { const d = await call<Held>(); if (d) { setFresh(null); setHeld(d); } }
  async function redeem() {
    if (!level) return;
    const d = await call<Code>({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ points: level.points }) });
    if (!d || !held) return;
    setFresh({ code: d.code, pct: Number(d.pct) || level.pct, expires_at: d.expires_at });
    setHeld({ ...held, points: round(held.points - level.points) });
  }
  async function copy(code: string) { try { await navigator.clipboard.writeText(code); setCopied(code); } catch { /* the code is on the page */ } }

  return (
    <div className="ac-wp">
      <h3>{t.points}</h3>
      <p className="ac-wp-t"><strong>{haveText(n, locale)}</strong> {levelsText(levels, locale)}</p>
      <progress max={next.points} value={Math.min(n, next.points)} aria-label={said} />
      {codes.length > 0 && (
        <ul className="ac-wp-codes" aria-live="polite">
          {codes.map((c) => (
            <li key={c.code}>
              <span>{t.off.replace("{0}", String(c.pct))}</span>
              <strong dir="ltr">{c.code}</strong>
              {c.expires_at && <span>{w.by.replace("{0}", day(c.expires_at))}</span>}
              <button type="button" className="ac-out" onClick={() => void copy(c.code)}>{copied === c.code ? w.copied : w.copy}</button>
            </li>
          ))}
        </ul>
      )}
      {asking && (
        <div className="ac-wp-ask">
          {reached.length > 1 && (
            <div className="ac-wp-pick" role="group" aria-label={t.points}>
              {reached.map((l) => <button key={l.points} type="button" className="ac-out" aria-pressed={l === level} disabled={busy} onClick={() => setPick(l.points)}>{t.off.replace("{0}", String(l.pct))}</button>)}
            </div>
          )}
          <p className="ac-text">{w.ask.replace("{0}", String(level.points)).replace("{1}", String(level.pct)).replace("{2}", held.until ? day(held.until) : "")}</p>
        </div>
      )}
      {err && <p className="ac-err" role="alert">{err}</p>}
      <div className="ac-wp-acts">
        {!!level && !fresh && <button type="button" className="ac-go" disabled={busy} aria-busy={busy || undefined} onClick={() => void (asking ? redeem() : open())}>{w.get}</button>}
        {book && <a className="ac-out" href={book}>{w.book}</a>}
      </div>
    </div>
  );
}
