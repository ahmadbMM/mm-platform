"use client";

import { useEffect, useRef, useState } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { intlOf } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { circuitReady, learnFixUrl, readLearnTrack, riyadhParts, trackPath, type LearnTrack as Track, type TrackError } from "@/lib/learn-track";
import { fmtClock, fmtDayDate } from "@/lib/tickets";
import type { Bookable } from "@/lib/next-step";
import { T } from "./LearnForm.text";
import { learnPlusWords } from "./LearnPlus.words";
import LessonLinks, { type LessonFacts } from "./LessonLinks";
import TrackKids from "./TrackKids";
import { netSay } from "@/lib/net-words";

// A Learn to ride sign-up's status (/experiences/learn?track=<token>; the user, 2026-12-17, as the community form's
// "track your application"): whose it is, where it is - received, its lesson booked (day, time and place, Riyadh's
// clock), done or cancelled - when it was sent, and the changes staff asked for with their link, which only the
// sign-up's own account sees (api/account/learn-track: the learn form's page session, else the account cookie).
// A link that is not one, or a network asking too often, says so.
// The sign-up's own account also sees each learner, with Change until the lesson is booked (TrackKids.tsx); a booked
// lesson carries directions, its calendar file, what to bring and the number to call on the day (LessonLinks.tsx); and a
// finished one says what comes next: another lesson, and for a learner the owner's two numbers call ready (lib/learn-track.ts
// circuitReady) the next circuit night with its price.
/** What the page knows and the sign-up does not: staff's texts (Website > Experiences > Learn to ride), the next circuit
 *  night, and where to sign up again and to sign in, null while closed. */
export type TrackFacts = LessonFacts & { circuitAge: number; circuitLessons: number; night: Bookable | null; learn: string | null; signIn: boolean };
export type LearnTrackProps = { token: string; locale: string; facts: TrackFacts; session?: { id: string; token: string } | null };

/** The booking app this site's database belongs to (NEXT_PUBLIC_BOOKING_URL on staging), else the live one. */
const BOOKING = process.env.NEXT_PUBLIC_BOOKING_URL || undefined;

