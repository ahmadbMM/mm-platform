"use client";

import "@/components/xp/book-styles";
import { useRef, useState } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { fill } from "@/i18n/tx";
import { isRtl } from "@/i18n/locales";
import { sarText } from "@/components/booking/Sar";
import { T as TICKET } from "@/components/booking/tickets.text";
import { T as BOOK } from "@/components/experiences/Booking.text";
import { asciiDigits, type BikeType, type BookSession, type Prices } from "@/lib/booking";
import { KT_TYPES, TRI_EMPTY, kindStep, triBikeAsk, triCheck, triCodeTyped, type TriForm, type TriPick, type TriProblem } from "@/lib/booking-kinds";
import { KTRI_REPORT, KT_LEGS, isTriRelay, ktriRaceOpts, triLegsOf, triLegsToggle, type TriLeg, type TriRace } from "@/lib/ktri";
import { fmtClock } from "@/lib/tickets";
import { radioKey } from "@/lib/radio-keys";
import { KindFacts, KindPop, type XpKindApi } from "./XpKindParts";
import type { FlowWords } from "@/components/experiences/flow-words";
import { glide } from "@/lib/motion";
import { netSay } from "@/lib/net-words";

// The KAUST Triathlon's own step of the booking (the owner's pick XB02-A, 2026-12-01), as the booking app asks it
// (_ktPanelHtml, _ktStepErr, _ktNext): which race, or a visitor's place for a Community member coming to watch; on a
// relay, a new team or a teammate's code (read before the booking: a wrong code, a full team or a leg already taken
// is said here, and the race follows the team's) and one or two legs; for a race with a bike leg, a MicroMobility bike
// to rent at its usual price (its type, Road Carbon among them, and the height that sizes it) or the member's own; and
// the tick that they will register and pay the race entry on the race's own website. The place in the group is free
// and never says so: the race entry is the organiser's. The race, the bike and the team go with the booking
// (lib/booking-kinds.ts triEntry, triAfter). Facts are labelled rows.
type Peek = { ok?: boolean; error?: string; team?: string; race?: TriRace | null; taken?: TriLeg[]; full?: boolean };

