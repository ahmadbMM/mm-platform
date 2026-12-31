"use client";

import "@/components/account/form-styles";
import "@/components/xp/book-styles";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useL, useLocalize } from "@/i18n/TxProvider";
import type Fields from "@/components/account/EmergencyFields";
import type { EmLook, EmProblem } from "@/components/account/EmergencyFields";
import { emMessage } from "@/components/account/emergency-message";
import type { FlowWords } from "@/components/experiences/flow-words";
import { Unfetched, Waiting } from "@/components/experiences/Unfetched";
import { T as TICKET } from "@/components/booking/tickets.text";
import { T as BOOK } from "@/components/experiences/Booking.text";
import { dobError, nameTyped } from "@/lib/account-profile";
import type { BookSession } from "@/lib/booking";
import { RUN_KMS, RUN_MIN_AGE, isDefe, kindStep, runAgeOn, runNameParts, runShows, runnerCheck, type RunKm, type RunnerAccount, type RunnerField, type RunnerForm } from "@/lib/booking-kinds";
import { EM_EMPTY, EM_RELS, emRead, emSplit, type EmError, type EmFields, type EmRel } from "@/lib/emergency";
import { isRtl } from "@/i18n/locales";
import { radioKey } from "@/lib/radio-keys";
import DobBoxes from "@/components/DobBoxes";
import { KindFacts, KindPop, type XpKindApi } from "./XpKindParts";
import { glide } from "@/lib/motion";
import { netSay } from "@/lib/net-words";

// A run's own step of the booking (the owner's pick XB02-A, 2026-12-01), as the booking app asks it (_runPanelHtml,
// _runNext): the DEFE 5KM Run shows the runner's name, email and birth date filled in from the account, to keep or
// change, with 5 km for everyone and when the kits go out; Run for Her asks the distance (3 or 5 km) and only what the
// account lacks, is for runners of 18 and over on the day, and asks the runner to agree that their details go to the
// race's hosts before it moves on. The emergency contact is a fact with Change while the account has one. Continue
// saves only what changed, on the account (customer_update_profile through /api/account/profile, customer_set_emergency
// through /api/account/emergency), then the review. Facts are labelled rows; nothing explains itself in a sentence.
const LOOK: EmLook = { block: "xpb-k-em", head: "su-em-h", field: "su-field", input: "su-input", select: "su-input su-select", ph: "su-ph", err: "su-ferr", add: "su-add", opt: "su-opt", req: "" };
const BLANK: EmFields = { ...EM_EMPTY };
// The contact's boxes, for a runner whose account has none or who changes it: fetched then, with their words
const EmergencyFields = dynamic<Parameters<typeof Fields>[0]>(() => import("@/components/account/EmergencyFields").catch(() => import("@/components/account/EmergencyFields")).catch(() => ({ default: Unfetched })), { ssr: false, loading: Waiting });

/** The account's contact as the boxes take it: its number under its own dial code (as the account's page splits it). */
const emFill = (em: { name: string; phone: string; rel: string }): EmFields => ({ name: em.name, ...emSplit(em.phone), rel: (EM_RELS as readonly string[]).includes(em.rel) ? (em.rel as EmRel) : "" });

/** Another race's athlete step on the same details (Victory Lap, XpVlap.tsx): its own questions before them, which it checks
 *  and words itself, what they save on the account, its age, and what its hosts are given. */
export type RaceLead = {
  minAge: number; cls: string;
  top: (a: RunnerAccount, busy: boolean) => React.ReactNode;
  ready: (a: RunnerAccount) => boolean;
  /** Says the first thing missing; true when there was one. */
  stop: (a: RunnerAccount) => boolean;
  changes: (a: RunnerAccount) => { gender?: string };
  age: { title: string; msg: string }; details: string;
  share: { sub: string; items: string[]; note: string; agree: string };
};

type Load = { state: "loading" } | { state: "error" } | { state: "ready"; acct: RunnerAccount };

