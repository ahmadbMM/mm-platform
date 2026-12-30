"use client";

import "@/components/account/pop-styles";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useL, useTxLocale } from "@/i18n/TxProvider";
import { fill } from "@/i18n/tx";
import { NOTE_MAX, REASON_MAX, RG_IF_LOW, RG_LOW, partGroups, questionKeys, questionTree, ratingErrors, rgLowFor, type RatingForm as Form, type RatingPart } from "@/lib/rating";
import { ratingWords, type RatingWords } from "./RatingForm.words";
import { CARE_CAUSES, CARE_LOW, anyLow, isLowRating, type CareCause } from "@/lib/care";
import { careWords } from "@/components/care/Care.words";
import { glide } from "@/lib/motion";
import { netSay } from "@/lib/net-words";

// The post-ride rating's questions, as the booking app asks them (lib/rating.ts): each question a
// 1-10 scale, a sub-question indented under its main one, each main question and its subs in one
// box; a Saturday ride or breakfast scored low opens its parts (RG_IF_LOW, 2026-11-18), and the bike is a
// question of its own; a score of 8 or under opens a box asking why, which is then required (8 is the booking app's default; admins change it there). The breakfast box has
// its own "I did not stay for breakfast". It goes to /api/account/rate with the account cookie.
// RateRide (a card on My Account) and RatingGate (the pop-up a rider cannot skip) both use it.
// Under the breakfast heading, one quiet line says those answers may reach the restaurant without
// the rider's name (staff share them with the vendor, vendor_shared_ratings_mine): a site text, so
// it is translated through src/i18n/tx like any other.
// The breakfast heading names the restaurant once the ride's session has one (the owner, 2026-10-05:
// "add the restaurant's name ... when asking the customers to rate"): "Breakfast at {name}".
// Care (2026-12-03, lib/care.ts; the booking app's A02, A03 and secs, stored under the same keys): once any score is at
// or under care_low, "What went wrong?" offers seven chips under the questions, any or none; a circuit or Petromin night
// on one of our bikes asks "Did you get the bike you booked?" (Yes / No, optional); and the seconds from the form
// opening to send go with it. onRated says whether the rating is low (lib/care.ts isLowRating), for the thank-you.
type Props = {
  entryId: string; form: Form; noBike: boolean;
  /** The Saturday ride alone or its restaurant alone (2026-12-15, lib/rating.ts RatingPart); left out, the whole form. */
  part?: RatingPart | null;
  /** The restaurant the ride's breakfast was at, by name in the page's language (lib/tickets.ts
   *  breakfastFor: the Arabic name on the Arabic page when it has one); null or left out, the
   *  heading stays "Breakfast". */
  restaurant?: string | null;
  /** A score at or under this asks why: the booking app's rg_low (Settings > Business), read by the
   *  server (lib/biz.ts bizOf); left out, its default. */
  rgLow?: number;
  /** Care: a score at or under this is low (biz care_low; lib/care.ts), left out, 6. */
  careLow?: number;
  /** Care: ask "Did you get the bike you booked?" (lib/care.ts asksGotBooked). */
  askBooked?: boolean;
  /** Run for Her (lib/rating.ts isRun): the thank-you says run. */
  run?: boolean;
  /** A session without a bike that is not a run (lib/rating.ts rideWord "session"): the thank-you says session. */
  session?: boolean;
  /** Called once the rating has landed, with the headline score sent (a Saturday's overall, any other ride's service)
   *  and the comment, and `tell`: the scores and the causes ticked, a line each, for the message to the team after a low
   *  one (CareEnd), and `safety`: the safety form's address, after "Bike problem" (api/account/rate); a 9 or 10 may be shared as a testimonial (components/testimonials/RatingTestimonial.tsx). */
  onRated: (t: RatingWords, sent: { score: number; note: string; low: boolean; tell: string[]; safety?: string | null }) => void;
  /** Under the send button: the gate's sign-out. */
  footer?: ReactNode;
  /** The server will never take this rating (refused: rated elsewhere meanwhile, or the booking can no longer be rated).
   *  The pop-up nobody can close leaves through it, as the run agreement and the race question do; without it the
   *  message stays under the form (My Account's card). */
  onStale?: () => void;
};

/** Whole seconds since the form opened (secs); null before it has. */
const secsSince = (from: number): number | null => (from ? Math.round((Date.now() - from) / 1000) : null);

