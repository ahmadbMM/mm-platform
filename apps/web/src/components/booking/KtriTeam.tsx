"use client";

import { useState } from "react";
import { fill } from "@/i18n/tx";
import { toAsciiDigits } from "@/lib/digits";
import { KT_LEGS, triLegsOf, triLegsToggle, triNeeded, type KtriRaceOpt, type TriLeg, type TriRace, type TriTeam } from "@/lib/ktri";
import { netSay } from "@/lib/net-words";

// A KAUST Triathlon relay racer's team on the ticket (the user, 2026-12-01: "let anyone participating in a relay join his team
// members"; the booking app's _ktTeamTkHtml, _ktTkSave, _ktTkLeave, _ktTkCopy). In a team: its code with Copy and "Share this
// code…", the rider's legs and each teammate's first name and legs (nothing more of anyone: customer_tri_teams), what is still
// needed or that every leg is covered, Change legs and Leave team. Not in one: Start a new team or Join a team (with the
// code), the legs (one, or two at most), Save team. Every change goes through /api/account/tri-team (customer_tri_team) and
// shows at once; a refusal says why. A place that is done shows the team and nothing to change, or nothing without one.
// The team is the parent's (KtriKnow), which clears it when the race changes; a join takes the team's race (`onRace`).
export type KtriTeamText = {
  teamK: string; share: string; copy: string; copied: string; you: string; mate: string; need: string; allDone: string;
  legsEdit: string; leave: string; left: string; saved: string; made: string; joined: string; none: string; set: string; cancel: string;
  q: string; newT: string; newD: string; joinT: string; joinD: string; codeL: string; legsQ: string; legsNote: string;
  swim: string; bike: string; run: string; raceSet: string;
  errTeam: string; errCode: string; errLegs: string; errLegs2: string; errNoTeam: string; errFull: string; errLeg: string; errBusy: string; failed: string;
};

type Mode = "" | "new" | "join" | "legs";
type Note = { ok: boolean; text: string } | null;

