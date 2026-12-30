"use client";

import "@/components/account/pop-styles";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTxLocale } from "@/i18n/TxProvider";
import { Link } from "@/i18n/navigation";
import Medal from "./Medal";
import RatingForm from "./RatingForm";
import { ratingWords } from "./RatingForm.words";
import { ratingFinWords } from "./RatingFin.words";
import { signOut } from "./quiet";
import RatingTestimonial, { askTestimonial } from "@/components/testimonials/RatingTestimonial";
import "@/components/testimonials/testimonials.css";
import { challengeName, hubMarks, type Fin } from "@/lib/hub";
import type { RatingForm as Form, RatingPart } from "@/lib/rating";
import { isAbout, type TmAbout, type TmMine } from "@/lib/testimonials";
import CareEnd from "@/components/care/CareEnd";

// The post-ride rating as a page the rider cannot skip, as the booking app shows it (2026-10-03):
// once a ride is checked out or its bike returned, the next time the rider opens My Account this
// asks them to rate it and stays up until they do - no close, no backdrop, no Escape; signing out
// is the only other way off. The rest of the page is made inert while it is up. Once the rating
// lands it thanks the rider and the page is drawn again, which brings the next unrated ride (the
// page keys this by its entry, so the next one starts empty), or nothing. `restaurant`: where the
// ride's breakfast was, which the form's breakfast box names (RatingForm).
// The last screen (2026-11-13, the booking app's _rgFinHtml, the Community tab reach build's R5): once the last ride
// waiting is rated, a Community member with something to show gets one more screen in the same pop-up instead of the
// next page: a badge just earned, else the month's challenge this ride moved, else the season challenge, with Community
// (the members' area, /club) and Done, and no sentence. /api/account/rating-fin decides; the thank-you shows while it
// answers, and with nothing to show the pop-up closes as before.
// The first five rides (the booking app's new features build F1, 2026-11-13): a rider with 1 to 4 bike rides, member
// or not, sees that path in place of the month's challenge (five marks, "2 of 5" in the page's own words), with Book
// your next ride (Experiences, nothing chosen) when nothing is booked ahead, before a filled Community, which is then
// outlined; a non-member's screen has no Community button.
// Testimonials (2026-11-18, the booking app's ask after a high rating): a rating whose headline score is 9 or 10, while
// the launch switch is on, first offers to share it as a testimonial (components/testimonials/RatingTestimonial.tsx) in
// the same pop-up - skippable with "Not now" - and then the last screen, if any, as before. `about`: what the booking
// was (pending-rating, lib/testimonials.ts tmAboutOfKind).
// Care (2026-12-03, lib/care.ts): a low rating (its lowest score at or under care_low) ends on its own screen in the same
// pop-up, "Thank you." with Message us on WhatsApp (card 32, 2026-12-25; `bookingNo` goes in it) and Done, never the testimonial ask nor the
// last screen (the booking app's A04). And while staff have set the Google review link (google_review_url), the last
// screen of every rating carries one line with it (A06): the low screen, the last screen above Done, or - where the
// pop-up would simply close after the thank-you - the thank-you staying up with the line and Done.
// `part` (2026-12-15): the Saturday ride alone, or its restaurant alone once its time has come; the restaurant's ends on the
// thank-you, as the ride's own rating already had the testimonial ask and the last screen.
// `later` (2026-12-30): opened by the return desk's code on a ride still going on (lib/desk-rating.ts), it is not forced:
// this word, Cancel, stands in place of Sign out and closes it, as in the booking app.
export type RatingGateProps = {
  part?: RatingPart | null;
  entryId: string; name: string; when: string; form: Form; noBike: boolean; restaurant?: string | null; rgLow?: number; run?: boolean; session?: boolean; about?: string;
  careLow?: number; askBooked?: boolean; googleReviewUrl?: string | null; bookingNo?: string; onDone?: () => void;
  later?: string | null; onLater?: () => void;
  /** The server refused this rating (RatingForm's onStale), so nothing was saved; left out, as onDone. */
  onStale?: () => void;
};
type TmStep = { mine: TmMine; score: number; note: string; fin: Fin | null };