export default function LearnTrack({ token, locale, facts, session }: LearnTrackProps) {
  const t = useLocalize(T), w = learnPlusWords(locale);
  const [turn, setTurn] = useState(0); // the sign-up read again after a change
  const [said, setSaid] = useState("");
  const [d, setD] = useState<Track | { error: TrackError } | null>(null);
  const top = useRef<HTMLHeadingElement>(null);
  const sid = session?.id, stok = session?.token;
  useEffect(() => {
    let on = true;
    (async () => {
      let body: unknown = null;
      try {
        const r = await fetch("/api/account/learn-track", { method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ track: token, ...(sid && stok ? { id: sid, token: stok } : {}) }) });
        body = await r.json().catch(() => null);
      } catch { /* offline: could not reach the server */ }
      if (on) setD(readLearnTrack(body));
    })();
    return () => { on = false; };
  }, [token, sid, stok, turn]);
  useEffect(() => { if (d && !turn) top.current?.focus({ preventScroll: true }); }, [d, turn]);

  // A learner changed or a child added: null once it is saved, else why not. A sign-up that is no longer as the page shows
  // it (booked since, changed elsewhere, signed out) is read again, and the page says so.
  async function saveKid(change: Record<string, unknown>): Promise<string | null> {
    setSaid("");
    let b: { ok?: unknown; error?: unknown } = {};
    try {
      const r = await fetch("/api/account/learn-track", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ track: token, ...change, ...(sid && stok ? { id: sid, token: stok } : {}) }) });
      b = ((await r.json().catch(() => ({}))) ?? {}) as typeof b;
    } catch { return "network"; }
    const code = b.ok === true ? null : typeof b.error === "string" ? b.error : "network";
    const stale = code === "booked" ? w.booked : code === "changed" || code === "gone" || code === "signed_out" || code === "closed" ? w.moved : "";
    if (code && !stale) return code;
    setSaid(stale);
    setTurn((n) => n + 1);
    return null;
  }

  const day = (iso: string) => fmtDayDate(riyadhParts(iso).day, locale);
  const title = d && !("error" in d) && d.first ? t.trackTitleName(d.first) : t.trackTitle;
  if (!d) return <div className="ln-card ln-track"><h2>{t.trackTitle}</h2><p className="ln-hint" role="status">{t.loading}</p></div>;
  if ("error" in d) {
    return (
      <div className="ln-card ln-track">
        <h2 ref={top} tabIndex={-1}>{t.trackTitle}</h2>
        <p className="ln-err" role="alert">{d.error === "gone" ? t.trackGone : d.error === "throttled" ? t.trackThrottled : netSay(t.trackNetwork)}</p>
      </div>
    );
  }
  const label: Record<string, string> = { name: t.fieldName, email: t.email, phone: t.phone, birth_date: t.birth, gender: t.gender, nationality: t.nationality,
    height: t.height, profession: t.profession, workplace: t.workplace, instagram: t.instagram, linkedin: t.linkedin };
  let list = "";
  if (d.fix) {
    const names = d.fix.fields.map((k) => label[k] || k);
    try { list = new Intl.ListFormat(intlOf(locale), { type: "conjunction" }).format(names); } catch { list = names.join(", "); }
  }
  const lesson = d.lesson ? [day(d.lesson.at) + " · " + fmtClock(riyadhParts(d.lesson.at).hm, locale), d.lesson.place].filter(Boolean).join(" · ") : "";
  const state = d.status === "scheduled" ? t.stScheduled : d.status === "done" ? t.stDone : d.status === "cancelled" ? t.stCancelled : t.stPending;
  const ready = d.status === "done" ? circuitReady(d.kids, facts.circuitAge, facts.circuitLessons) : [];
  const note = d.status === "pending" ? t.stPendingText : d.status === "cancelled" ? t.stCancelledText : lesson;
  return (
    <div className="ln-card ln-track">
      <h2 ref={top} tabIndex={-1}>{title}</h2>
      <p className="ln-sub">{t.sentOn(day(d.sentAt))}{d.updatedAt ? ` · ${t.updatedOn(day(d.updatedAt))}` : ""}</p>
      <div className={`ln-tk ln-tk-${d.status}`}>
        <b>{state}</b>
        {note && <span>{note}</span>}
        {d.status === "scheduled" && d.lesson && <LessonLinks of={{ track: token }} place={d.lesson.place} facts={facts} locale={locale} btn="ln-btn ln-btn-line" />}
      </div>
      {said && <p className="ln-err" role="alert">{said}</p>}
      {ready.length > 0 && facts.night && (
        <div className="ln-tk">
          <b>{w.ready}</b>
          {ready.some((k) => k.who !== "self") && <span><bdi>{ready.map((k) => (k.who === "self" ? d.first : k.name)).filter(Boolean).join(locale === "ar" || locale === "ur" ? "، " : ", ")}</bdi></span>}
          <span>{[facts.night.name, facts.night.when, facts.night.price].filter(Boolean).join(" · ")}</span>
          <a className="ln-btn ln-btn-green" href={facts.night.href}>{w.book}</a>
        </div>
      )}
      {d.status === "done" && (facts.learn || d.own) && (
        <div className="ln-next">
          {facts.learn && <Link className="ln-btn ln-btn-line" href={facts.learn}>{w.again}</Link>}
          {d.own && facts.signIn && !session && <Link className="ln-btn ln-btn-line" href="/account/learn">{w.levels}</Link>}
        </div>
      )}
      {d.kids && (d.status === "pending" || d.status === "scheduled") && <TrackKids kids={d.kids} open={d.status === "pending"} adding={!!facts.learn} locale={locale} save={saveKid} />}
      {d.own === false && !session && facts.signIn && d.status === "pending" && (
        <p className="ln-hint"><Link className="ln-link" href={`/account?next=${encodeURIComponent(trackPath(token, locale))}`}>{w.see}</Link></p>
      )}
      {d.fix ? (
        <div className="ln-tk ln-tk-fix">
          <b>{t.fixTitle}</b>
          <span>{t.fixText(list)}</span>
          {d.fix.note && <span className="ln-tk-note">{d.fix.note}</span>}
          <a className="ln-btn ln-btn-green" href={learnFixUrl(d.fix.token, locale, BOOKING)}>{t.fixGo}</a>
        </div>
      ) : d.fixDoneAt && <p className="ln-hint">{t.fixSent(day(d.fixDoneAt))}</p>}
    </div>
  );
}