export function useTri({ on, sel, locale, member, height, prices, words: { kinds: w } }: {
  on: boolean; sel: BookSession | null; locale: string; words: Pick<FlowWords, "kinds">;
  /** A Community member: the only one offered a visitor's place. */
  member: boolean;
  /** The account's height, where the rental's starts. */
  height: number | null;
  prices: Prices;
}): XpKindApi | null {
  const t = useLocalize(BOOK);
  const tk = useLocalize(TICKET);
  const rtl = isRtl(locale);
  const mine = on && !!sel && kindStep(sel) === "tri";
  const [form, setForm] = useState<TriForm>({ ...TRI_EMPTY });
  const [hTouched, setHTouched] = useState(false);
  const [err, setErr] = useState<{ at: TriProblem["at"]; msg: string } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [pop, setPop] = useState(false);
  // whether Road Carbon's notice (subject to availability) has been up: the arrow keys choose the type without it
  const cbTold = useRef(false);
  if (!mine || !sel) return null;

  // the rental's height starts from the account's, until the member types one (_ktPanelHtml)
  const f: TriForm = { ...form, height: hTouched || form.height ? form.height : height ? String(height) : "" };
  const set = (p: Partial<TriForm>) => { setForm({ ...f, ...p }); setErr(null); setNote(""); };
  const clock = (hhmm: string) => fmtClock(hhmm, locale);
  const races = ktriRaceOpts(tk, clock, sarText);
  const raceName = (k: TriPick) => (k === "visitor" ? w.triVis : races.find((r) => r.key === k)?.name ?? "");
  const relay = isTriRelay(f.race);
  const bikeAsk = triBikeAsk(f);
  const visitor = f.race === "visitor";
  const legName: Record<TriLeg, string> = { swim: tk.ktLegSwim, bike: tk.ktLegBike, run: tk.ktLegRun };
  const typeName = (ty: string) => t.types[ty] ?? ty;
  const problem = triCheck(f, member);
  const words: Record<TriProblem["error"], string> = { race: w.triErrRace, team: tk.ktErrTeam, code: tk.ktErrCode, legs: tk.ktErrLegs, bike: w.triErrBike, height: t.err.height, must: w.triErrMust };
  const say = (at: TriProblem["at"], msg: string) => {
    setErr({ at, msg });
    requestAnimationFrame(() => document.getElementById(`xpb-tri-${at}`)?.scrollIntoView({ behavior: glide(), block: "center" }));
  };

  const tellCb = () => { cbTold.current = true; setPop(true); };

  const next = (go: () => void) => {
    if (busy) return;
    if (problem) { say(problem.at, words[problem.error]); return; }
    // Road Carbon chosen with the arrows alone: its notice comes up now, once, and Continue then goes on
    if (bikeAsk && f.bike === "rent" && f.type === "Road Carbon" && !cbTold.current) { tellCb(); return; }
    if (!(relay && f.team === "join")) { go(); return; }
    // joining a team: its code read first (tri_team_peek), so what is wrong with it is said here
    setBusy(true);
    void (async () => {
      try {
        const r = await fetch("/api/booking/kind", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ peek: { sessionId: sel.id, code: f.code } }) });
        const p = (await r.json().catch(() => null)) as Peek | null;
        if (!p?.ok || !p.team) {
          if (p?.error === "signin") { window.location.reload(); return; }
          say("team", p?.error === "busy" ? tk.ktErrBusy : p?.error === "noTeam" || p?.error === "invalid" ? tk.ktErrNoTeam : t.err.generic);
          return;
        }
        if (p.full) { say("team", tk.ktErrFull); return; }
        if (triLegsOf(f.legs).some((l) => (p.taken ?? []).includes(l))) { say("legs", tk.ktErrLeg); return; }
        // the race follows the team's: said once on the step, and Continue then goes on
        if (p.race && p.race !== f.race) {
          setForm({ ...f, code: p.team, race: p.race });
          setNote(fill(tk.ktTeamRaceSet, raceName(p.race)));
          return;
        }
        setForm({ ...f, code: p.team });
        go();
      } catch (e) { say("team", netSay(t.err.generic, e)); } finally { setBusy(false); }
    })();
  };

  const fe = (at: TriProblem["at"]) => (err?.at === at ? <p className="bk-ferr" role="alert">{err.msg}</p> : null);
  const opt = (on2: boolean, key: string, pick: () => void, name: string, lines: React.ReactNode, n: number, any: boolean) => (
    <button key={key} type="button" role="radio" aria-checked={on2} tabIndex={(any ? on2 : n === 0) ? 0 : -1} data-opt={key} className={`xpb-k-opt${on2 ? " on" : ""}`} disabled={busy} onClick={pick}>
      <span className="xpb-k-dot" aria-hidden="true" />
      <span className="xpb-k-copy"><span className="xpb-k-name">{name}</span>{lines}</span>
    </button>
  );
  const keys = (e: React.KeyboardEvent<HTMLElement>) => { radioKey(e, rtl)?.click(); };
  const raceOpts: { key: TriPick; name: string; lines: React.ReactNode }[] = [
    ...races.map((r) => ({ key: r.key as TriPick, name: r.name, lines: <><span className="xpb-k-d">{r.dist}</span><span className="xpb-k-meta"><bdi>{r.start}</bdi><bdi>{r.fee}</bdi></span></> })),
    ...(member ? [{ key: "visitor" as const, name: w.triVis, lines: <span className="xpb-k-d">{tk.ktVisV}</span> }] : []),
  ];
  const facts = [
    { key: "report", label: tk.ktReportK, value: <><bdi>{clock(KTRI_REPORT)}</bdi> · {tk.ktReportV}</> },
    ...(!visitor && bikeAsk && f.bike === "rent" ? [{ key: "collect", label: tk.ktBikeK, value: tk.ktBikeV }] : []),
    ...(!visitor ? [{ key: "closes", label: w.triClosesK, value: w.triClosesV }] : []),
    { key: "gate", label: tk.ktGateK, value: tk.ktGateV },
  ];
  const panel = (
    <div className="xpb-k" data-kind-step="tri">
      <div className="bk-field" id="xpb-tri-race">
        <span className="bk-label" id="xpb-tri-race-l">{tk.ktPick}</span>
        <div className="xpb-k-opts" role="radiogroup" aria-labelledby="xpb-tri-race-l" onKeyDown={keys}>
          {raceOpts.map((r, n) => opt(f.race === r.key, r.key, () => set({ race: r.key }), r.name, r.lines, n, !!f.race))}
        </div>
        {fe("race")}
      </div>
      {relay && (
        <div className="bk-field" id="xpb-tri-team">
          <span className="bk-label" id="xpb-tri-team-l">{tk.ktTeamQ}</span>
          <div className="xpb-k-opts" role="radiogroup" aria-labelledby="xpb-tri-team-l" onKeyDown={keys}>
            {opt(f.team === "new", "new", () => set({ team: "new" }), tk.ktTeamNew, null, 0, !!f.team)}
            {opt(f.team === "join", "join", () => set({ team: "join" }), tk.ktTeamJoin, null, 1, !!f.team)}
          </div>
          {f.team === "join" && (
            <div className="xpb-k-sub">
              <label htmlFor="xpb-tri-code">{tk.ktTeamCodeL}</label>
              <input id="xpb-tri-code" type="text" dir="ltr" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={12} placeholder="KT-7QX4" value={f.code} disabled={busy}
                onChange={(e) => set({ code: triCodeTyped(e.target.value) })} aria-invalid={err?.at === "team" || undefined} />
            </div>
          )}
          {fe("team")}
          {note && <p className="xpb-k-note" role="status">{note}</p>}
        </div>
      )}
      {relay && (
        <div className="bk-field" id="xpb-tri-legs">
          <span className="bk-label" id="xpb-tri-legs-l">{tk.ktLegsQ}</span>
          <div className="xpb-k-legs" role="group" aria-labelledby="xpb-tri-legs-l">
            {KT_LEGS.map((l) => {
              const on2 = f.legs.includes(l);
              // two at most: a third tick is refused, never swapped silently (_ktLegsToggle)
              return <button key={l} type="button" className={`bk-pill xpb-k-leg${on2 ? " on" : ""}`} aria-pressed={on2} data-leg={l} disabled={busy} onClick={() => { const a = triLegsToggle(f.legs, l); if (a) set({ legs: a }); else say("legs", tk.ktErrLegs2); }}><span className="bk-pill-n">{legName[l]}</span></button>;
            })}
          </div>
          {fe("legs")}
        </div>
      )}
      {bikeAsk && (
        <div className="bk-field" id="xpb-tri-bike">
          <span className="bk-label" id="xpb-tri-bike-l">{w.triBikeQ}</span>
          <div className="xpb-k-opts" role="radiogroup" aria-labelledby="xpb-tri-bike-l" onKeyDown={keys}>
            {opt(f.bike === "rent", "rent", () => set({ bike: "rent" }), w.triRent, null, 0, !!f.bike)}
            {opt(f.bike === "own", "own", () => set({ bike: "own" }), w.triOwn, null, 1, !!f.bike)}
          </div>
          {f.bike === "rent" && (
            <div className="xpb-k-sub">
              <span className="bk-label" id="xpb-tri-type-l">{t.typePref}</span>
              <div className="bk-types" role="radiogroup" aria-labelledby="xpb-tri-type-l"
                // the arrows only choose: Road Carbon's pop-up is the click's (and Enter's and Space's), never the arrow's. On a
                // type the arrows chose already it still comes up, the first time
                onKeyDown={(e) => { const ty = radioKey(e, rtl)?.dataset.ty; if (ty) set({ type: ty as BikeType }); }}>
                {KT_TYPES.map((ty, n) => {
                  const on2 = f.type === ty;
                  return (
                    <span key={ty} className={`bk-pick solo${on2 ? " on" : ""}`}>
                      <button type="button" className={`bk-pill${on2 ? " on" : ""}`} role="radio" aria-checked={on2} tabIndex={(f.type ? on2 : n === 0) ? 0 : -1} data-ty={ty} disabled={busy}
                        onClick={() => { const was = f.type; set({ type: ty as BikeType }); if (ty === "Road Carbon" && (was !== ty || !cbTold.current)) tellCb(); }}>
                        <span className="bk-pill-n">{typeName(ty)}</span><span className="bk-pill-p"><bdi className="tk-amt" dir="ltr">{sarText(prices[ty] ?? 0)}</bdi></span>
                      </button>
                    </span>
                  );
                })}
              </div>
              <label htmlFor="xpb-tri-h" className="xpb-k-gap">{t.height}</label>
              <div className="bk-unit-wrap">
                <input id="xpb-tri-h" type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={3} placeholder={t.heightPh} value={f.height} disabled={busy} aria-describedby="xpb-tri-h-u"
                  onChange={(e) => { setHTouched(true); set({ height: asciiDigits(e.target.value).replace(/\D/g, "").slice(0, 3) }); }} aria-invalid={(err?.at === "bike" && err.msg === t.err.height) || undefined} />
                <span className="bk-unit" id="xpb-tri-h-u">{t.cm}</span>
              </div>
            </div>
          )}
          {fe("bike")}
        </div>
      )}
      {f.race && !visitor && (
        <div className="bk-field" id="xpb-tri-must">
          <label className={`bk-agree xpb-k-agree${f.must ? " on" : ""}`}>
            <input type="checkbox" checked={f.must} disabled={busy} onChange={(e) => set({ must: e.target.checked })} />
            <span>{w.triMust}</span>
          </label>
          {fe("must")}
        </div>
      )}
      <KindFacts rows={facts} />
    </div>
  );

  const bikeRow = !bikeAsk ? null : f.bike === "own" ? tk.ktOwnBike : f.bike === "rent" && f.type ? <>{typeName(f.type)}{f.height && <> · <bdi>{f.height} {t.cm}</bdi></>} · <span className="xpb-k-money">{fill(tk.ktBikePay, sarText(prices[f.type] ?? 0))}</span></> : null;
  return {
    name: w.triStep,
    panel,
    ready: !problem,
    busy,
    next,
    payload: { tri: f },
    rows: [
      ...(f.race ? [visitor ? { key: "race", label: tk.ktComeK, value: tk.ktVisV } : { key: "race", label: tk.ktRaceK, value: raceName(f.race) }] : []),
      ...(relay && f.team ? [{ key: "team", label: tk.ktTeamK, value: f.team === "join" ? <bdi dir="ltr">{f.code}</bdi> : tk.ktTeamNew }, { key: "legs", label: tk.ktLegsQ, value: triLegsOf(f.legs).map((l) => legName[l]).join(" · ") }] : []),
      ...(bikeRow ? [{ key: "bike", label: tk.ktBikeYourK, value: bikeRow }] : []),
    ],
    pop: pop ? (
      <KindPop title={typeName("Road Carbon")} close={() => setPop(false)} closeLabel={t.close}>
        <p className="bk-pop-msg">{w.triCbMsg}</p>
        <div className="bk-pop-foot"><button type="button" className="bk-btn" onClick={() => setPop(false)}>{t.rejOk}</button></div>
      </KindPop>
    ) : null,
    shut: () => setPop(false),
    refused: () => false,
  };
}
