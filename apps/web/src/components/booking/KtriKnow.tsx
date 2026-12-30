"use client";

import { useState } from "react";
import { isTriRelay, type KtriRaceOpt, type TriRace, type TriTeam } from "@/lib/ktri";
import KtriTeam, { type KtriTeamText } from "./KtriTeam";
import { ManageDialog } from "./ManageDialog";
import { netCode, netSay } from "@/lib/net-words";

// The KAUST Triathlon's place on the ticket (2026-11-22; the booking app's _ktKnowHtml, _ktRaceEdit, _ktRaceSet): when to
// report and where, the member's race with its start and distances and Change, or "Pick your race" with the five races
// when none is picked yet (a write right after the booking that failed, or a place staff added), where and when the bikes
// are collected (Sharafeyah branch, the Thursday before; 2026-11-22), and the gate pass for
// anyone not living at KAUST. A pick saves at once through /api/account/tri-race (customer_set_tri_race) and shows at
// once; a save that fails puts the last race back and says so. A place that is done says the race and nothing to change.
// `race` undefined: the read did not carry the column, so no race is said or asked. Its words come ready in the page's
// language from the ticket (tickets.text.ts), each race's start and entry fee written there too.
// A visitor (2026-12-01: tri_race 'visitor', `visitor`) is told when to report, "Coming as: Coming to watch and cheer" and the
// gate pass: no race to pick or change, no bike. A relay racer's team follows (KtriTeam, `team`: the team read with the page,
// customer_tri_teams, else the row's own code and legs); a new race leaves the team, as the database does
// (customer_set_tri_race), so the box asks again.
export type KtriKnowText = {
  reportK: string; report: string; bikeK: string; bike: string; yourK: string; raceK: string; gateK: string; gateV: string; pick: string; saved: string; change: string; failed: string; close: string;
  comeK: string; visV: string; team: KtriTeamText;
};

// `yours`: the member's bike ("Road · M · ⃁ 75, paid at the Sharafeyah branch", "Own bike"; lib/ktri.ts ktriBikeText), "" for
// none; `rent`: a MicroMobility bike to collect, so the bike collection row shows (never for one's own bike or none).
export default function KtriKnow({ entryId, race, done, races, yours = "", rent = false, visitor = false, team = null, t }: { entryId: string; race: TriRace | null | undefined; done: boolean; races: KtriRaceOpt[]; yours?: string; rent?: boolean; visitor?: boolean; team?: TriTeam | null; t: KtriKnowText }) {
  const [cur, setCur] = useState<TriRace | null>(race ?? null);
  const [tm, setTm] = useState<TriTeam | null>(team);
  const [tmKey, setTmKey] = useState(0);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<"" | "saved" | "failed" | "offline">("");
  const known = race !== undefined;
  const sel = races.find((r) => r.key === cur) ?? null;
  // the five races are picked in a centred pop-up, off the ticket (the booking app's _ktPickOpen, bk9 2026-12-09): "Pick your
  // race" (no race yet) or Change opens it, a pick saves and closes it
  const picking = known && !done && editing;

  async function set(k: TriRace) {
    if (busy) return;
    const was = cur;
    setCur(k); setEditing(false); setNote(""); setBusy(true);
    try {
      const r = await fetch("/api/account/tri-race", {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ entryId, race: k }),
      });
      const b = (await r.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (b?.ok) { if (was !== k) { setNote("saved"); setTm(null); setTmKey((n) => n + 1); } return; } // a new race leaves the team
      // signed out, or the booking is no longer one the race is for: the page drawn again says so
      if (b?.error === "signin" || b?.error === "refused") { window.location.reload(); return; }
      setCur(was); setNote("failed");
    } catch (e) {
      setCur(was); setNote(netCode(e) === "offline" ? "offline" : "failed");
    } finally { setBusy(false); }
  }

  const id = `tk-kt-${entryId}`;
  if (visitor) {
    return (
      <div className="tk-kt-know">
        <p><span className="tk-kt-k">{t.reportK}</span><span className="tk-kt-v">{t.report}</span></p>
        <p><span className="tk-kt-k">{t.comeK}</span><span className="tk-kt-v">{t.visV}</span></p>
        {!done && <p><span className="tk-kt-k">{t.gateK}</span><span className="tk-kt-v">{t.gateV}</span></p>}
      </div>
    );
  }
  return (
    <>
      <div className="tk-kt-know">
        <p><span className="tk-kt-k">{t.reportK}</span><span className="tk-kt-v">{t.report}</span></p>
        {known && sel && (
          <p className="tk-kt-race">
            <span className="tk-kt-k">{t.raceK}</span>
            <span className="tk-kt-v"><b>{sel.name}</b> · <bdi>{sel.start}</bdi><span className="tk-kt-d">{sel.dist}</span></span>
            {!done && <button type="button" className="tk-kt-chg" aria-haspopup="dialog" onClick={() => setEditing(true)} disabled={busy} aria-busy={busy || undefined}>{t.change}</button>}
          </p>
        )}
        {known && !sel && !done && <button type="button" className="tk-btn solid tk-kt-btn" aria-haspopup="dialog" onClick={() => setEditing(true)} disabled={busy} aria-busy={busy || undefined}>{t.pick}</button>}
        <ManageDialog open={picking} onClose={() => setEditing(false)} title={t.pick} closeLabel={t.close} className="tk-kt-dlg" keep>
          <div className="tk-kt-pick">
            <div className="tk-kt-races" role="radiogroup" aria-label={t.pick} id={id}>
              {races.map((r) => (
                <button key={r.key} type="button" role="radio" aria-checked={cur === r.key} className={`tk-kt-opt${cur === r.key ? " on" : ""}`} disabled={busy} onClick={() => set(r.key)}>
                  <span className="tk-kt-dot" aria-hidden="true" />
                  <span className="tk-kt-copy">
                    <span className="tk-kt-name">{r.name}</span>
                    <span className="tk-kt-d">{r.dist}</span>
                    <span className="tk-kt-meta"><bdi>{r.start}</bdi><bdi>{r.fee}</bdi></span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </ManageDialog>
        {/* the member's bike, then where and when a rented one is collected until the place is done (2026-11-22) */}
        {yours && <p><span className="tk-kt-k">{t.yourK}</span><span className="tk-kt-v tk-kt-bike">{yours}</span></p>}
        {rent && !done && <p><span className="tk-kt-k">{t.bikeK}</span><span className="tk-kt-v">{t.bike}</span></p>}
        {note === "saved" && <p className="tk-kt-ok" role="status">{t.saved}</p>}
        {(note === "failed" || note === "offline") && <p className="tk-rr-err" role="alert">{netSay(t.failed, note)}</p>}
        {!done && <p><span className="tk-kt-k">{t.gateK}</span><span className="tk-kt-v">{t.gateV}</span></p>}
      </div>
      {known && isTriRelay(cur) && (
        <KtriTeam key={tmKey} entryId={entryId} race={cur} done={done} team={tm} onTeam={setTm} onRace={setCur} races={races} t={t.team} />
      )}
    </>
  );
}
