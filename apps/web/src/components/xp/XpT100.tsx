"use client";

import "@/components/xp/book-styles";
import { useRef, useState } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { isRtl } from "@/i18n/locales";
import { T as TICKET } from "@/components/booking/tickets.text";
import type { BookSession } from "@/lib/booking";
import { kindStep } from "@/lib/booking-kinds";
import { T100_CODE, T100_EMPTY, T100_RACES, isT100Relay, t100DistKey, t100Missing, t100Needs, t100Pick, t100TypeOf, type T100Form, type T100Need } from "@/lib/t100";
import { radioKey } from "@/lib/radio-keys";
import type { FlowWords } from "@/components/experiences/flow-words";
import { glide } from "@/lib/motion";
import type { XpKindApi } from "./XpKindParts";

// The Saudi Arabia T100's own step of the booking (the owner's pick 36, 2026-12-30), as the booking app asks it
// (_ktPanelHtml's short step, _ktStepErr, _ktBikeOf): what registering gives first - the race weekend, where, and the
// community's code on T100's own registration - then which race, whether a bike of ours is needed for one with a bike leg
// (on a relay it may be a teammate's), and the tick that the race itself is entered and paid on T100's website. The bike's
// type and height wait for the prices, on the ticket, and so does a relay's team: no price is said here.
type At = NonNullable<ReturnType<typeof t100Missing>>;

export function useT100({ on, sel, locale, words: { kinds: w, t100 } }: { on: boolean; sel: BookSession | null; locale: string; words: Pick<FlowWords, "kinds" | "t100"> }): XpKindApi | null {
  const tk = useLocalize(TICKET);
  const rtl = isRtl(locale);
  const [f, setF] = useState<T100Form>(T100_EMPTY);
  const [err, setErr] = useState<At | null>(null);
  const [copied, setCopied] = useState(false);
  const code = useRef<HTMLElement>(null);
  if (!on || !sel || kindStep(sel) !== "t100" || !t100?.ticket.bike) return null;

  const s = t100.step, r = t100.ticket, bike = t100.ticket.bike;
  const missing = t100Missing(f), needs = t100Needs(f.race);
  const set = (v: T100Form) => { setF(v); setErr(null); };
  const says: Record<At, string> = { race: w.triErrRace, bike: w.triErrBike, must: s.errMust };
  const needName: Record<T100Need, string> = { rent: s.needYes, own: w.triOwn, mate: s.needMate };
  const next = (go: () => void) => {
    if (!missing) { go(); return; }
    setErr(missing);
    requestAnimationFrame(() => document.getElementById(`xpb-t1-${missing}`)?.scrollIntoView({ behavior: glide(), block: "center" }));
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(T100_CODE); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { if (code.current) window.getSelection()?.selectAllChildren(code.current); /* refused: the code is selected, to copy by hand */ }
  };
  const fe = (at: At) => (err === at ? <p className="bk-ferr" role="alert">{says[at]}</p> : null);
  const keys = (e: React.KeyboardEvent<HTMLElement>) => { radioKey(e, rtl)?.click(); };
  const opt = (key: string, on2: boolean, stop: boolean, pick: () => void, name: string, lines?: React.ReactNode) => (
    <button key={key} type="button" role="radio" aria-checked={on2} tabIndex={stop ? 0 : -1} data-opt={key} className={`xpb-k-opt${on2 ? " on" : ""}`} onClick={pick}>
      <span className="xpb-k-dot" aria-hidden="true" />
      <span className="xpb-k-copy"><span className="xpb-k-name">{name}</span>{lines}</span>
    </button>
  );
  const type = t100TypeOf(f);
  return {
    name: w.triStep,
    panel: (
      <div className="xpb-k" data-kind-step="t100">
        <div className="xpb-t1">
          <img className="xpb-t1-logo" src="/site/t100-logo.svg" alt="" aria-hidden="true" width={200} height={61} decoding="async" />
          <p className="xpb-t1-when"><bdi>{r.dates}</bdi><bdi>{r.where}</bdi></p>
          <p className="xpb-t1-k">{r.codeK}</p>
          <div className="xpb-t1-row">
            <strong ref={code} className="xpb-t1-code" dir="ltr">{T100_CODE}</strong>
            <button type="button" className="xpb-t1-copy" onClick={() => void copy()}><span aria-live="polite">{copied ? s.copied : s.copy}</span></button>
          </div>
          <p className="xpb-t1-n">{r.codeNote}</p>
        </div>
        <div className="bk-field" id="xpb-t1-race">
          <span className="bk-label" id="xpb-t1-race-l">{r.racesK}</span>
          <div className="xpb-k-opts" role="radiogroup" aria-labelledby="xpb-t1-race-l" onKeyDown={keys}>
            {T100_RACES.map((k, n) => opt(k, f.race === k, f.race ? f.race === k : n === 0, () => set(t100Pick(f, k)), r.races[k],
              <><span className="xpb-k-d">{r.dist[t100DistKey(k)]}</span>{isT100Relay(k) && <span className="xpb-t1-tag">{s.relay}</span>}</>))}
          </div>
          {fe("race")}
        </div>
        {needs.length > 0 && (
          <div className="bk-field" id="xpb-t1-bike">
            <span className="bk-label" id="xpb-t1-bike-l">{s.needQ}</span>
            <div className="xpb-k-opts" role="radiogroup" aria-labelledby="xpb-t1-bike-l" onKeyDown={keys}>
              {needs.map((b, n) => opt(b, f.bike === b, f.bike ? f.bike === b : n === 0, () => set({ ...f, bike: b }), needName[b],
                b === "rent" && !bike.out ? <span className="xpb-k-d">{bike.w.later}</span> : undefined))}
            </div>
            {fe("bike")}
          </div>
        )}
        <div className="bk-field" id="xpb-t1-must">
          <label className={`bk-agree xpb-k-agree${f.must ? " on" : ""}`}>
            <input type="checkbox" checked={f.must} onChange={(e) => set({ ...f, must: e.target.checked })} />
            <span>{s.must}</span>
          </label>
          {fe("must")}
        </div>
      </div>
    ),
    ready: !missing,
    busy: false,
    next,
    payload: { t100: f },
    rows: f.race ? [
      { key: "race", label: tk.ktRaceK, value: <>{r.races[f.race]} · <bdi>{r.dist[t100DistKey(f.race)]}</bdi></> },
      ...(type === "None" ? [] : [{ key: "bike", label: bike.w.yourK, value: type === "Any" ? bike.w.ours : bike.w.ownRow }]),
    ] : [],
    pop: null,
    refused: () => false,
  };
}
