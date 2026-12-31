"use client";

import "./leaderboard.css";
import "@/components/account/account.css";
import { useEffect, useRef, useState } from "react";
import Medal from "@/components/account/Medal";
import ShareImage, { ShareIc } from "@/components/account/ShareImage";
import { shareWords } from "@/components/account/BadgeShare.words";
import { SearchIcon } from "@/components/results/ResultView";
import { T } from "@/components/results/Results.text";
import { TickIcon } from "@/components/site/Icons";
import { useLocalize } from "@/i18n/TxProvider";
import { rsecWords } from "@/components/results/ResultsSection.words";
import EmptyState, { type EmptyNext } from "@/components/site/EmptyState";
import { boardWords } from "./Leaderboard.words";
import { fill } from "@/i18n/tx";
import { onBackdrop } from "@/lib/backdrop";
import { spanDash } from "@/lib/clock";
import { gpxDay, isGpx, readGpxProof } from "@/lib/gpx-proof";
import { readProof, type Proof } from "@/lib/proof-file";
import { shareDay, type ShareSubject } from "@/lib/share-picture";
import { riyadhClock } from "@/lib/workshop-days";
import {
  AGES, BOARD_GROUPS, BOARD_MEDAL, boardHref, boardQuery, boardSubject, boardTop, claimProblem, figureText, isKmBoard, kmNum, moveOf, nextLine, readBoard, readKm, readMine, refusalWord,
  type Board, type BoardAge, type BoardAnswer, type BoardGender, type BoardRow, type Claim, type MyDistances,
} from "@/lib/distance-board";
import { lostSignal, netCode, netSay } from "@/lib/net-words";

// Results > Leaderboards (micromobility.sa/results?part=leaderboards; the user, 2026-12-08: "search for the best way to
// visualize and display community leaderboard i want it to have a page the same way results have"; the booking app's
// distance-board.js, rentals migration 20261208160000), laid out as a race's results board: one button names the board and
// opens the seven in a centred pop-up, gender and age behind Filters with how many differ from how the page starts (the
// owner, 2026-12-25, card 54; before, pills for every one of them stood over the list), in three groups (Distance: Longest ride, This month, This year, Lifetime; Rides: Most rides this month and this year;
// Streak: Saturday streak), All / Men / Women (the account's own gender first) and the age groups. The rider's own place
// is pinned at the top (their figure, what it takes to pass the next place, their movement since the week began, Share,
// and Add a distance on the distance boards); then the podium (1, 2 and 3 written on the medals, never colour alone), the
// rest of the top 10, "Around you" (the riders just above and below a rider past the 10th), and a search that shows the
// board's matches in place of the list until it is cleared. Arrows: up (green) or down, the places moved since the week
// began; none for the same place or no place to compare. Full names only; no count of riders anywhere (the owner's rule).
// Signed-in accounts only: the first board comes drawn from the server; a switch, a pill or a search asks /api/leaderboard
// (which keeps each answer a minute here), and a session the database refuses reloads the page into the sign-in.
// Your distances (the rider's own claims) follow, as before.