export function useRunner({ on, sel, locale, today, sess, onName, race, words: { kinds: w, run } }: {
  /** The steps stand on this date, signed in: the account is read. */
  on: boolean; sel: BookSession | null; locale: string; today: string;
  /** How the page says the date: its name, day, time and place (the agreement's pop-up says which run it is for). */
  sess: { name: string; day: string; time: string; place: string };
  /** The account's name changed here: the review's "Booked by" follows. */
  onName: (name: string) => void;
  /** Another race's step in place of the run's; null: that race's, on a date that is not its own. */
  race?: RaceLead | null;
  /** The step's words, and on a run's date the sign-up's and the emergency contact's (components/experiences/flow-words.ts). */
  words: Pick<FlowWords, "kinds" | "run">;
}): XpKindApi | null {
  const t = useLocalize(BOOK);
  const tk = useLocalize(TICKET);
  const tx = useL();
  const rtl = isRtl(locale);
  const mine = !!sel && (race === undefined ? kindStep(sel) === "runner" : !!race), minAge = race?.minAge ?? RUN_MIN_AGE;
  const defe = !!sel && isDefe(sel);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [tries, setTries] = useState(0);
  const [form, setForm] = useState<RunnerForm>({ km: null, first: "", last: "", email: "", dob: "", em: null });
  const [err, setErr] = useState<{ field: RunnerField | "em" | "all"; msg: string } | null>(null);
  const [emErr, setEmErr] = useState<EmProblem>(null);
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState<string | null>(null); // the run the agreement was given for
  const [pop, setPop] = useState<{ kind: "age" } | { kind: "share"; go: () => void; ok: boolean } | null>(null);
  const want = on && mine;

  useEffect(() => {
    if (!want) return;
    let live = true;
    fetch("/api/booking/kind?for=runner", { cache: "no-store", credentials: "same-origin" })
      .then((r) => r.json())
      .then((b: { ok?: boolean; signedIn?: boolean; runner?: RunnerAccount }) => {
        if (!live) return;
        // the sign-in ended (another device, a new password): the page is read again and asks for it, as the saves below do
        if (b?.ok && b.signedIn === false) { window.location.reload(); return; }
        if (!b?.ok || !b.signedIn || !b.runner) { setLoad({ state: "error" }); return; }
        const a = b.runner, nm = runNameParts(a.name);
        setLoad({ state: "ready", acct: a });
        // Run for Her: an account whose birth date says under 18 on the day is told at once, as the booking app tells it
        // at the date's card (_runUnder18)
        if (sel && !isDefe(sel)) { const age = runAgeOn(a.birth, sel.date); if (age != null && age < minAge) setPop({ kind: "age" }); }
        // the boxes start from the account (the DEFE run shows it all; Run for Her only what is missing, so its email
        // and birth date start empty); what the runner already typed stays
        setForm((f) => ({ ...f, first: f.first || nm.first, last: f.last || nm.last, email: f.email || (sel && isDefe(sel) ? a.email : ""), dob: f.dob || (sel && isDefe(sel) ? a.birth : ""), em: a.em ? f.em : f.em ?? { ...BLANK } }));
      })
      .catch(() => { if (live) setLoad({ state: "error" }); });
    return () => { live = false; };
  }, [want, tries]); // eslint-disable-line react-hooks/exhaustive-deps -- read once as the step opens, and again on Try again

  if (!mine || !sel || !run) return null;
  const { su, em: ew } = run;
  const acct = load.state === "ready" ? load.acct : null;
  const show = acct ? runShows(sel, acct) : null;
  const set = (p: Partial<RunnerForm>) => { setForm((f) => ({ ...f, ...p })); setErr(null); };
  const km: RunKm | null = defe ? 5 : form.km;
  const checked = acct ? runnerCheck(sel, acct, form, today) : null;
  const emOk = !form.em || !("error" in emRead(form.em, acct?.phone ?? "", ""));
  // every answer in: the 18-and-over rule is said by its own pop-up at Continue, so it does not hold the bar back
  const ready = !!checked && (!("problem" in checked) || checked.problem.error === "run_age") && emOk && (!race || !acct || race.ready(acct));

  const say = (field: RunnerField | "em" | "all", msg: string) => {
    setErr({ field, msg });
    requestAnimationFrame(() => {
      const el = document.getElementById(`xpb-run-${field}`);
      el?.scrollIntoView({ behavior: glide(), block: "center" });
      try { el?.querySelector<HTMLElement>("input, select, button")?.focus({ preventScroll: true }); } catch { /* stays */ }
    });
  };
  const nameMsg = (e: string) => (e === "name_chars" ? su.errNameChars : e === "name_short" ? su.errNameShort : su.errEnterName);

  const dobMsg = (e: string) => (e === "birth_missing" ? t.pgErrBirth : e === "birth_young" ? t.pgErrDobYoung : t.pgErrDob);

  const next = (go: () => void) => {
    if (busy || !acct || !checked || race?.stop(acct)) return;
    if ("problem" in checked) {
      const p = checked.problem;
      if (p.error === "run_age") { setPop({ kind: "age" }); return; }
      say(p.field, p.field === "km" ? w.errRunKm : p.field === "email" ? su.errEmail : p.field === "dob" ? dobMsg(p.error) : nameMsg(p.error));
      return;
    }
    let emNew: EmFields | null = null;
    if (form.em) {
      const r = emRead(form.em, acct.phone, "");
      if ("error" in r) { setEmErr({ error: r.error, which: 1 }); say("em", ""); return; }
      // boxes left as Change filled them save nothing (a number stored in another shape is never written back changed)
      const was = acct.em ? emFill(acct.em) : null;
      const same = !!was && form.em.name === was.name && form.em.cc === was.cc && form.em.phone === was.phone && form.em.rel === was.rel;
      if (!same && (!acct.em || r.contact.name !== acct.em.name || r.contact.phone !== acct.em.phone || r.contact.rel !== acct.em.rel)) emNew = form.em;
    }
    const changes = { ...checked.changes, ...race?.changes(acct) };
    const after = () => {
      // Run for Her: the runner agrees that their details go to the race's hosts, once for this run (_shareAsk)
      if (!defe && agreed !== sel.id) { setPop({ kind: "share", go, ok: false }); return; }
      go();
    };
    if (!Object.keys(changes).length && !emNew) { after(); return; }
    setBusy(true); setErr(null); setEmErr(null);
    void (async () => {
      try {
        if (Object.keys(changes).length) {
          const r = await fetch("/api/account/profile", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ changes }) });
          const b = (await r.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
          if (!b?.ok) {
            const e = b?.error ?? "";
            if (e === "signin") { window.location.reload(); return; }
            if (e === "email_taken") say("email", su.errEmailTaken);
            else if (e === "email") say("email", su.errEmail);
            else if (e === "name_chars" || e === "name_short" || e === "name_missing") say("first", nameMsg(e));
            else if (e.startsWith("birth")) say("dob", dobMsg(e));
            else say("all", e === "rate" || e === "busy" ? su.errTooMany : netSay(su.errConnection));
            return;
          }
          if (changes.name) onName(changes.name);
        }
        if (emNew) {
          const r = await fetch("/api/account/emergency", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ one: emNew }) });
          const b = (await r.json().catch(() => null)) as { ok?: boolean; error?: string; problem?: { error: EmError; which: 1 | 2 } } | null;
          if (!b?.ok) {
            if (b?.error === "signin") { window.location.reload(); return; }
            if (b?.error === "refused" && b.problem) { setEmErr({ error: b.problem.error, which: 1 }); say("em", ""); }
            else say("all", b?.error === "busy" ? su.errTooMany : netSay(su.errConnection));
            return;
          }
        }
        // the account as it stands now: the boxes it no longer lacks close, and a second Continue saves nothing twice
        const r2 = emNew ? emRead(emNew, "", "") : null;
        setLoad({ state: "ready", acct: {
          ...acct, ...(changes.name ? { name: changes.name } : {}), ...(changes.email ? { email: changes.email } : {}), ...(changes.birth_date ? { birth: changes.birth_date } : {}),
          ...(changes.gender === "male" || changes.gender === "female" ? { gender: changes.gender } : {}),
          ...(r2 && "contact" in r2 ? { em: r2.contact } : {}),
        } });
        if (r2 && "contact" in r2) setForm((f) => ({ ...f, em: null }));
        after();
      } catch (e) { say("all", netSay(su.errConnection, e)); } finally { setBusy(false); }
    })();
  };

  const fe = (k: RunnerField | "em" | "all") => (err?.field === k && err.msg ? <p className="bk-ferr" role="alert">{err.msg}</p> : null);
  const kmWord = (n: number) => tk.rtKm(String(n));
  const facts = defe
    ? [{ key: "km", label: w.distance, value: <bdi>{kmWord(5)}</bdi> }, { key: "kit", label: tk.defeKitLabel, value: tk.defeKitTxt }, { key: "race", label: tk.defeRaceLabel, value: tk.defeRaceTxt }]
    : race ? [] : [{ key: "age", label: w.ageK, value: w.ageV }];
  let panel: React.ReactNode;
  if (load.state === "loading") panel = <p className="bk-wait" role="status"><span className="mm-ring" aria-hidden="true" /></p>;
  else if (!acct || !show) {
    panel = (
      <div className="bk-wait"><p className="bk-err" role="alert">{netSay(t.err.generic)}</p>
        <button type="button" className="bk-btn" onClick={() => { setLoad({ state: "loading" }); setTries((n) => n + 1); }}>{tx("Try again", "إعادة المحاولة")}</button></div>
    );
  } else {
    panel = (
      <div className="xpb-k" data-kind-step="runner">
        <KindFacts rows={facts} />
        {race?.top(acct, busy)}
        {!defe && !race && (
          <div className="bk-field" id="xpb-run-km">
            <span className="bk-label" id="xpb-run-km-l">{w.distance}</span>
            <div className="bk-types xpb-k-two" role="radiogroup" aria-labelledby="xpb-run-km-l"
              onKeyDown={(e) => { const v = Number(radioKey(e, rtl)?.dataset.km); if (v === 3 || v === 5) set({ km: v }); }}>
              {RUN_KMS.map((k, n) => (
                <span key={k} className={`bk-pick solo${form.km === k ? " on" : ""}`}>
                  <button type="button" className={`bk-pill${form.km === k ? " on" : ""}`} role="radio" aria-checked={form.km === k} tabIndex={(form.km ? form.km === k : n === 0) ? 0 : -1} data-km={k} onClick={() => set({ km: k })}>
                    <span className="bk-pill-n"><bdi>{kmWord(k)}</bdi></span>
                  </button>
                </span>
              ))}
            </div>
            {fe("km")}
          </div>
        )}
        {show.name && (
          <div className="xpb-k-row2">
            <div className="bk-field" id="xpb-run-first">
              <label htmlFor="xpb-run-first-in">{su.first}</label>
              <input id="xpb-run-first-in" type="text" autoComplete="given-name" autoCapitalize="words" dir="auto" placeholder=" " maxLength={60} value={form.first} disabled={busy}
                onChange={(e) => set({ first: nameTyped(e.target.value) })} aria-invalid={err?.field === "first" || undefined} />
              {fe("first")}
            </div>
            <div className="bk-field" id="xpb-run-last">
              <label htmlFor="xpb-run-last-in">{su.last}</label>
              <input id="xpb-run-last-in" type="text" autoComplete="family-name" autoCapitalize="words" dir="auto" placeholder=" " maxLength={60} value={form.last} disabled={busy}
                onChange={(e) => set({ last: nameTyped(e.target.value) })} aria-invalid={err?.field === "last" || undefined} />
              {fe("last")}
            </div>
          </div>
        )}
        {show.email && (
          <div className="bk-field" id="xpb-run-email">
            <label htmlFor="xpb-run-email-in">{su.email}</label>
            <input id="xpb-run-email-in" className="xpb-k-in" type="email" inputMode="email" autoComplete="email" dir="ltr" maxLength={254} value={form.email} disabled={busy}
              onChange={(e) => set({ email: e.target.value })} aria-invalid={err?.field === "email" || undefined} />
            {fe("email")}
          </div>
        )}
        {show.dob && (
          <div className="bk-field" id="xpb-run-dob">
            <span className="bk-label" id="xpb-run-dob-l">{t.birth}</span>
            <DobBoxes className="bk-dob" idBase="xpb-run-dob-in" labelId="xpb-run-dob-l" value={form.dob} words={{ day: t.day, month: t.month, year: t.year }} disabled={busy} invalid={err?.field === "dob"}
              onChange={(v) => set({ dob: v })} onLeave={(v) => { const e = v && dobError(v, today); if (e) setErr({ field: "dob", msg: dobMsg(e) }); }} />
            {fe("dob")}
          </div>
        )}
        <div className="bk-field" id="xpb-run-em">
          {form.em ? (
            <>
              <span className="bk-label">{ew.title}</span>
              <EmergencyFields one={form.em} two={BLANK} onChange={(one) => { set({ em: one }); setEmErr(null); }} offerTwo={false} problem={emErr} look={LOOK} head={false} />
            </>
          ) : acct.em && (
            <p className="sx6-fact xpb-k-emfact"><span className="sx6-fact-k">{ew.title}</span>
              <span className="sx6-fact-v xpb-k-emv"><span>{acct.em.name}</span><span>{(EM_RELS as readonly string[]).includes(acct.em.rel) ? ew.rel[acct.em.rel as EmRel] : acct.em.rel} · <bdi dir="ltr">{acct.em.phone}</bdi></span></span>
              <button type="button" className="bk-change" aria-label={`${t.change} · ${ew.title}`} disabled={busy}
                onClick={() => set({ em: emFill(acct.em!) })}>{t.change}</button></p>
          )}
          {emErr && !form.em && <p className="bk-ferr" role="alert">{emMessage(ew, emErr.error)}</p>}
        </div>
        {fe("all")}
      </div>
    );
  }

  const shareItems = [tx("Full name", "الاسم الكامل"), tx("Email address", "البريد الإلكتروني"), tx("Birth date", "تاريخ الميلاد"), tx("Distance chosen", "المسافة المختارة"), tx("Emergency contact", "جهة اتصال للطوارئ")];
  const popNode = !pop ? null : pop.kind === "age" ? (
    <KindPop title={race?.age.title ?? w.runAgeTitle} close={() => setPop(null)} closeLabel={t.close}>
      <p className={`bk-pop-kind ${race?.cls ?? "ev-runher"}`}>{sess.name}</p>
      <p className="bk-pop-msg">{race?.age.msg ?? w.runAgeMsg}</p>
      <div className="bk-pop-foot"><button type="button" className="bk-btn" onClick={() => setPop(null)}>{t.rejOk}</button></div>
    </KindPop>
  ) : (
    <KindPop title={tx("Sharing your details for the race", "مشاركة بياناتك للسباق")} close={() => setPop(null)} closeLabel={t.close}>
      <p className={`bk-pop-kind ${race?.cls ?? "ev-runher"}`}>{sess.name}</p>
      <p className="bk-pop-msg">{race ? race.share.sub : tx("To take part in the race, we will share these details about you with Sela and Jeddah Yacht Club (JYC):", "للمشاركة في السباق، سنشارك بياناتك التالية مع صلة ونادي جدة لليخوت (JYC):")}</p>
      <ul className="xpb-k-list">{race ? race.share.items.map((x, i) => <li key={i}>{x}</li>) : shareItems.map((x, i) => <li key={i}>{x}{i === 3 && km && <> · <bdi>{kmWord(km)}</bdi></>}</li>)}</ul>
      <p className="bk-pop-msg">{race ? race.share.note : tx("Nothing else about you is shared, and only for this race.", "لا نشارك أي شيء آخر عنك، وللسباق فقط.")}</p>
      <label className={`bk-agree xpb-k-agree${pop.ok ? " on" : ""}`}>
        <input type="checkbox" checked={pop.ok} onChange={(e) => setPop({ ...pop, ok: e.target.checked })} />
        <span>{race ? race.share.agree : tx("I agree to MicroMobility sharing these details with Sela and Jeddah Yacht Club (JYC) so I can take part in the race.", "أوافق على أن تشارك مايكروموبيليتي هذه البيانات مع صلة ونادي جدة لليخوت (JYC) لأتمكن من المشاركة في السباق.")}</span>
      </label>
      <div className="bk-pop-foot">
        <button type="button" className="bk-btn2" onClick={() => setPop(null)}>{t.back}</button>
        <button type="button" className="bk-btn" disabled={!pop.ok} onClick={() => { const go = pop.go; setAgreed(sel.id); setPop(null); go(); }}>{tx("Agree and continue", "أوافق وأتابع")}</button>
      </div>
    </KindPop>
  );

  return {
    name: w.runStep,
    panel,
    ready,
    busy,
    next,
    payload: { runKm: km, share: !defe && agreed === sel.id },
    rows: km ? [{ key: "km", label: w.distance, value: <bdi>{kmWord(km)}</bdi> }] : [],
    pop: popNode,
    shut: () => setPop(null),
    refused: (e, back) => {
      if (e === "run_age" || e === "vl_age") { setPop({ kind: "age" }); return true; }
      if (e === "run_km" || e === "run_details" || e === "vl_details") {
        back(); setLoad({ state: "loading" }); setTries((n) => n + 1);
        setErr({ field: e === "run_km" ? "km" : "all", msg: e === "run_km" ? w.errRunKm : race?.details ?? w.errRunDetails });
        return true;
      }
      // the agreement did not reach the booking: asked again, and the booking is the runner's to send once more
      if (e === "share") { setAgreed(null); setPop({ kind: "share", go: () => {}, ok: false }); return true; }
      return false;
    },
  };
}
