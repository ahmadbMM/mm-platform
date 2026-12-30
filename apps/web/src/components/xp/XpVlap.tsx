"use client";

import "@/components/xp/book-styles";
import { useState } from "react";
import { useL, useLocalize } from "@/i18n/TxProvider";
import { fill } from "@/i18n/tx";
import { isRtl } from "@/i18n/locales";
import { T as TICKET } from "@/components/booking/tickets.text";
import { T as BOOK } from "@/components/experiences/Booking.text";
import type { FlowWords } from "@/components/experiences/flow-words";
import type { BookSession } from "@/lib/booking";
import { kindStep, type RunnerAccount } from "@/lib/booking-kinds";
import { radioKey } from "@/lib/radio-keys";
import { glide } from "@/lib/motion";
import { VL_EMPTY, VL_MIN_AGE, VL_RACE_G, vlCodeNorm, vlCodeOk, vlJoining, vlMissing, vlRacesFor, vlSend, vlWorkText, type VlForm, type VlGender, type VlMissing, type VlPeek } from "@/lib/vl-step";
import { VL_SHIRTS, VL_T5K, vlConfig, vlDivKm, vlDivName, vlIsDbl, vlShareItems, type VlDiv } from "@/lib/vlap";
import type { XpKindApi } from "./XpKindParts";
import { useRunner, type RaceLead } from "./XpRunner";

// Victory Lap's own step of the booking (the owner's pick 36, 2026-12-30), as the booking app asks it (_vlPanelHtml,
// _vlStepNext): the race of the athlete's gender (asked once where the account has none, and saved on it), on a Doubles race
// the team - a new one, a partner's code read before it is joined, or our team to find a partner - the division with what it
// asks at each station, the T-shirt and the 5 km time, then what the account lacks for race day, the emergency contact and
// the agreement that the details go to Kamin Sports, who run the race: the run's own step (XpRunner.tsx) with this race's
// questions before it. No price is said: the race is registered and paid on Kamin Sports' website, the ticket's last step.
type Err = { at: VlMissing | "code"; msg: string };

