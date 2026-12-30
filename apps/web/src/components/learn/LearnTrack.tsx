"use client";

import { useEffect, useRef, useState } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { intlOf } from "@/i18n/locales";
import { learnFixUrl, readLearnTrack, riyadhParts, type LearnTrack as Track, type TrackError } from "@/lib/learn-track";
import { fmtClock, fmtDayDate } from "@/lib/tickets";
import { T } from "./LearnForm.text";
import { netSay } from "@/lib/net-words";

// A Learn to ride sign-up's status (/experiences/learn?track=<token>; the user, 2026-12-17, as the community form's
// "track your application"): whose it is, where it is - received, its lesson booked (day, time and place, Riyadh's
// clock), done or cancelled - when it was sent, and the changes staff asked for with their link, which only the
// sign-up's own account sees (api/account/learn-track: the learn form's page session, else the account cookie).
// A link that is not one, or a network asking too often, says so.
export type LearnTrackProps = { token: string; locale: string; session?: { id: string; token: string } | null };

/** The booking app this site's database belongs to (NEXT_PUBLIC_BOOKING_URL on staging), else the live one. */
const BOOKING = process.env.NEXT_PUBLIC_BOOKING_URL || undefined;

export default function LearnTrack({ token, locale, session }: LearnTrackProps) {
  const t = useLocalize(T);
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
  }, [token, sid, stok]);
  useEffect(() => { if (d) top.current?.focus({ preventScroll: true }); }, [d]);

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
  const note = d.status === "pending" ? t.stPendingText : d.status === "cancelled" ? t.stCancelledText : lesson;
  return (
    <div className="ln-card ln-track">
      <h2 ref={top} tabIndex={-1}>{title}</h2>
      <p className="ln-sub">{t.sentOn(day(d.sentAt))}{d.updatedAt ? ` · ${t.updatedOn(day(d.updatedAt))}` : ""}</p>
      <div className={`ln-tk ln-tk-${d.status}`}>
        <b>{state}</b>
        {note && <span>{note}</span>}
      </div>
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