type Hit = { at: number; board: BoardAnswer | null; lost?: boolean };
type Form = { kind: "ride" | "total"; km: string; d: string; from: string; note: string; proof: Proof | null; busy: boolean; err: string };
const key = (b: Board, g: BoardGender, a: BoardAge | null) => `${b}:${g}:${a ?? ""}`;
const today = () => riyadhClock(new Date()).slice(0, 10);
// a board is asked again after a minute, as the booking app's (outside the component: read in a tap, never in a render)
const stale = (at: number) => Date.now() - at > 60_000;
const now = () => Date.now();
const boardUrl = (b: Board, g: BoardGender, a: BoardAge | null, q: string | null) =>
  `/api/leaderboard?b=${b}&g=${g}${a ? `&a=${a}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`;

// The booking app's plus (Add a distance, Choose a file) and its document (a PDF proof).
const Plus = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"><path d="M12 6.5v11M6.5 12h11" /></svg>
);
const Doc = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 3.4H7.2a1.8 1.8 0 0 0-1.8 1.8v13.6a1.8 1.8 0 0 0 1.8 1.8h9.6a1.8 1.8 0 0 0 1.8-1.8V8z" /><path d="M14 3.4V8h4.6M8.8 12.6h6.4M8.8 16h4.2" />
  </svg>
);
/** Places moved since the week began: a drawn chevron and the number, up in green, down muted red; nothing otherwise. */
function Move({ r, pr, label }: { r: number; pr: number | null; label: { up: string; down: string } }) {
  const d = moveOf(r, pr);
  if (d == null) return null;
  const up = d > 0, n = Math.abs(d);
  return (
    <span className={`lb-mv ${up ? "up" : "down"}`} role="img" aria-label={fill(up ? label.up : label.down, n)} title={fill(up ? label.up : label.down, n)}>
      <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={up ? "M2.5 7.5L6 4l3.5 3.5" : "M2.5 4.5L6 8l3.5-3.5"} />
      </svg>
      <span dir="ltr">{n}</span>
    </span>
  );
}

export type LeaderboardProps = {
  locale: string;
  /** The board the page opened on, as the server read it (null: it could not be read). */
  b: Board; g: BoardGender; a: BoardAge | null; board: BoardAnswer | null;
  /** The gender the page starts on for this account (startGender): Filters counts from it. */
  own?: BoardGender;
  /** The account's own figures and distances (null while they could not be read) and its first name for the picture. */
  mine: MyDistances | null; first: string;
  /** Where a board with nobody on it leads (EmptyState). */
  emptyNext?: EmptyNext | null;
};

export default function Leaderboard({ locale, b: b0, g: g0, a: a0, board, own = "all", mine: mine0, first, emptyNext = null }: LeaderboardProps) {
  const tw = useLocalize(T);
  const [filt, setFilt] = useState(false);
  const boards = useRef<HTMLDialogElement>(null);
  const boardBtn = useRef<HTMLButtonElement>(null);
  const w = boardWords(locale), rw = rsecWords(locale), sw = shareWords(locale);
  const [b, setB] = useState<Board>(b0);
  const [g, setG] = useState<BoardGender>(g0);
  const [a, setA] = useState<BoardAge | null>(a0);
  const [cache, setCache] = useState<Record<string, Hit>>(() => ({ [key(b0, g0, a0)]: { at: now(), board } }));
  const [mine, setMine] = useState<MyDistances | null>(mine0);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ k: string; rows: BoardRow[] | null; lost?: boolean } | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [said, setSaid] = useState("");
  // Withdraw's own line, under the distances it sits in, and the distance being withdrawn (one request at a time)
  const [saidMine, setSaidMine] = useState("");
  const [wd, setWd] = useState<number | null>(null);
  const wdBusy = useRef(false);
  const [shr, setShr] = useState<{ n: number; sub: ShareSubject } | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const addBtn = useRef<HTMLButtonElement>(null);
  const shareBtn = useRef<HTMLButtonElement>(null);

  // a session the database refused: the page again, which shows the sign-in
  const signin = (r: Response, j: { error?: unknown } | null) => { if (r.status === 401 || j?.error === "signin") { window.location.reload(); return true; } return false; };
  async function load(nb: Board, ng: BoardGender, na: BoardAge | null) {
    let ans: BoardAnswer | null = null, lost = false;
    try {
      const r = await fetch(boardUrl(nb, ng, na, null), { credentials: "same-origin", cache: "no-store" });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; board?: unknown; error?: unknown } | null;
      if (signin(r, j)) return;
      ans = j?.ok ? readBoard({ ok: true, ...(j.board as object) }) : null;
    } catch (e) { ans = null; lost = lostSignal(e); }
    setCache((c) => ({ ...c, [key(nb, ng, na)]: { at: now(), board: ans, lost } }));
  }
  async function loadMine() {
    try {
      const r = await fetch("/api/account/distances", { credentials: "same-origin", cache: "no-store" });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; mine?: unknown; error?: unknown } | null;
      if (signin(r, j)) return;
      const m = j?.ok ? readMine({ ok: true, ...(j.mine as object) }) : null;
      if (m) setMine(m);
    } catch { /* the figures stay as they were */ }
  }
  const pick = (nb: Board, ng: BoardGender, na: BoardAge | null) => {
    setB(nb); setG(ng); setA(na); setSaid(""); setSaidMine("");
    // the address keeps the board, so a reload or a shared link opens on it
    try { window.history.replaceState(window.history.state, "", window.location.pathname + boardHref({ b: nb, g: ng, a: na }).replace(/^\/results/, "")); } catch { /* the address stays */ }
    const hit = cache[key(nb, ng, na)];
    if (!hit || !hit.board || stale(hit.at)) {
      if (hit && !hit.board) setCache((c) => { const x = { ...c }; delete x[key(nb, ng, na)]; return x; });
      void load(nb, ng, na);
    }
  };
  const retry = () => { setCache((c) => { const x = { ...c }; delete x[key(b, g, a)]; return x; }); void load(b, g, a); };

  // Find a rider on this board: two letters or more, asked 300 ms after the typing stops; its matches take the list's place
  const want = boardQuery(q);
  const wantKey = want ? `${key(b, g, a)}:${want}` : "";
  useEffect(() => {
    if (!want) return;
    const ctl = new AbortController();
    const t = window.setTimeout(async () => {
      let rows: BoardRow[] | null = null, lost = false;
      try {
        const r = await fetch(boardUrl(b, g, a, want), { credentials: "same-origin", cache: "no-store", signal: ctl.signal });
        const j = (await r.json().catch(() => null)) as { ok?: boolean; board?: unknown; error?: unknown } | null;
        if (signin(r, j)) return;
        rows = j?.ok ? readBoard({ ok: true, ...(j.board as object) })?.hits ?? [] : null;
      } catch (e) { if (ctl.signal.aborted) return; rows = null; lost = lostSignal(e); }
      setFound({ k: `${key(b, g, a)}:${want}`, rows, lost });
    }, 300);
    return () => { window.clearTimeout(t); ctl.abort(); };
  }, [want, b, g, a]);

  const hit = cache[key(b, g, a)];
  const cur = hit?.board ?? null;
  const me = cur?.me ?? null;
  const unit = cur?.unit ?? (isKmBoard(b) ? "km" : b === "streak" ? "sat" : "rides");
  const fw = { km: w.km, mi: w.mi, ride1: rw.ride1, rides: rw.rides, sat1: rw.sat1, sats: rw.sats };
  const fig = (v: number) => figureText(unit, v, fw);
  const km = (v: number) => figureText("km", v, fw);
  const boardName = (x: Board) => (isKmBoard(x) ? w[x] : rw[x]);
  const fullName = (x: Board) => (x === "month" ? w.monthP : x === "lifetime" ? w.lifetimeP : x === "year" ? w.yearP : boardName(x));
  // whose list it is, in words: the gender and the age are behind Filters
  const sub = [g === "all" ? "" : g === "female" ? w.women : w.men, a ? rw[a] : ""].filter(Boolean).join(" · ");
  const moved = (g === own ? 0 : 1) + (a ? 1 : 0);
  const mv = { up: rw.upA, down: rw.downA };
  const arrows = !a && g !== "all";
  const gpxOn = mine?.gpx === true; // a GPX file is offered once the database reads one
  const medal = b === "longest" ? mine?.medal ?? null : null;
  const next = me ? nextLine(unit, me, [...(cur?.rows ?? []), ...(cur?.near ?? [])], rw) : null;
  const gName = g === "all" ? w.all : g === "female" ? w.women : w.men;

  async function withdraw(c: Claim) {
    if (wdBusy.current) return; // a second tap while the first is on its way
    wdBusy.current = true; setWd(c.id); setSaidMine("");
    try {
      const r = await fetch("/api/account/distances", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "withdraw", id: c.id }) });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (signin(r, j)) return;
      // a refusal or a server that failed is said (the claim stays Waiting), and the list is read again: a claim staff
      // decided meanwhile shows its new state. "gone": it is no longer waiting (withdrawn already), which the list shows
      setSaidMine(j?.ok === true || j?.error === "gone" ? "" : w.eNet);
      await loadMine();
    } catch (e) { setSaidMine(netSay(w.eNet, e)); }
    finally { wdBusy.current = false; setWd(null); }
  }
  const share = () => {
    if (!me || me.r == null || me.v == null) return;
    setShr((o) => ({ n: (o?.n ?? 0) + 1, sub: boardSubject(b, g, me.r as number, me.v as number, medal, { ...w, ...rw }) }));
  };

  // ── Add a distance ──
  const openForm = () => {
    setForm({ kind: "ride", km: "", d: today(), from: "", note: "", proof: null, busy: false, err: "" });
    requestAnimationFrame(() => { dlg.current?.showModal(); document.getElementById("lb-c-km")?.focus(); });
  };
  const set = (p: Partial<Form>) => setForm((f) => f && !f.busy ? { ...f, ...p } : f);
  const file = async (el: HTMLInputElement) => {
    const f = el.files?.[0];
    el.value = "";
    if (!f) return;
    if (gpxOn && isGpx(f)) { // a recorded ride: its distance and day fill the form
      const r = await readGpxProof(f);
      setForm((x) => x && (r ? { ...x, kind: "ride", km: kmNum(r.km), d: gpxDay(r.day, today()) ?? x.d, proof: r.proof, err: "" } : { ...x, err: w.eGpx }));
      return;
    }
    const p = await readProof(f);
    setForm((x) => x && (p ? { ...x, proof: p, err: "" } : { ...x, err: w.eProof }));
  };
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const f = form;
    if (!f || f.busy) return;
    const bad = claimProblem({ kind: f.kind, km: f.km, d: f.d, from: f.from, proof: f.proof?.url ?? null }, today());
    if (bad) { setForm({ ...f, err: w[bad] }); return; }
    setForm({ ...f, busy: true, err: "" });
    let res: { ok?: boolean; error?: string } = {};
    try {
      const r = await fetch("/api/account/distances", {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "claim", kind: f.kind, km: Math.round(readKm(f.km) * 10) / 10, date: f.d, from: f.kind === "total" ? f.from : null, note: f.note.trim() || null, proof: f.proof?.url, proofName: f.proof?.name ?? null }),
      });
      res = await r.json().catch(() => ({}));
      if (signin(r, res)) return;
    } catch (e) { res = { error: netCode(e) }; } // said below
    if (res.ok) {
      dlg.current?.close();
      setSaid(w.cSent);
      void loadMine();
      return;
    }
    const err = netSay(w[refusalWord(res.error, f.proof?.kind === "gpx")], res.error);
    if (dlg.current?.open) setForm((x) => x && { ...x, busy: false, err });
    else setSaid(err); // the pop-up was closed while it sent: the refusal is said under the card
  }

  const status = (x: Claim) => (x.source === "staff" ? w.stStaff : x.status === "approved" ? w.stOk : x.status === "declined" ? w.stNo : w.stWait);
  const when = (x: Claim) => (!x.d ? w.noDate : x.kind === "total" && x.from ? `${shareDay(x.from, locale)}${spanDash(locale)}${shareDay(x.d, locale)}` : shareDay(x.d, locale));
  const pills = <T extends string | null>(list: [T, string][], on: T, go: (v: T) => void, label: string, cls = "") => (
    <div className={`lb-sw${cls}`} role="group" aria-label={label}>
      {list.map(([v, t]) => <button key={v ?? "-"} type="button" className={`lb-sb${v === on ? " active" : ""}`} aria-pressed={v === on} onClick={() => go(v)}>{t}</button>)}
    </div>
  );
  const row = (r: BoardRow, i: number) => (
    <li key={`${r.r}-${i}`} className={`lb-row${r.mine ? " mine" : ""}`}>
      <span className="lb-r" dir="ltr">{r.r}</span>
      <span className="lb-md">{r.medal && <Medal icon={BOARD_MEDAL[r.medal][0]} color={BOARD_MEDAL[r.medal][1]} className="lb-medal" />}</span>
      <span className="lb-nm"><bdi>{r.name || w.member}</bdi>{r.mine && <span className="lb-you">{w.you}</span>}</span>
      <span className="lb-end">{arrows && <Move r={r.r} pr={r.pr} label={mv} />}<span className="lb-km" dir="ltr">{fig(r.v)}</span></span>
    </li>
  );
  const listLabel = `${fullName(b)} · ${gName}${a ? ` · ${rw[a]}` : ""}`;
  const top = cur ? boardTop(cur.rows) : { podium: [], rest: [] };
  const hits = want && found?.k === wantKey ? found.rows : undefined;

  return (
    <div className="lb">
      <div className="lb-filters">
        <div className="lb-top">
          <button ref={boardBtn} type="button" className="lb-bbtn" aria-haspopup="dialog" onClick={() => boards.current?.showModal()}>
            <span>{fullName(b)}</span>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
          </button>
          <button type="button" className="lb-fbtn" aria-expanded={filt} aria-controls="lb-fm" onClick={() => setFilt((v) => !v)}>
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
            <span>{tw.filters}</span>{moved > 0 && <span className="lb-fn" dir="ltr">{moved}</span>}
          </button>
        </div>
        <div id="lb-fm" className="lb-fm" hidden={!filt}>
          {pills<BoardGender>([["all", w.all], ["female", w.women], ["male", w.men]], g, (v) => pick(b, v, a), `${w.all} / ${w.women} / ${w.men}`)}
          {pills<BoardAge | null>([[null, rw.allAges], ...AGES.map((x) => [x, rw[x]] as [BoardAge, string])], a, (v) => pick(b, g, v), rw.ageLabel, " lb-wrap lb-ages")}
        </div>
      </div>
      {sub && <p className="lb-sub">{sub}</p>}
      <dialog ref={boards} className="lb-boards" aria-labelledby="lb-boards-t" onClose={() => boardBtn.current?.focus({ preventScroll: true })}
        onClick={(e) => { if (onBackdrop(e)) boards.current?.close(); }}>
        <div className="lb-boards-in">
          <div className="lb-boards-h">
            <h2 id="lb-boards-t">{w.title}</h2>
            <button type="button" className="lb-x" aria-label={tw.close} onClick={() => boards.current?.close()}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
          {BOARD_GROUPS.map((grp) => (
            <div key={grp.g} className="lb-grp" role="group" aria-labelledby={`lb-gl-${grp.g}`}>
              <span className="lb-gl" id={`lb-gl-${grp.g}`}>{grp.g === "dist" ? rw.gDist : grp.g === "rides" ? rw.gRides : rw.gStreak}</span>
              {grp.boards.map((x) => (
                <button key={x} type="button" className={`lb-bo${x === b ? " active" : ""}`} aria-pressed={x === b} autoFocus={x === b} onClick={() => { boards.current?.close(); pick(x, g, a); }}>
                  <span>{boardName(x)}</span>{x === b && <TickIcon size={18} />}
                </button>
              ))}
            </div>
          ))}
        </div>
      </dialog>

      {/* your place, pinned */}
      {me && (
        <section className={`lb-me${me.r != null ? " on" : ""}`} aria-labelledby="lb-me-h">
          <h2 id="lb-me-h" className="lb-me-h">{rw.yourPlace}</h2>
          {me.r != null && me.v != null ? (
            <>
              <div className="lb-me-top">
                <div className="lb-me-place">
                  <span className="lb-me-r" dir="ltr">#{me.r}</span>
                  {medal && <Medal icon={BOARD_MEDAL[medal][0]} color={BOARD_MEDAL[medal][1]} className="lb-medal" />}
                  {arrows && <Move r={me.r} pr={me.pr} label={mv} />}
                </div>
                <div className="lb-me-km" dir="ltr">{fig(me.v)}</div>
              </div>
              {next && <p className="lb-next">{next}</p>}
            </>
          ) : (
            <p className="lb-note">{!me.member ? w.onlyMembers : unit === "km" ? rw.offKm : unit === "rides" ? rw.offRides : rw.offSat}</p>
          )}
          {(me.r != null || isKmBoard(b)) && (
            <div className="lb-acts">
              {me.r != null && <button type="button" ref={shareBtn} className="lb-go" onClick={share}><ShareIc /><span>{sw.share}</span></button>}
              {isKmBoard(b) && <button type="button" ref={addBtn} className="lb-add" onClick={openForm}><Plus /><span>{w.add}</span></button>}
            </div>
          )}
          <p className="lb-said" aria-live="polite">{said}</p>
        </section>
      )}

      {!hit ? <div className="lb-wait" role="status" aria-label={w.title} />
        : !cur ? (
          <div className="lb-err" role="alert"><span>{netSay(w.loadErr, hit?.lost ? "offline" : "")}</span><button type="button" className="lb-add" onClick={retry}>{w.retry}</button></div>
        ) : (
          <>
            <label className="lb-find">
              <SearchIcon size={18} />
              <span className="lb-sr">{rw.find}</span>
              <input dir="auto" type="search" value={q} placeholder={rw.find} maxLength={60} autoComplete="off" onChange={(e) => setQ(e.target.value)} />
              {q && <button type="button" className="lb-x" aria-label={rw.clear} onClick={() => setQ("")}>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>}
            </label>
            {want ? (
              hits === undefined ? <div className="lb-wait sm" role="status" aria-label={rw.find} />
                : hits === null ? <div className="lb-err" role="alert"><span>{netSay(w.loadErr, found?.lost ? "offline" : "")}</span></div>
                : hits.length === 0 ? <EmptyState role="status">{rw.noHit}</EmptyState>
                : <ol className="lb-list" aria-label={`${rw.find}: ${listLabel}`}>{hits.map(row)}</ol>
            ) : cur.rows.length === 0 ? (
              <EmptyState next={emptyNext}>{rw.empty}</EmptyState>
            ) : (
              <>
                {top.podium.length > 0 && (
                  <ol className="lb-pod" aria-label={`${listLabel} · 1–3`}>
                    {top.podium.map((r, i) => (
                      <li key={`${r.r}-${i}`} className={`lb-step at-${i + 1} p${r.r}${r.mine ? " mine" : ""}`}>
                        <span className="lb-disc" dir="ltr">{r.r}</span>
                        <bdi className="lb-pn">{r.name || w.member}</bdi>
                        {r.mine && <span className="lb-you">{w.you}</span>}
                        <span className="lb-pv" dir="ltr">{fig(r.v)}</span>
                        {arrows && <Move r={r.r} pr={r.pr} label={mv} />}
                      </li>
                    ))}
                  </ol>
                )}
                {top.rest.length > 0 && <ol className="lb-list" aria-label={`${listLabel} · ${rw.topT}`}>{top.rest.map(row)}</ol>}
                {cur.near.length > 0 && (
                  <section className="lb-near" aria-labelledby="lb-near-h">
                    <h2 id="lb-near-h" className="lb-div"><span>{rw.around}</span></h2>
                    <ol className="lb-list">{cur.near.map(row)}</ol>
                  </section>
                )}
              </>
            )}
          </>
        )}

      {mine && mine.claims.length > 0 && (
        <section className="lb-mine" aria-labelledby="lb-mine-h">
          <h2 id="lb-mine-h" className="lb-h">{w.mine}</h2>
          <ul className="lb-cl">
            {mine.claims.map((x) => (
              <li key={x.id} className={`lb-ci st-${x.source === "staff" ? "staff" : x.status}`}>
                <div className="lb-ci-t"><b dir="ltr">{km(x.km)}</b> <span>{x.kind === "total" ? w.kTotal : w.kRide}</span></div>
                <div className="lb-ci-d">{when(x)}</div>
                <div className="lb-ci-s">
                  <span className="lb-pill">{status(x)}</span>
                  {x.reply && <bdi className="lb-reply">{x.reply}</bdi>}
                  {x.status === "pending" && x.source === "claim" && <button type="button" className="lb-tb" disabled={wd === x.id} onClick={() => void withdraw(x)}>{w.withdraw}</button>}
                </div>
              </li>
            ))}
          </ul>
          <p className="lb-said" aria-live="polite">{saidMine || (me ? "" : said)}</p>
        </section>
      )}

      {(
        <dialog ref={dlg} className="bdr-dlg" aria-labelledby="lb-c-title"
          onClose={() => { setForm(null); addBtn.current?.focus({ preventScroll: true }); }}
          onCancel={(e) => { if (form?.busy) e.preventDefault(); }}
          onClick={(e) => { if (onBackdrop(e) && !form?.busy) dlg.current?.close(); }}>
          {form && (
            <form className="bdr-in" onSubmit={send} noValidate>
              <p id="lb-c-title" className="bdr-title">{w.add}</p>
              <div className="lb-sw lb-kinds" role="group" aria-labelledby="lb-c-title">
                {([["ride", w.kRide], ["total", w.kTotal]] as const).map(([v, t]) => (
                  <button key={v} type="button" className={`lb-sb${form.kind === v ? " active" : ""}`} aria-pressed={form.kind === v} disabled={form.busy} onClick={() => set({ kind: v, err: "" })}>{t}</button>
                ))}
              </div>
              <label className="bdr-f">{w.cKm}
                <input id="lb-c-km" type="text" inputMode="decimal" maxLength={8} dir="ltr" value={form.km} disabled={form.busy} onChange={(e) => set({ km: e.target.value })} />
              </label>
              {form.kind === "total" ? (
                <div className="lb-dates">
                  <label className="bdr-f">{w.cFrom}<input type="date" max={today()} value={form.from} disabled={form.busy} onChange={(e) => set({ from: e.target.value })} /></label>
                  <label className="bdr-f">{w.cTo}<input type="date" max={today()} value={form.d} disabled={form.busy} onChange={(e) => set({ d: e.target.value })} /></label>
                </div>
              ) : (
                <label className="bdr-f">{w.cDay}<input type="date" max={today()} value={form.d} disabled={form.busy} onChange={(e) => set({ d: e.target.value })} /></label>
              )}
              <div className="bdr-f">
                <span id="lb-c-proof">{gpxOn ? w.cProofG : w.cProof}</span>
                {form.proof && (
                  <div className="bdr-file">
                    {form.proof.kind === "image" ? <img className="bdr-thumb" src={form.proof.url} alt="" /> : <span className="bdr-doc"><Doc /></span>}
                    <bdi className="bdr-fname">{form.proof.name}</bdi>
                  </div>
                )}
                <label className="bdr-up">
                  <input type="file" accept={`image/*,application/pdf,.pdf${gpxOn ? ",.gpx,application/gpx+xml" : ""}`} className="bdr-file-in" aria-labelledby="lb-c-proof" disabled={form.busy} onChange={(e) => void file(e.currentTarget)} />
                  <Plus />{form.proof ? w.cChange : w.cPick}
                </label>
              </div>
              <label className="bdr-f">{w.cNote}
                <textarea dir="auto" placeholder=" " rows={2} maxLength={300} value={form.note} disabled={form.busy} onChange={(e) => set({ note: e.target.value })} />
              </label>
              {form.err && <p className="bdr-err" role="alert">{form.err}</p>}
              <div className="bdr-act">
                <button type="button" className="bdr-cancel" disabled={form.busy} onClick={() => dlg.current?.close()}>{w.cancel}</button>
                <button type="submit" className="bdr-send" disabled={form.busy} aria-busy={form.busy || undefined}>{w.cSend}</button>
              </div>
            </form>
          )}
        </dialog>
      )}
      {shr && <ShareImage key={shr.n} sub={shr.sub} first={first} locale={locale} onDone={() => { setShr(null); shareBtn.current?.focus({ preventScroll: true }); }} />}
    </div>
  );
}