export function useVlap(o: {
  on: boolean; sel: BookSession | null; locale: string; today: string; sess: { name: string; day: string; time: string; place: string };
  onName: (name: string) => void; words: Pick<FlowWords, "kinds" | "run" | "vlap">;
}): XpKindApi | null {
  const { sel, locale, words } = o;
  const t = useLocalize(BOOK);
  const tk = useLocalize(TICKET);
  const tx = useL();
  const rtl = isRtl(locale);
  const [f, setF] = useState<VlForm>(VL_EMPTY);
  const [err, setErr] = useState<Err | null>(null);
  const [req, setReq] = useState<AbortController | null>(null), asking = !!req; // a code being read
  const w = words.vlap, mine = !!sel && kindStep(sel) === "vlap";
  const cfg = vlConfig(sel?.vl, sel?.id), ed = cfg.ed ?? 1;
  const set = (p: Partial<VlForm>) => { setF((v) => ({ ...v, ...p })); setErr(null); };
  const genderOf = (a: RunnerAccount): VlGender | null => a.gender ?? f.gender;
  const needs = (g: VlGender | null) => (g === "female" ? w!.needWoman : w!.needMan);
  const say = (at: Err["at"], msg: string) => {
    setErr({ at, msg });
    const id = at === "code" || at === "need" ? "join" : at === "other" ? "race" : at;
    requestAnimationFrame(() => document.getElementById(`xpb-vl-${id}`)?.scrollIntoView({ behavior: glide(), block: "center" }));
  };

  // the gender, the race or the team changed while a code was being read: that answer is no longer asked for
  const drop = () => { req?.abort(); setReq(null); };

  // a partner's code, read before it is joined (vl_team_peek): the race and the division follow the team's
  const check = async (a: RunnerAccount) => {
    if (asking || !sel || !w) return;
    const code = vlCodeNorm(f.code);
    if (!vlCodeOk(code)) { say("code", w.codeBad); return; }
    const c = new AbortController();
    setReq(c); setErr(null);
    try {
      const r = await fetch("/api/booking/kind", { method: "POST", signal: c.signal, credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ vlPeek: { sessionId: sel.id, code } }) });
      const b = (await r.json().catch(() => null)) as ({ ok?: boolean; error?: string; full?: boolean } & Partial<VlPeek>) | null;
      if (c.signal.aborted) return;
      if (b?.error === "signin") { window.location.reload(); return; }
      if (!b?.ok || !b.race || !b.div) { say("code", b?.error === "busy" ? tk.ktErrBusy : b?.error === "noTeam" ? w.errNoTeam : t.err.generic); return; }
      if (b.full) { say("code", w.errFull); return; }
      const g = genderOf(a);
      if (b.need && g && b.need !== g) { say("code", needs(b.need)); return; }
      set({ code, race: b.race, div: b.div, peek: { code, race: b.race, div: b.div, partner: b.partner ?? "", need: b.need ?? null } });
    } catch { if (!c.signal.aborted) say("code", t.err.offline); } finally { if (!c.signal.aborted) setReq(null); }
  };

  const fe = (...at: Err["at"][]) => (err && at.includes(err.at) ? <p className="bk-ferr" role="alert">{err.msg}</p> : null);
  const keys = (e: React.KeyboardEvent<HTMLElement>) => { radioKey(e, rtl)?.click(); };
  const pills = (label: string, list: readonly { k: string; name: React.ReactNode }[], on: string | null, pick: (k: string) => void, busy: boolean, cls = "") => (
    <div className={`xpb-vl-pills${cls}`} role="radiogroup" aria-labelledby={label} onKeyDown={keys}>
      {list.map((x, n) => <button key={x.k} type="button" role="radio" aria-checked={on === x.k} tabIndex={(on ? on === x.k : n === 0) ? 0 : -1} data-opt={x.k} disabled={busy} className={`bk-pill${on === x.k ? " on" : ""}`} onClick={() => pick(x.k)}><span className="bk-pill-n">{x.name}</span></button>)}
    </div>
  );
  const opts = (label: string, list: readonly { k: string; name: string; line: React.ReactNode; more?: React.ReactNode }[], on: string | null, pick: (k: string) => void, busy: boolean) => (
    <div className="xpb-k-opts" role="radiogroup" aria-labelledby={label} onKeyDown={keys}>
      {list.map((x, n) => (
        <button key={x.k} type="button" role="radio" aria-checked={on === x.k} tabIndex={(on ? on === x.k : n === 0) ? 0 : -1} data-opt={x.k} disabled={busy} className={`xpb-k-opt${on === x.k ? " on" : ""}`} onClick={() => pick(x.k)}>
          <span className="xpb-k-dot" aria-hidden="true" />
          <span className="xpb-k-copy"><span className="xpb-k-name">{x.name}</span><span className="xpb-k-d">{x.line}</span>{x.more}</span>
        </button>
      ))}
    </div>
  );
  const km = (d: VlDiv) => tk.rtKm(String(vlDivKm(d, ed)));

  const top = (a: RunnerAccount, busy: boolean) => {
    if (!w) return null;
    const g = genderOf(a), dbl = vlIsDbl(f.race), join = vlJoining(f), races = vlRacesFor(cfg, g), p = f.peek;
    const work = (d: VlDiv) => vlWorkText(d, ed, g, w);
    return (
      <>
        <p className="xpb-vl-who">{w.who}</p>
        {!a.gender && (
          <div className="bk-field" id="xpb-vl-gender">
            <span className="bk-label" id="xpb-vl-gender-l">{w.gender}</span>
            {pills("xpb-vl-gender-l", [{ k: "female", name: w.female }, { k: "male", name: w.male }], f.gender, (k) => {
              if (k === f.gender) return;
              drop();
              const n = k as VlGender, r = f.race && VL_RACE_G[f.race];
              // a race of the other gender's is taken back, and so is a team that needs the other
              set({ gender: n, ...(r && r !== n ? { race: null, peek: null } : f.peek?.need && f.peek.need !== n ? { peek: null } : {}) });
            }, busy)}
            {fe("gender")}
          </div>
        )}
        <div className="bk-field" id="xpb-vl-race">
          <span className="bk-label" id="xpb-vl-race-l">{w.race}</span>
          {races.length
            ? opts("xpb-vl-race-l", races.map((r) => ({ k: r, name: tk.vlRaces[r], line: vlIsDbl(r) ? w.withP : w.solo })), f.race, (k) => { if (k === f.race) return; drop(); set({ race: k as VlForm["race"], peek: null, ...(vlIsDbl(k) ? {} : { mode: "new" as const }) }); }, busy)
            : <p className="xpb-k-d">{w.noRaces}</p>}
          {fe("race", "other")}
        </div>
        {dbl && (
          <div className="bk-field" id="xpb-vl-team">
            <span className="bk-label" id="xpb-vl-team-l">{w.team}</span>
            {opts("xpb-vl-team-l", [{ k: "new", name: w.tNew, line: w.tNewSub }, { k: "join", name: w.tJoin, line: w.tJoinSub }, ...(cfg.pair ? [{ k: "pair", name: w.tPair, line: w.tPairSub }] : [])], f.mode, (k) => { if (k === f.mode) return; drop(); set({ mode: k as VlForm["mode"], peek: null }); }, busy)}
            {join && (
              <div className="xpb-k-sub" id="xpb-vl-join">
                <label htmlFor="xpb-vl-code">{tk.vlTeamCode}</label>
                <div className="xpb-vl-code">
                  <input id="xpb-vl-code" type="text" dir="ltr" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={12} placeholder="VL-4K7Q" value={f.code} disabled={busy || asking} aria-invalid={err?.at === "code" || undefined}
                    onChange={(e) => set({ code: e.target.value, peek: null })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void check(a); } }} />
                  <button type="button" className="bk-btn2" disabled={busy || asking} aria-busy={asking || undefined} onClick={() => void check(a)}>{w.check}</button>
                </div>
                {p && <p className="xpb-k-note" role="status"><bdi dir="ltr">{p.code}</bdi> · {tk.vlRaces[p.race]} · {vlDivName(p.div, locale, ed)}{p.partner && <> · {tk.vlWithPartner(p.partner)}</>}</p>}
                {fe("join", "need", "code")}
              </div>
            )}
          </div>
        )}
        <div className="bk-field" id="xpb-vl-div">
          <span className="bk-label" id="xpb-vl-div-l">{w.div}{dbl && !join && <> {w.divTeam}</>}</span>
          {join
            ? <p className="xpb-k-d">{p ? <>{vlDivName(p.div, locale, ed)} · <bdi>{km(p.div)}</bdi><br />{work(p.div)}</> : w.divFrom}</p>
            : opts("xpb-vl-div-l", cfg.divs.map((d) => ({ k: d, name: vlDivName(d, locale, ed), line: <bdi>{km(d)}</bdi>, more: <span className="xpb-k-d">{work(d)}</span> })), f.div, (k) => set({ div: k as VlDiv }), busy)}
          {fe("div")}
        </div>
        <div className="bk-field" id="xpb-vl-shirt">
          <span className="bk-label" id="xpb-vl-shirt-l">{tk.vlShirt}</span>
          {pills("xpb-vl-shirt-l", VL_SHIRTS.map((x) => ({ k: x, name: <bdi>{x}</bdi> })), f.shirt, (k) => set({ shirt: k }), busy, " three")}
          {fe("shirt")}
        </div>
        <div className="bk-field" id="xpb-vl-t5">
          <span className="bk-label" id="xpb-vl-t5-l">{w.t5} {w.opt}</span>
          {pills("xpb-vl-t5-l", VL_T5K.map((x) => ({ k: x, name: tk.vlT5[x] })), f.t5k, (k) => set({ t5k: f.t5k === k ? null : (k as VlForm["t5k"]) }), busy, " one")}
        </div>
      </>
    );
  };

  const missing = (a: RunnerAccount): Err | null => {
    const m = vlMissing(f, genderOf(a));
    if (!m || !w) return null;
    return { at: m, msg: { gender: w.errGender, race: w.errRace, join: w.errJoin, need: needs(f.peek?.need ?? null), div: w.errDiv, shirt: w.errShirt, other: w.errOther }[m] };
  };
  const share = vlShareItems(cfg, locale, w ? [tx("Full name", "الاسم الكامل"), tx("Email address", "البريد الإلكتروني"), w.shPhone, w.gender, tx("Birth date", "تاريخ الميلاد"), w.shRace, tk.vlShirt, tx("Emergency contact", "جهة اتصال للطوارئ")] : []);
  const lead: RaceLead | null = mine && w ? {
    minAge: VL_MIN_AGE, cls: "ev-vlap", top,
    ready: (a) => !missing(a),
    stop: (a) => { const m = missing(a); if (m) say(m.at, m.msg); return !!m; },
    changes: (a) => (a.gender || !f.gender ? {} : { gender: f.gender }),
    age: { title: w.ageTitle, msg: w.ageMsg }, details: w.errDetails,
    share: { sub: w.shSub, items: share.items, note: share.set ? w.shNoteSet : w.shNoteTbc, agree: w.shAgree },
  } : null;
  const step = useRunner({ ...o, race: lead });
  if (!lead || !w || !step) return null;

  const send = vlSend(f), join = vlJoining(f) ? f.peek : null;
  return {
    ...step,
    name: w.step,
    busy: step.busy || asking,
    payload: { ...step.payload, vl: send },
    rows: send ? [
      { key: "race", label: w.race, value: tk.vlRaces[send.race] },
      { key: "div", label: w.div, value: <>{vlDivName(send.div, locale, ed)} · <bdi>{km(send.div)}</bdi></> },
      ...(vlIsDbl(send.race) ? [{ key: "team", label: w.team, value: join ? <>{fill(w.rvJoin, join.code)}{join.partner && <> · {tk.vlWithPartner(join.partner)}</>}</> : send.pair ? w.rvPair : w.rvNew }] : []),
      { key: "shirt", label: tk.vlShirt, value: <bdi>{send.shirt}</bdi> },
      ...(send.t5k ? [{ key: "t5", label: tk.vlT5Short, value: tk.vlT5[send.t5k] }] : []),
    ] : [],
    refused: (e, back) => {
      const at: Partial<Record<string, Err>> = {
        vl_race: { at: "race", msg: w.errRace }, vl_div: { at: "div", msg: w.errDiv }, vl_shirt: { at: "shirt", msg: w.errShirt }, vl_gender: { at: "race", msg: w.errOther },
        vl_no_team: { at: "code", msg: w.errNoTeam }, vl_team_full: { at: "code", msg: w.errFull }, vl_team_self: { at: "code", msg: w.errSelf }, vl_one_each: { at: "race", msg: w.errOne },
      };
      const p = at[e];
      if (p) { back(); if (p.at === "code") setF((v) => ({ ...v, peek: null })); say(p.at, p.msg); return true; }
      return step.refused(e, back);
    },
  };
}