const FIN_KINDS = new Set(["badge", "me", "goal", "p5"]);
/** The last screen for this rating, or null: nothing to show, or no answer within eight seconds. */
async function askFin(entryId: string, locale: string): Promise<Fin | null> {
  const stop = new AbortController(), timer = window.setTimeout(() => stop.abort(), 8000);
  try {
    const r = await fetch("/api/account/rating-fin", { method: "POST", cache: "no-store", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ entryId, locale }), signal: stop.signal });
    if (!r.ok) return null;
    const f = ((await r.json()) as { fin?: Fin | null }).fin;
    return f && FIN_KINDS.has(f.k) && (f.k === "badge" || (f.tg > 0 && f.n >= 0)) ? f : null;
  } catch { return null; } finally { window.clearTimeout(timer); }
}

/** The challenge's progress, as the Community tab draws it: dots up to five, a bar above that, and "3 / 4"; `of`, the
 *  first five rides' "{0} of {1}", is written in the page's own words and direction. */
function FinProgress({ n, tg, labelledBy, of }: { n: number; tg: number; labelledBy: string; of?: string }) {
  const v = Math.min(Math.max(0, n), tg), m = hubMarks(v, tg), txt = of ? of.replace("{0}", String(v)).replace("{1}", String(tg)) : `${v} / ${tg}`;
  return (
    <div className="rg-fin-p" role="progressbar" aria-valuemin={0} aria-valuemax={tg} aria-valuenow={v} aria-valuetext={txt} aria-labelledby={labelledBy}>
      {"dots" in m
        ? <span className="hp-dots" aria-hidden="true">{m.dots.map((c, i) => <i key={i} className={c || undefined} />)}</span>
        : <span className="hp-bar" aria-hidden="true"><i className="on" style={{ width: `${m.bar.on.toFixed(1)}%` }} /></span>}
      <bdi className="rg-fin-n" dir={of ? undefined : "ltr"}>{txt}</bdi>
    </div>
  );
}