export default function KtriTeam({ entryId, race, done, team, onTeam, onRace, races, t }: {
  entryId: string; race: TriRace | null; done: boolean; team: TriTeam | null;
  onTeam: (v: TriTeam | null) => void; onRace: (k: TriRace) => void; races: KtriRaceOpt[]; t: KtriTeamText;
}) {
  const [mode, setMode] = useState<Mode>("");
  const [code, setCode] = useState("");
  const [legs, setLegs] = useState<TriLeg[]>(team?.legs ?? []);
  const [busy, setBusy] = useState<"" | "new" | "join" | "legs" | "leave">(""); // what is on its way
  const [note, setNote] = useState<Note>(null);
  const legName = (l: TriLeg) => (l === "swim" ? t.swim : l === "bike" ? t.bike : t.run);
  const legsTxt = (v: readonly TriLeg[]) => v.map(legName).join(" · ") || "—";

  function tick(l: TriLeg) {
    const a = triLegsToggle(legs, l);
    if (!a) { setNote({ ok: false, text: t.errLegs2 }); return; }
    setLegs(a); setNote(null);
  }

  async function call(op: "new" | "join" | "legs" | "leave") {
    if (busy) return;
    if (op !== "leave") {
      if (op === "join" && !/^(KT-?)?[A-Z0-9]{2,12}$/.test(code)) { setNote({ ok: false, text: t.errCode }); return; }
      if (!triLegsOf(legs).length) { setNote({ ok: false, text: t.errLegs }); return; }
    }
    setBusy(op); setNote(null);
    try {
      const r = await fetch("/api/account/tri-team", {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ entryId, op, ...(op === "join" ? { code } : {}), ...(op !== "leave" ? { legs } : {}) }),
      });
      const b = (await r.json().catch(() => null)) as { ok?: boolean; error?: string; team?: string | null; legs?: unknown; race?: TriRace | null; mates?: TriTeam["mates"] } | null;
      if (b?.ok) {
        const v = b.team ? { team: b.team, legs: triLegsOf(b.legs), mates: Array.isArray(b.mates) ? b.mates : [] } : null;
        onTeam(v); setMode(""); setCode(""); setLegs(v?.legs ?? []);
        const moved = op === "join" && b.race && b.race !== race ? races.find((x) => x.key === b.race) : null;
        if (moved) onRace(moved.key);
        const said = op === "leave" ? t.left : op === "new" ? fill(t.made, v?.team ?? "") : op === "join" ? fill(t.joined, v?.team ?? "") : t.saved;
        setNote({ ok: true, text: moved ? `${said} ${fill(t.raceSet, moved.name)}` : said });
        return;
      }
      // signed out, or the booking is no longer a relay place of the account's: the page drawn again says so
      if (b?.error === "signin" || b?.error === "notRelay" || b?.error === "gone") { window.location.reload(); return; }
      const e = b?.error;
      setNote({ ok: false, text: e === "noTeam" ? t.errNoTeam : e === "full" ? t.errFull : e === "legTaken" ? t.errLeg : e === "busy" ? t.errBusy : netSay(t.failed) });
    } catch (e) {
      setNote({ ok: false, text: netSay(t.failed, e) });
    } finally { setBusy(""); }
  }

  async function copy(v: string) {
    try { await navigator.clipboard.writeText(v); setNote({ ok: true, text: t.copied }); } catch { setNote({ ok: true, text: v }); }
  }

  const said = note && <p className={note.ok ? "tk-kt-ok" : "tk-rr-err"} role={note.ok ? "status" : "alert"}>{note.text}</p>;
  const pick = (
    <>
      <p className="tk-kt-k">{t.legsQ}</p>
      <div className="tk-kt-legs" role="group" aria-label={t.legsQ}>
        {KT_LEGS.map((l) => (
          <button key={l} type="button" className={`tk-kt-leg${legs.includes(l) ? " on" : ""}`} aria-pressed={legs.includes(l)} disabled={!!busy} onClick={() => tick(l)}>{legName(l)}</button>
        ))}
      </div>
      <p className="tk-kt-note">{t.legsNote}</p>
    </>
  );
  const save = (op: "new" | "join" | "legs", cancel: boolean) => (
    <div className="tk-kt-acts">
      <button type="button" className="tk-kt-btn tk-kt-main" disabled={!!busy} aria-busy={busy === op || undefined} onClick={() => (op === "new" && !mode ? setNote({ ok: false, text: t.errTeam }) : call(op))}>{t.set}</button>
      {cancel && <button type="button" className="tk-kt-btn" disabled={!!busy} onClick={() => { setMode(""); setLegs(team?.legs ?? []); setNote(null); }}>{t.cancel}</button>}
    </div>
  );

  if (team && mode !== "legs") {
    const need = triNeeded(team.legs, team.mates);
    return (
      <div className="tk-kt-team" data-kt-team={entryId}>
        <p className="tk-kt-team-head">
          <span className="tk-kt-k">{t.teamK}</span><b className="tk-kt-code" dir="ltr">{team.team}</b>
          {!done && <button type="button" className="tk-kt-chg" onClick={() => copy(team.team)}>{t.copy}</button>}
        </p>
        {!done && <p className="tk-kt-note">{t.share}</p>}
        <ul className="tk-kt-mates">
          <li><span>{t.you}</span><span>{legsTxt(team.legs)}</span></li>
          {team.mates.map((m, i) => <li key={i}><span>{m.first || t.mate}</span><span>{legsTxt(m.legs)}</span></li>)}
        </ul>
        <p className={`tk-kt-need${need.length ? "" : " ok"}`}>{need.length ? fill(t.need, need.map(legName).join(" · ")) : t.allDone}</p>
        {!done && (
          <div className="tk-kt-acts">
            <button type="button" className="tk-kt-btn" disabled={!!busy} onClick={() => { setMode("legs"); setLegs(team.legs); setNote(null); }}>{t.legsEdit}</button>
            <button type="button" className="tk-kt-btn" disabled={!!busy} aria-busy={busy === "leave" || undefined} onClick={() => call("leave")}>{t.leave}</button>
          </div>
        )}
        {said}
      </div>
    );
  }
  if (done) return null;
  if (team) {
    return (
      <div className="tk-kt-team tk-kt-team-form" data-kt-team={entryId}>
        <p className="tk-kt-team-head"><span className="tk-kt-k">{t.teamK}</span><b className="tk-kt-code" dir="ltr">{team.team}</b></p>
        {pick}
        {save("legs", true)}
        {said}
      </div>
    );
  }
  const codeId = `tk-kt-code-${entryId}`;
  const opt = (v: "new" | "join", name: string, d: string) => (
    <button type="button" role="radio" aria-checked={mode === v} className={`tk-kt-opt${mode === v ? " on" : ""}`} disabled={!!busy} onClick={() => { setMode(v); setNote(null); }}>
      <span className="tk-kt-dot" aria-hidden="true" />
      <span className="tk-kt-copy"><span className="tk-kt-name">{name}</span><span className="tk-kt-d">{d}</span></span>
    </button>
  );
  return (
    <div className="tk-kt-team tk-kt-team-form" data-kt-team={entryId}>
      <p className="tk-kt-team-head"><span className="tk-kt-k">{t.teamK}</span><span className="tk-kt-v">{t.none}</span></p>
      <div className="tk-kt-races" role="radiogroup" aria-label={t.q}>{opt("new", t.newT, t.newD)}{opt("join", t.joinT, t.joinD)}</div>
      {mode === "join" && (
        <p className="tk-kt-code-g">
          <label htmlFor={codeId}>{t.codeL}</label>
          <input id={codeId} type="text" dir="ltr" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={12} placeholder="KT-7QX4"
            value={code} onChange={(e) => setCode(toAsciiDigits(e.target.value).toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 12))} />
        </p>
      )}
      {pick}
      {save(mode === "join" ? "join" : "new", !!mode)}
      {said}
    </div>
  );
}