export default function RatingForm({ entryId, form, noBike, part, restaurant, rgLow, careLow = CARE_LOW, askBooked = false, run, session, onRated, footer, onStale }: Props) {
  const low = rgLowFor(form, rgLow ?? RG_LOW);
  const locale = useTxLocale();
  const t = ratingWords(locale), cw = careWords(locale);
  const tx = useL();
  const [s, setS] = useState<Record<string, number>>({});
  const [why, setWhy] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [skipBf, setSkipBf] = useState(false);
  const [causes, setCauses] = useState<CareCause[]>([]);
  const [gotBooked, setGotBooked] = useState<boolean | null>(null);
  const opened = useRef(0); // when the form opened, for secs
  useEffect(() => { opened.current = Date.now(); }, []);
  const [err, setErr] = useState<Record<string, "pick" | "why">>({});
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState("");
  // Each form's own ids: the same ride's form can be on the page twice for a moment (the pop-up and
  // a card), and an id must name one element only.
  const inst = useId();
  const id = (k: string) => `rg${inst}-${entryId}-${k}`;
  const opts = { part, noBike, skipBf, s, low };
  const tree = questionTree(form, opts);
  // "What went wrong?" shows on a low score of a question still asked: the same rule the send uses, so a pick on screen
  // is never dropped (bug hunt 2026-12-09: a low breakfast score kept the chips after "I did not stay for breakfast")
  const askedLow = part !== "bf" && anyLow(Object.fromEntries(questionKeys(form, opts).filter((k) => s[k] !== undefined).map((k) => [k, s[k]])), careLow);
  // A question's heading. The breakfast box's names the restaurant, the name where the language puts
  // it and in its own direction (a <bdi>): a name in English reads right on an Arabic page, and an
  // Arabic one on any other.
  const label = (k: string): ReactNode => {
    if (k !== "breakfast" || !restaurant) return t.q[k] ?? k;
    const [a, b = ""] = t.bfAt.split("{0}");
    return <>{a}<bdi>{restaurant}</bdi>{b}</>;
  };

  const tellOf = (sent: Record<string, number>): string[] => [
    ...Object.keys(sent).map((k) => `${k === "breakfast" && restaurant ? fill(t.bfAt, restaurant) : t.q[k] ?? k} ${sent[k]}/10`),
    ...(anyLow(sent, careLow) ? causes.map((c) => `- ${cw.cause[c]}`) : []),
  ];

  const pick = (k: string, v: number) => {
    setS((cur) => ({ ...cur, [k]: v }));
    setErr((cur) => {
      if (!cur[k] || (cur[k] === "why" && v <= low && !(why[k] ?? "").trim())) return cur;
      const next = { ...cur };
      delete next[k];
      return next;
    });
  };
  const reason = (k: string, v: string) => {
    setWhy((cur) => ({ ...cur, [k]: v }));
    if (v.trim()) setErr((cur) => { if (!cur[k]) return cur; const next = { ...cur }; delete next[k]; return next; });
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setFail("");
    const keys = questionKeys(form, opts);
    const errs = ratingErrors(keys, s, why, low);
    setErr(errs);
    const first = keys.find((k) => errs[k]);
    if (first) {
      // the first question still to answer, in view and focused (its reason box, else its scale)
      requestAnimationFrame(() => {
        const q = document.getElementById(id(first));
        q?.scrollIntoView({ block: "center", behavior: glide() });
        (q?.querySelector<HTMLElement>("textarea") ?? q?.querySelector<HTMLElement>("button"))?.focus({ preventScroll: true });
      });
      return;
    }
    const sent: Record<string, number> = {}, reasons: Record<string, string> = {};
    const secs = secsSince(opened.current);
    for (const k of keys) {
      sent[k] = s[k];
      const w = (why[k] ?? "").trim();
      if (s[k] <= low && w) reasons[k] = w.slice(0, REASON_MAX);
    }
    setBusy(true);
    try {
      const r = await fetch("/api/account/rate", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          entryId, locale, form, ...(part ? { part } : {}), s: sent, why: reasons, skipBf: form === "social" && skipBf, note: note.trim(),
          ...(anyLow(sent, careLow) && causes.length ? { causes } : {}), ...(askBooked && gotBooked !== null ? { gotBooked } : {}), ...(secs !== null ? { secs } : {}),
        }),
      });
      const b = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; safety?: string };
      if (b.ok && part === "bf") { onRated({ ...t, thanks: skipBf ? t.thanks : t.bf.thanks }, { score: 0, note: "", low: false, tell: [] }); return; }
      if (b.ok) { onRated(run ? { ...t, thanks: t.run.thanks } : session ? { ...t, thanks: t.session.thanks } : t, { score: sent.overall ?? sent.service ?? 0, note: note.trim(), low: isLowRating(form, sent, careLow), tell: tellOf(sent), safety: b.safety ?? null }); return; }
      if (b.error === "refused" && onStale) { onStale(); return; }
      setFail(b.error === "busy" ? tx("Too many tries. Please wait a few minutes and try again.", "محاولات كثيرة. يُرجى الانتظار بضع دقائق ثم المحاولة مرة أخرى.") : t.errors[(b.error || "") as keyof RatingWords["errors"]] || t.errors.generic);
    } catch (e) {
      setFail(netSay(t.errors.generic, e));
    }
    setBusy(false);
  }

  const question = (k: string, sub: boolean) => {
    const v = s[k] || 0, e = err[k];
    return (
      <div key={k} id={id(k)} className={`rg-q${sub ? " rg-sub" : ""}${e ? " err" : ""}`}>
        <div className="rg-lbl" id={`${id(k)}-l`}>{label(k)}</div>
        {k === "breakfast" && !sub && (
          <p className="rg-share">{tx("Your breakfast answers may be shared with the restaurant, without your name.", "قد نشارك إجاباتك عن الإفطار مع المطعم، دون ذكر اسمك.")}</p>
        )}
        <div className="rg-scale" role="group" aria-labelledby={`${id(k)}-l`}>
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" className={v === n ? "on" : ""} aria-pressed={v === n} onClick={() => pick(k, n)}>{n}</button>
          ))}
        </div>
        {v > 0 && v <= low && (
          <>
            <label className="rg-why-l" htmlFor={`${id(k)}-w`}>{fill(t.why, v)}</label>
            <textarea dir="auto" placeholder=" " id={`${id(k)}-w`} className="rg-why" rows={2} maxLength={REASON_MAX} value={why[k] ?? ""} onChange={(ev) => reason(k, ev.target.value)} aria-invalid={e === "why" || undefined} />
          </>
        )}
        {e && <p className="ac-err" role="alert">{e === "why" ? t.whyErr : t.pickErr}</p>}
      </div>
    );
  };

  return (
    <form className="rg-form" onSubmit={submit} noValidate>
      <div className="rg-list">
        {partGroups(form, part).flatMap(([k, sub]) => [k, ...sub.filter((x) => !RG_IF_LOW.has(x))]).map((k) => {
          const q = tree.find((x) => x[0] === k);
          const skip = k === "breakfast" ? (
            <button type="button" className={`rg-skip${skipBf ? " on" : ""}`} aria-pressed={skipBf} onClick={() => setSkipBf((x) => !x)}>
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="13" rx="3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />{skipBf && <path d="M4.5 8.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />}</svg>
              {t.skipBf}
            </button>
          ) : null;
          if (!q) return skip ? <div key={k} className="rg-grp"><div className="rg-lbl">{label(k)}</div>{skip}</div> : null;
          return <div key={k} className="rg-grp">{question(k, false)}{q[1].map((x) => question(x, true))}{skip}</div>;
        })}
      </div>
      {askBooked && (
        <div className="rg-grp rg-care">
          <div className="rg-lbl" id={id("gb")}>{cw.gotBooked}</div>
          <div className="rg-yn" role="group" aria-labelledby={id("gb")}>
            {([true, false] as const).map((v) => (
              <button key={String(v)} type="button" className={gotBooked === v ? "on" : ""} aria-pressed={gotBooked === v} onClick={() => setGotBooked((x) => (x === v ? null : v))}>{v ? cw.yes : cw.no}</button>
            ))}
          </div>
        </div>
      )}
      {askedLow && (
        <div className="rg-grp rg-care">
          <div className="rg-lbl" id={id("cz")}>{cw.causesQ}</div>
          <div className="rg-chips" role="group" aria-labelledby={id("cz")}>
            {CARE_CAUSES.map((c) => {
              const on = causes.includes(c);
              return <button key={c} type="button" className={on ? "on" : ""} aria-pressed={on} data-cause={c} onClick={() => setCauses((x) => (on ? x.filter((y) => y !== c) : CARE_CAUSES.filter((y) => y === c || x.includes(y))))}>{cw.cause[c]}</button>;
            })}
          </div>
        </div>
      )}
      {part !== "bf" && <label className="rr-note">{t.note}<textarea dir="auto" placeholder=" " value={note} onChange={(ev) => setNote(ev.target.value)} maxLength={NOTE_MAX} rows={3} /></label>}
      {fail && <p className="ac-err" role="alert">{fail}</p>}
      <button type="submit" className="rr-send" disabled={busy} aria-busy={busy || undefined}>{t.send}</button>
      {footer}
    </form>
  );
}