export default function RatingGate({ part, entryId, name, when, form, noBike, restaurant, rgLow, run, session, about, careLow, askBooked, googleReviewUrl, bookingNo, later: cancel, onLater, onDone, onStale }: RatingGateProps) {
  const locale = useTxLocale();
  const t = ratingWords(locale), fw = ratingFinWords(locale);
  // a run says run, a session without a bike says session, a ride says ride (lib/rating.ts rideWord)
  const head = part === "bf" ? t.bf : run ? t.run : session ? t.session : t;
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [thanks, setThanks] = useState("");
  const [out, setOut] = useState(false);
  const [fin, setFin] = useState<Fin | null>(null);
  const [tm, setTm] = useState<TmStep | null>(null);
  // the thank-you as the last screen: after a low rating, or with the Google line where the pop-up would have closed
  const [end, setEnd] = useState<"low" | "thanks" | null>(null);
  const [tell, setTell] = useState<string[]>([]);
  const [safety, setSafety] = useState<string | null>(null); // after "Bike problem": the safety form's address
  const later = useRef(0); // the thank-you's timer, cleared if the pop-up goes first
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; window.clearTimeout(later.current); }; }, []);
  const finish = () => (onDone ? onDone() : router.refresh());
  const google = googleReviewUrl || null;
  // nothing more to show: the Google line and Done when staff set the link, else the pop-up goes
  const last = () => (google ? setEnd("thanks") : finish());
  // the thank-you for 1.2 seconds at least, while the last screen is asked for (and, after a 9 or 10, whether to ask for a
  // testimonial); then the testimonial step, else that screen, else the pop-up goes
  const rated = (thx: string, sent: { score: number; note: string; low: boolean; tell: string[]; safety?: string | null }) => {
    setThanks(thx);
    if (part === "bf") { later.current = window.setTimeout(finish, 1200); return; }
    if (sent.low) { setTell(sent.tell); setSafety(sent.safety ?? null); setEnd("low"); return; }
    const from = Date.now();
    void Promise.all([askFin(entryId, locale), askTestimonial(sent.score)]).then(([f, mine]) => {
      if (!live.current) return;
      later.current = window.setTimeout(() => (mine ? setTm({ mine, score: sent.score, note: sent.note, fin: f }) : f ? setFin(f) : last()), Math.max(0, 1200 - (Date.now() - from)));
    });
  };
  useEffect(() => { if (fin || tm || end) box.current?.focus({ preventScroll: true }); }, [fin, tm, end]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // Everything but this pop-up, at every level up to <body>, is made inert: no focus, no clicks.
    const made: Element[] = [];
    for (let n: Element | null = el.closest(".rg-gate"); n && n !== document.body; n = n.parentElement) {
      for (const sib of Array.from(n.parentElement?.children ?? [])) {
        if (sib !== n && !sib.hasAttribute("inert") && sib.tagName !== "SCRIPT") { sib.setAttribute("inert", ""); made.push(sib); }
      }
    }
    document.documentElement.classList.add("rg-lock");
    el.focus({ preventScroll: true });
    return () => {
      for (const sib of made) sib.removeAttribute("inert");
      document.documentElement.classList.remove("rg-lock");
    };
  }, []);

  const leave = () => {
    setOut(true);
    signOut();
  };

  if (tm) {
    const next = () => { const f = tm.fin; setTm(null); if (f) setFin(f); else last(); };
    return (
      <div className="rg-gate">
        <div ref={box} className="rg-box tm-ask-box" role="dialog" aria-modal="true" aria-labelledby={`rg-title-${entryId}`} tabIndex={-1}>
          <RatingTestimonial entryId={entryId} about={(isAbout(about) ? about : "other") as TmAbout} score={tm.score} note={tm.note} mine={tm.mine} headId={`rg-title-${entryId}`} onDone={next} />
        </div>
      </div>
    );
  }

  if (fin) {
    const title = fin.k === "me" ? challengeName(fin.kind, fin.tg, fw) : fin.k === "p5" ? fw.p5 : fin.name;
    return (
      <div className="rg-gate">
        <div ref={box} className="rg-box rg-fin" role="dialog" aria-modal="true" aria-labelledby={`rg-title-${entryId}`} tabIndex={-1}>
          {fin.k === "badge" && <><p className="rg-fin-k">{fw.badge}</p><Medal icon={fin.icon} color={fin.color} className="rg-fin-medal" /></>}
          <h2 id={`rg-title-${entryId}`} className="rg-title rg-fin-t"><bdi>{title}</bdi></h2>
          {fin.k !== "badge" && <FinProgress n={fin.n} tg={fin.tg} labelledBy={`rg-title-${entryId}`} of={fin.k === "p5" ? fw.p5Of : undefined} />}
          {fin.book && <Link href="/experiences" className="rr-send rg-fin-go" onClick={finish}>{fw.book}</Link>}
          {fin.mem !== false && <Link href="/club#challenges" className={`rr-send rg-fin-go${fin.book ? " rg-fin-2" : ""}`} onClick={finish}>{fw.community}</Link>}
          {google && <CareEnd google={google} />}
          <button type="button" className="rg-fin-done" onClick={finish}>{fw.done}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="rg-gate">
      <div ref={box} className="rg-box" role="dialog" aria-modal="true" aria-labelledby={`rg-title-${entryId}`} tabIndex={-1}>
        <p className="rg-kicker">
          <span className="rg-flag" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="12" height="12"><path d="M12 2.8l2.75 5.6 6.15.9-4.45 4.33 1.05 6.12L12 16.86l-5.5 2.9 1.05-6.13L3.1 9.3l6.15-.9z" fill="currentColor" /></svg>
          </span>
          {head.kicker}
        </p>
        <h2 id={`rg-title-${entryId}`} className="rg-title">{head.title}</h2>
        <p className="rg-meta"><bdi>{name}</bdi> · <bdi>{when}</bdi></p>
        {end ? (
          <CareEnd low={end === "low"} tell={[`${name} · ${when}`, bookingNo ?? "", ...tell]} safety={safety} text={thanks} google={google} onDone={finish} />
        ) : thanks ? (
          <p className="rr-thanks" role="status">{thanks}</p>
        ) : (
          <RatingForm entryId={entryId} part={part} form={form} noBike={noBike} restaurant={restaurant} rgLow={rgLow} careLow={careLow} askBooked={askBooked} run={run} session={session}
            onRated={(w, sent) => rated(w.thanks, sent)} onStale={onStale ?? finish}
            footer={cancel && onLater ? <button type="button" className="rg-out" onClick={onLater}>{cancel}</button> : <button type="button" className="rg-out" onClick={leave} disabled={out}>{t.signOut}</button>} />
        )}
      </div>
    </div>
  );
}
