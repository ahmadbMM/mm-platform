"use client";

import { Fragment, memo, useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import {
  ageGroups, behindAgeFirst, behindFirst, certUrl, clockText, contestName, contestStats, lapCountText, lapLines, lapsText, legKeys, legShares, searchRows, strongestLeg,
  CHIP_SORT, ageRank, countryList, countryOf, rowClock, sortTime, mayClaim, readClaim, topPercent, viewRows, vsAverage, contestTab, groupContest, groupName, isFinisher, podiumSteps, raceGroups, teamCount, countryName, type ClaimError, type ResultLink,
  type BoardView, type ContestStats, type RaceContest, type RaceDetail, type RaceGender, type RaceRow, type ShownRow,
} from "@/lib/results";
import { OutIcon, SearchIcon } from "./ResultView";
import { T, legName, type ResultsWords } from "./Results.text";

// A post's results board (the user, 2026-12-06, KAUST Triathlon: "best UI to show and display the results and allow
// people to search by name and by bib number"; lib/results.ts readDetail): /results?id=N for a post with the race's whole
// results, below the post itself. From the top: the signed-in rider's own result (Your result: the rows whose name has the
// account's words, found on the server - page.tsx), the search (a name's word starts or a bib, in every contest at once,
// each hit labelled with its contest), the contests as tabs, the gender and age-group filters (individual contests only)
// and the sort (Finish or a leg), the count, the podium (the view's first three) and every finisher. A finisher's row
// opens to the share of time on each leg, the legs' times, paces and places, the ranks, the gap to the winner and the
// organiser's own page. The rows are memoised, so typing re-draws only the list; the names are <bdi> and the times
// left-to-right in an Arabic page.
// The fuller board (the user, 2026-12-06: "include all the details you can in the results page ... legs timings and
// everything"; the booking app's rider-results.js _rsbStatsHtml, _rsbList, _rsbRowHtml, _rsbDetail): the contest in numbers
// over the filters (finishers, the fastest, the average finish, each leg's fastest); on a wide screen the list is a table
// with every leg's time, the finish and the gap to the winner in columns, the sorted one marked; an opened finisher shows
// the ranks with the gap to the age group's first, Top N% and the finish against the average, each leg against the
// field's average with its places, the strongest leg, and the organiser's certificate.
// Results linked to the account (the user, 2026-12-06: "add a way to link each account with he's/she's ranking and record
// from the list ..."; rentals 20261207003000; the booking app's _rsbYouRow, _rsbClaim, _rsbClaimHtml): for a signed-in
// rider Your result is their own rows on the post (result_get's `mine`: staff linked them, or they asked and wait), a
// relay's with the legs that are theirs; rows of the account's name they may ask for are under "Is this you?" (found on the
// server: page.tsx), and every opened row they may ask for has "This is me" (a relay's after its legs are picked), which
// goes to staff through /api/account/results/links. A database without links: Your result is the rows of the account's
// name, as before, and nothing is asked. ?row= opens the post on a row (My results, the linked pop-up).
// Groups and doubles (the user, 2026-12-07, Victory Lap by Fitness Empire: publish its results "in the best way possible";
// the booking app's _rsbTabsHtml, _rsbGrp, _rsbWith): when every contest names its group (the race) the groups are pills
// over the tabs, and the tabs are the chosen group's contests by their short names (the divisions); another group opens on
// the same division. A doubles contest (pair) counts teams (the card, the count, the ranks' "1/13"), stands a team on each
// step of the podium (three teams or more), and says "with {partner}" on each row and, opened, the team's label too. A row
// that did not finish (DNF, DSQ) is listed last with a dash and is not counted. The gender filter and "N women · N men"
// show only where both raced.
// A run's timing sections (the user, 2026-12-07, Masafat's 10K-JED; the booking app's _rsbLegName, _rsbDetail): the legs
// s1..s8 are named "Split 1" ... wherever a leg is named and coloured apart; an opened finisher has a second row of facts
// after the summary; a race ranked by its chip time gives a row's gun time (gt): its finish is then said as Chip time.
// A run's own details (the user, 2026-12-07, on the Def'e 5K: "extract all possible results and details and info you can";
// the booking app's rider-results.js, rentals migration 20261207210000; lib/results.ts): a contest whose rows have a chip
// time gets a Chip time column and a sort by it, and its finish is then named Gun time; a pace gets a Pace column; more
// than one country a Nationalities number and a nationality filter (the places are then 1, 2, 3 ... among that country's);
// a row names its country under the name, and opened it lists the gun and chip time, the pace, the time of day it started
// and finished (the contest's gun time of day) and the nationality, in the running race's one list of facts: the gun time
// and the nationality are said once, whichever fields carry them (a row's country is its nat, else its c).
// A lap race (2026-12-08, a cycling criterium; the booking app's rider-results.js, rentals migration 20261208210000;
// lib/results.ts): a contest whose rows have their laps (lc) gets a Laps column after the Pace, and an opened row says
// its laps ("5 of 7" when the contest has its own) before the pace; a lapped rider (a DNF) lists after one with more laps.
// A post without any of these is drawn as before.

/** Each leg's colour on the bar: swim blue, bike the brand's green, run orange; a race's other legs the rest. */
const LEG_COLOURS: Record<string, string> = {
  swim: "#1f6fb2", bike: "#077a4b", run: "#d9822b",
  // a run's timing sections, as the booking app colours them
  s1: "#2f6fd6", s2: "#1f9a5a", s3: "#e07a26", s4: "#8b5cf6", s5: "#0e959a", s6: "#c2410c", s7: "#be185d", s8: "#64748b",
};
const MORE_COLOURS = ["#7b4fb5", "#b8453a", "#3c8c8c", "#8a7a2b", "#57605a"];
const legColour = (k: string, all: string[]) => LEG_COLOURS[k] ?? MORE_COLOURS[Math.max(0, all.filter((x) => !LEG_COLOURS[x]).indexOf(k)) % MORE_COLOURS.length];
const countText = (n: number, w: ResultsWords) => (n === 1 ? w.finisher1 : w.finishers(n));
const sortName = (k: string, w: ResultsWords, chip: boolean) => (k === "finish" ? (chip ? w.gun : w.finish) : k === CHIP_SORT ? w.chip : legName(k, w));
/** A doubles partner, said beside the athlete ("with Olivia Sutton"). */
const withText = (row: RaceRow, w: ResultsWords) => (row.w ? w.withP(row.w) : "");

const ChevronIcon = () => (
  <svg className="rs-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
);

type Props = {
  detail: RaceDetail; rid: number;
  /** the viewer's links on the post: null for a signed-out visitor, or a database without links */
  links?: ResultLink[] | null;
  /** rows of the account's name the viewer may ask for ("Is this you?"), by number */
  ask?: number[];
  /** a database without links: the rows of the account's name, Your result as before */
  legacyMine?: number[];
  /** a row's id to open the board on (?row=) */
  want?: string | null;
};
/** A note under a row's "This is me": what the ask came to. */
type Note = { i: number; bad: boolean; msg: string };
const CLAIM_ERR: Record<ClaimError, keyof ResultsWords> = { taken: "eTaken", declined: "eDeclined", limit: "eLimit", legs: "eLegs", gone: "gone", members: "gone", signin: "errLoad", generic: "errLoad" };

export default function ResultsBoard({ detail, rid, links: links0 = null, ask = [], legacyMine = [], want = null }: Props) {
  const w = useLocalize(T);
  const locale = useTxLocale();
  const uid = useId();
  const wantRow = want ? detail.rows.find((r) => r.id === want) : undefined;
  const [k, setK] = useState(wantRow?.k ?? detail.contests[0]?.k ?? "");
  const [g, setG] = useState<RaceGender>("");
  const [ag, setAg] = useState("");
  const [nat, setNat] = useState("");
  const [sort, setSort] = useState("finish");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set(wantRow ? [wantRow.i] : []));
  const [links, setLinks] = useState<ResultLink[] | null>(links0);
  const [note, setNote] = useState<Note | null>(null);
  const [pick, setPick] = useState<{ i: number; legs: string[] } | null>(null);
  const claiming = useRef(false);
  const query = useDeferredValue(q.trim());

  const contests = useMemo(() => new Map(detail.contests.map((c) => [c.k, c])), [detail]);
  const stats = useMemo(() => contestStats(detail), [detail]);
  const contest = contests.get(k) ?? detail.contests[0];
  const ofContest = useMemo(() => detail.rows.filter((r) => r.k === contest.k), [detail, contest.k]);
  const groups = useMemo(() => ageGroups(ofContest), [ofContest]);
  const groupsOfG = useMemo(() => (g ? ageGroups(ofContest.filter((r) => r.g === g)) : groups), [ofContest, groups, g]);
  const legs = useMemo(() => legKeys(ofContest), [ofContest]);
  const allLegs = useMemo(() => legKeys(detail.rows), [detail]);
  // the gender filter only where both women and men finished
  const st = stats.get(contest.k);
  const genders = st?.g.F && st.g.M ? (["F", "M"] as const) : [];
  const filters = !contest.team && (genders.length > 0 || groups.length > 0);
  // the races in groups: the pills, and the chosen group's contests as the tabs
  const grps = useMemo(() => raceGroups(detail), [detail]);
  const tabs = useMemo(() => (grps.length ? detail.contests.filter((c) => c.grp === contest.grp) : detail.contests), [detail, grps, contest.grp]);
  const chip = !!st?.ct, paced = !!st?.p, lapped = !!st?.lc;
  const nats = useMemo(() => (contest.team ? [] : countryList(st, locale)), [contest.team, st, locale]);
  const natOn = nats.length > 1 && nats.some((x) => x.k === nat) ? nat : "";
  const sortBy = legs.includes(sort) || (sort === CHIP_SORT && chip) ? sort : "finish";
  const shown = useMemo<ShownRow[]>(() => {
    if (query) return searchRows(detail, query).map((row) => ({ row, place: row.r }));
    const v: BoardView = { k: contest.k, g, ag, nat: natOn, sort: sortBy };
    return viewRows(detail, v);
  }, [detail, query, contest.k, g, ag, natOn, sortBy]);
  // a doubles race counts its teams and stands a team on each step (partners share a place)
  const asTeams = contest.pair && !query && sortBy === "finish";
  const podium = useMemo(() => (query ? [] : podiumSteps(shown, asTeams)), [query, shown, asTeams]);
  const count = useMemo(() => {
    if (query) return shown.length;
    const ranked = shown.filter((x) => isFinisher(x.row)).map((x) => x.row);
    return asTeams ? teamCount(ranked) : ranked.length;
  }, [query, shown, asTeams]);
  // Your result: the viewer's links (or, without links, the rows of their name); Is this you?: the rows they may still ask for
  const mineRows = useMemo(() => (links
    ? links.map((m) => ({ r: detail.rows.find((x) => x.id === m.row), m })).filter((x): x is { r: RaceRow; m: ResultLink } => !!x.r)
    : legacyMine.map((i) => ({ r: detail.rows[i], m: null })).filter((x): x is { r: RaceRow; m: null } => !!x.r)), [detail, links, legacyMine]);
  const askList = useMemo(() => (links ? ask.map((i) => detail.rows[i]).filter((r): r is RaceRow => !!r && mayClaim(detail, links, r)) : []), [detail, links, ask]);

  const toggle = useCallback((i: number) => setOpen((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; }), []);
  const pickContest = (to: string) => { setK(to); setG(""); setAg(""); setNat(""); setQ(""); };
  /** Another group: the same division there when it has one, else the group's first contest; nothing filtered or open. */
  const pickGroup = (grp: string) => {
    const to = grp === contest.grp ? undefined : groupContest(detail, grp, contest);
    if (!to) return;
    pickContest(to.k); setSort("finish"); setOpen(new Set());
  };
  const goTo = useRef<number | null>(wantRow ? wantRow.i : null);
  /** Your result: its contest, unfiltered by finish, the row open and in sight. */
  const openMine = (r: RaceRow) => {
    setQ(""); setK(r.k); setG(""); setAg(""); setNat(""); setSort("finish");
    setOpen((s) => new Set(s).add(r.i));
    goTo.current = r.i;
  };
  // the row Your result opened, in sight and in focus once the list shows it (the search clears a moment later: deferred)
  useEffect(() => {
    const el = goTo.current === null ? null : document.getElementById(`${uid}r${goTo.current}`);
    if (!el) return;
    goTo.current = null;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.focus({ preventScroll: true });
  }, [shown, open, uid]);

  /** "This is me": the ask goes to staff; a relay's row needs its legs picked in the opened row first. */
  const claim = useCallback(async (r: RaceRow) => {
    if (!links || claiming.current || !r.id) return;
    const c = contests.get(r.k);
    const legs = c?.team ? (pick && pick.i === r.i ? pick.legs : []) : [];
    setOpen((s) => new Set(s).add(r.i));
    if (c?.team && !legs.length) { setNote({ i: r.i, bad: true, msg: w.eLegs }); return; }
    claiming.current = true;
    let a: ReturnType<typeof readClaim>;
    try {
      const res = await fetch("/api/account/results/links", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ do: "claim", rid, row: r.id, legs }) });
      a = readClaim(await res.json().catch(() => null));
    } catch { a = { ok: false, error: "generic" }; }
    claiming.current = false;
    if (a.ok) {
      const done = a;
      setLinks((L) => (L && !L.some((m) => m.row === r.id) ? [...L, { link: done.link, row: r.id, legs, status: done.status }] : L));
      setPick(null);
      setNote({ i: r.i, bad: false, msg: a.status === "linked" ? w.onAcc : w.claimSent });
    } else {
      setNote({ i: r.i, bad: true, msg: w[CLAIM_ERR[a.error]] as string });
    }
  }, [links, contests, pick, rid, w]);
  const pickLeg = useCallback((i: number, leg: string) => {
    setNote(null);
    setPick((p) => { const cur = p && p.i === i ? p.legs : []; return { i, legs: cur.includes(leg) ? cur.filter((x) => x !== leg) : [...cur, leg] }; });
  }, []);
  const claimUi: ClaimUi | null = useMemo(() => (links ? { detail, links, note, pick, claim, pickLeg } : null), [detail, links, note, pick, claim, pickLeg]);

  // the contests as a tab list is worked: one stop for Tab, the arrow keys (mirrored right to left), Home and End
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = tabs.length, at = tabs.indexOf(contest);
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const step = e.key === "ArrowRight" ? (rtl ? -1 : 1) : e.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0;
    const to = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : step ? (at + step + n) % n : -1;
    if (to < 0) return;
    e.preventDefault();
    pickContest(tabs[to].k);
    e.currentTarget.querySelectorAll<HTMLElement>("[role=tab]")[to]?.focus();
  };

  return (
    <section className="rs-board" aria-labelledby={`${uid}h`}>
      <h2 id={`${uid}h`} className="rs-vh">{w.title}</h2>
      {mineRows.length > 0 && (
        <section className="rs-mine-list" aria-label={w.yours}>
          <p className="rs-you-k">{w.yours}</p>
          {mineRows.map(({ r, m }) => <YouRow key={r.i} r={r} m={m} c={contests.get(r.k)} w={w} locale={locale} onOpen={() => openMine(r)} />)}
        </section>
      )}
      {askList.length > 0 && (
        <section className="rs-mine-list rs-ask" aria-label={w.isYou}>
          <p className="rs-you-k">{w.isYou}</p>
          {askList.slice(0, 3).map((r) => (
            <div key={r.i} className="rs-ask-w">
              <YouRow r={r} m={null} c={contests.get(r.k)} w={w} locale={locale} onOpen={() => openMine(r)} plain />
              <button type="button" className="rs-claim rs-claim-p" onClick={() => { openMine(r); void claim(r); }}>{w.thisMe}</button>
            </div>
          ))}
        </section>
      )}

      <div className="rs-search">
        <label htmlFor={`${uid}q`} className="rs-vh">{w.search}</label>
        <SearchIcon />
        <input id={`${uid}q`} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={w.search}
          autoComplete="off" spellCheck={false} enterKeyHint="search" maxLength={60} />
      </div>

      {grps.length > 0 && (
        <div className="rs-grps" role="group">
          {grps.map((x) => {
            const c = detail.contests.find((y) => y.grp === x);
            return c ? <button key={x} type="button" aria-pressed={contest.grp === x} onClick={() => pickGroup(x)}><bdi>{groupName(c, locale)}</bdi></button> : null;
          })}
        </div>
      )}
      {detail.contests.length > 1 && (
        <div className="rs-tabs" role="tablist" aria-label={w.contests} onKeyDown={onTabKey}>
          {tabs.map((c) => (
            <button key={c.k} id={`${uid}t${c.k}`} type="button" role="tab" aria-selected={!query && c.k === contest.k}
              aria-controls={`${uid}p`} tabIndex={c.k === contest.k ? 0 : -1} onClick={() => pickContest(c.k)}>
              {contestTab(c, locale, grps.length > 0)}
            </button>
          ))}
        </div>
      )}

      <div id={`${uid}p`} role={detail.contests.length > 1 ? "tabpanel" : undefined}
        aria-labelledby={detail.contests.length > 1 ? `${uid}t${contest.k}` : undefined}>
        {!query && <Numbers contest={contest} st={st} w={w} />}
        {!query && (filters || legs.length > 0 || chip || nats.length > 1) && (
          <div className="rs-filters">
            {filters && genders.length > 0 && (
              <div className="rs-seg" role="group" aria-label={w.gender}>
                {([["", w.allG], ["F", w.women], ["M", w.men]] as const).map(([x, label]) => (
                  <button key={x || "all"} type="button" aria-pressed={g === x} onClick={() => { setG(x); if (x && ag && !ofContest.some((r) => r.ag === ag && r.g === x)) setAg(""); }}>{label}</button>
                ))}
              </div>
            )}
            {filters && groups.length > 0 && (
              <label className="rs-sel">
                <span className="rs-vh">{w.ageGroup}</span>
                <select value={ag} onChange={(e) => setAg(e.target.value)}>
                  <option value="">{w.allAg}</option>
                  {groupsOfG.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              </label>
            )}
            {nats.length > 1 && (
              <label className="rs-sel rs-nat">
                <span className="rs-vh">{w.nat}</span>
                <select value={natOn} onChange={(e) => setNat(e.target.value)}>
                  <option value="">{w.allNat}</option>
                  {nats.map((x) => <option key={x.k} value={x.k}>{`${x.name} (${x.n})`}</option>)}
                </select>
              </label>
            )}
            {(legs.length > 0 || chip) && (
              <div className="rs-seg rs-sort" role="group" aria-label={w.sortBy}>
                {["finish", ...legs, ...(chip ? [CHIP_SORT] : [])].map((x) => (
                  <button key={x} type="button" aria-pressed={sortBy === x} onClick={() => setSort(x)}>{sortName(x, w, chip)}</button>
                ))}
              </div>
            )}
          </div>
        )}

        <p className="rs-count" aria-live="polite">{shown.length === 0 && query ? w.noMatch : asTeams ? w.teamsN(count) : countText(count, w)}</p>

        {podium.length > 0 && (
          <ol className="rs-podium" aria-label={w.podium}>
            {podium.map((step, i) => {
              const { row, place } = step[0];
              return (
                <li key={row.i} className={`rs-pod rs-pod-${i + 1}`}>
                  <span className="rs-pod-place" dir="ltr">{place ?? i + 1}</span>
                  <strong>{step.map((x, n) => <Fragment key={x.row.i}>{n ? " & " : ""}<bdi>{x.row.n}</bdi></Fragment>)}</strong>
                  <bdi className="rs-time" dir="ltr">{sortBy === "finish" ? row.t : sortTime(row, sortBy)}</bdi>
                </li>
              );
            })}
          </ol>
        )}

        {shown.length > 0 && (
          <div className={`rs-table${query ? "" : " rs-wide"}`} style={query ? undefined : ({ "--rs-cols": `44px minmax(0,1fr) ${legs.map(() => "84px").join(" ")}${chip ? " 84px" : ""}${paced ? " 104px" : ""}${lapped ? " 56px" : ""} 92px 84px 16px` } as CSSProperties)}>
            {!query && (
              <div className="rs-hrow" aria-hidden="true">
                <span>{w.place}</span><span>{contest.team ? w.team : w.name}</span>
                {legs.map((x) => <span key={x} className={`rs-c${sortBy === x ? " rs-c-on" : ""}`}>{legName(x, w)}</span>)}
                {chip && <span className={`rs-c${sortBy === CHIP_SORT ? " rs-c-on" : ""}`}>{w.chip}</span>}
                {paced && <span className="rs-c">{w.pace}</span>}
                {lapped && <span className="rs-c">{w.lapsC}</span>}
                <span className={`rs-c${sortBy === "finish" ? " rs-c-on" : ""}`}>{chip ? w.gun : w.finish}</span><span className="rs-c">{w.behind}</span><span />
              </div>
            )}
            <List shown={shown} open={open} toggle={toggle} contests={contests} stats={stats} label={!!query}
              leg={query ? "finish" : sortBy} cols={query ? [] : legs} chip={!query && chip} paced={!query && paced} lapped={!query && lapped}
              allLegs={allLegs} w={w} locale={locale} uid={uid} claimUi={claimUi} />
          </div>
        )}
      </div>
    </section>
  );
}

type ListProps = {
  shown: ShownRow[]; open: ReadonlySet<number>; toggle: (i: number) => void; contests: Map<string, RaceContest>;
  stats: Map<string, ContestStats>; label: boolean; leg: string; cols: string[]; allLegs: string[]; w: ResultsWords; locale: string; uid: string;
  /** the table has a Chip time / a Pace / a Laps column (never in a search) */
  chip: boolean; paced: boolean; lapped: boolean;
  claimUi: ClaimUi | null;
};
const List = memo(function List(p: ListProps) {
  if (!p.shown.length) return null;
  return (
    <ul className="rs-rows">
      {p.shown.map(({ row, place }) => (
        <Row key={row.i} row={row} place={place} open={p.open.has(row.i)} toggle={p.toggle} contest={p.contests.get(row.k)}
          stats={p.stats.get(row.k)} label={p.label} leg={p.leg} cols={p.cols} chip={p.chip} paced={p.paced} lapped={p.lapped} allLegs={p.allLegs} w={p.w} locale={p.locale} uid={p.uid}
          claimUi={p.open.has(row.i) ? p.claimUi : null} />
      ))}
    </ul>
  );
});

type RowProps = {
  row: RaceRow; place: number | null; open: boolean; toggle: (i: number) => void; contest: RaceContest | undefined;
  stats: ContestStats | undefined; label: boolean; leg: string; cols: string[]; allLegs: string[]; w: ResultsWords; locale: string; uid: string;
  chip: boolean; paced: boolean; lapped: boolean;
  /** the viewer's links and the ask, for an opened row only (null: signed out, or closed) */
  claimUi: ClaimUi | null;
};
// A finisher's row: on a phone (and in a search) the place, the name, bib, age group, country and doubles partner, and one time - the
// sorted leg's (or the chip time) when the view is sorted by it, else the finish; in the wide table also each leg's time,
// a run's chip time and pace, a lap race's laps, the finish and the gap.
const Row = memo(function Row({ row, place, open, toggle, contest, stats, label, leg, cols, chip, paced, lapped, allLegs, w, locale, uid, claimUi }: RowProps) {
  const id = `${uid}r${row.i}`;
  const time = leg === "finish" ? row.t : sortTime(row, leg) || "—";
  const co = countryOf(row);
  const sub = [row.b && w.bib(row.b), row.ag || (contest?.team ? w.team : ""), co && countryName(co, locale), withText(row, w)].filter(Boolean).join(" · ");
  const gap = label ? "" : behindFirst(row, stats);
  return (
    <li className={`rs-row${open ? " open" : ""}`}>
      <button id={id} type="button" className={`rs-row-b${leg !== "finish" ? " rs-ls" : ""}`} aria-expanded={open} aria-controls={`${id}d`} onClick={() => toggle(row.i)}>
        <span className={`rs-place${place !== null && place <= 3 ? ` p${place}` : ""}`} dir="ltr">{place ?? "—"}</span>
        <span className="rs-row-tx">
          <strong><bdi>{row.n}</bdi></strong>
          <span className="rs-row-m">
            {sub && <bdi>{sub}</bdi>}
            {label && contest && <span className="rs-row-c">{contestName(contest, locale)}</span>}
          </span>
        </span>
        {cols.map((k) => (
          <span key={k} className={`rs-c rs-c-leg${leg === k ? " rs-c-on" : ""}`} dir="ltr">{row.legs.find((l) => l.k === k)?.time ?? ""}</span>
        ))}
        {chip && <span className={`rs-c rs-c-leg${leg === CHIP_SORT ? " rs-c-on" : ""}`} dir="ltr">{row.ct}</span>}
        {paced && <span className="rs-c rs-c-pace" dir="ltr">{row.p}</span>}
        {lapped && <span className="rs-c rs-c-lc" dir="ltr">{row.lc ?? ""}</span>}
        <bdi className={`rs-time rs-time-main${leg === "finish" ? " rs-c-on" : ""}`} dir="ltr">{time}</bdi>
        {leg !== "finish" && <span className="rs-c rs-c-fin" dir="ltr">{row.t}</span>}
        {!label && <span className="rs-c rs-c-gap" dir="ltr">{gap}</span>}
        <ChevronIcon />
      </button>
      {open && <RowDetail row={row} contest={contest} stats={stats} allLegs={allLegs} w={w} locale={locale} id={`${id}d`} claimUi={claimUi} />}
    </li>
  );
});

// A finisher opened: the ranks and gaps, Top N% and the finish against the average, the share of time on each leg, each
// leg's pace, time, places and gap to the field's average (the strongest marked), the certificate and the organiser's page.
function RowDetail({ row, contest, stats, allLegs, w, locale, id, claimUi }: { row: RaceRow; contest: RaceContest | undefined; stats: ContestStats | undefined; allLegs: string[]; w: ResultsWords; locale: string; id: string; claimUi: ClaimUi | null }) {
  const shares = legShares(row);
  const team = !!contest?.team;
  const gap = behindFirst(row, stats), gapAg = team ? "" : behindAgeFirst(row, stats);
  const nAg = row.ag ? stats?.ag[row.ag] ?? 0 : 0;
  const ranks: [string, string][] = [];
  if (row.r !== null) ranks.push([w.overall, stats ? `${row.r}/${stats.n}` : String(row.r)]);
  if (!team && row.g && row.gr !== null) ranks.push([w.gender, `${row.gr}/${stats?.g[row.g] ?? "?"}`]);
  const agRank = team ? "" : ageRank(row, stats);
  if (agRank) ranks.push([w.ageGroup, agRank]);
  if (gap) ranks.push([w.behind, gap]);
  if (gapAg) ranks.push([w.behindAg, gapAg]);
  const top = topPercent(row.r, stats?.n ?? 0);
  const dAvg = vsAverage(row.secs, stats?.avg ?? null, stats?.n ?? 0);
  const strong = strongestLeg(row);
  const cert = certUrl(contest, row);
  // a run's own, in the booking app's order: the gun and chip times (the finish is the gun time when the row has a chip
  // time of its own, ct; else the chip time when it has a gun time, gt), the organiser's pace, the start and finish on the
  // clock, the nationality (a word: not ltr); a lap race's laps before the pace
  const clock = rowClock(row, contest), co = countryOf(row);
  const facts: [string, string, boolean][] = [];
  if (row.ct) facts.push([w.gun, row.t, true], [w.chip, row.ct, true]);
  else if (row.gt) facts.push([w.chip, row.t, true], [w.gun, row.gt, true]);
  const lapsN = lapCountText(row, contest, w.lapsOf);
  if (lapsN) facts.push([w.lapsC, lapsN, !contest?.lc]); // "5 of 7" is a phrase in the page's language: not ltr
  if (row.p) facts.push([w.pace, row.p, true]);
  if (clock.start) facts.push([w.startAt, clock.start, true]);
  if (clock.finish) facts.push([w.finAt, clock.finish, true]);
  if (co) facts.push([w.nat, countryName(co, locale), false]);
  const vs = (d: number) => <span className={d < 0 ? "rs-up" : "rs-down"}>{(d < 0 ? w.faster : w.slower)(clockText(Math.abs(d)))}</span>;
  return (
    <div className="rs-det" id={id}>
      {ranks.length > 0 && (
        <dl className="rs-ranks">
          {ranks.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><bdi dir="ltr">{v}</bdi></dd></div>)}
        </dl>
      )}
      {(top > 0 || dAvg !== null) && (
        <p className="rs-sum">
          {top > 0 && <strong>{w.top(top)}</strong>}
          {top > 0 && dAvg !== null && " · "}
          {dAvg !== null && vs(dAvg)}
        </p>
      )}
      {(row.tm || row.w) && (
        <p className="rs-sum rs-pair">
          {row.tm && <bdi>{row.tm}</bdi>}
          {row.tm && row.w && " · "}
          {row.w && <bdi>{withText(row, w)}</bdi>}
        </p>
      )}
      {facts.length > 0 && (
        <dl className="rs-ranks rs-facts">
          {facts.map(([k, v, ltr]) => <div key={k}><dt>{k}</dt><dd><bdi dir={ltr ? "ltr" : undefined}>{v}</bdi></dd></div>)}
        </dl>
      )}
      {shares.length > 0 && (
        <div className="rs-split">
          <p className="rs-split-h">{w.split}</p>
          <div className="rs-bar" aria-hidden="true">
            {shares.map((s) => <span key={s.k} style={{ inlineSize: `${(s.share * 100).toFixed(2)}%`, background: legColour(s.k, allLegs) }} />)}
          </div>
          <ul className="rs-legend">
            {shares.map((s) => (
              <li key={s.k}><span className="rs-sw" style={{ background: legColour(s.k, allLegs) }} />{legName(s.k, w)} <bdi dir="ltr">{Math.round(s.share * 100)}%</bdi></li>
            ))}
          </ul>
        </div>
      )}
      {row.legs.length > 0 && (
        <ul className="rs-legs" aria-label={w.leg}>
          {row.legs.map((l) => {
            const F = stats?.legs[l.k];
            const d = F ? vsAverage(l.secs, F.avg, F.n) : null;
            const bits: ReactNode[] = [];
            if (l.place !== null) bits.push(<span key="o">{w.overall} <bdi dir="ltr">{F ? `${l.place}/${F.n}` : l.place}</bdi></span>);
            if (!team && l.agPlace !== null) bits.push(<span key="a">{w.ageGroup} <bdi dir="ltr">{nAg ? `${l.agPlace}/${nAg}` : l.agPlace}</bdi></span>);
            if (d !== null) bits.push(<span key="d">{vs(d)}</span>);
            return (
              <li key={l.k} className="rs-leg">
                <span className="rs-leg-n">
                  <span className="rs-sw" style={{ background: legColour(l.k, allLegs) }} />{legName(l.k, w)}
                  {strong === l.k && <> <em className="rs-best">{w.best}</em></>}
                </span>
                {l.pace && <span className="rs-leg-p"><span className="rs-vh">{w.pace} </span><bdi dir="ltr">{l.pace}</bdi></span>}
                <bdi className="rs-leg-t" dir="ltr">{l.time}</bdi>
                {bits.length > 0 && <span className="rs-leg-r">{bits.flatMap((b, n) => (n ? [" · ", b] : [b]))}</span>}
                <Laps row={row} contest={contest} stats={stats} leg={l.k} colour={legColour(l.k, allLegs)} w={w} />
              </li>
            );
          })}
        </ul>
      )}
      {claimUi && contest && <ClaimBox row={row} contest={contest} ui={claimUi} w={w} legName={(k) => legName(k, w)} />}
      {(cert || contest?.link) && (
        <div className="rs-outs">
          {cert && <a className="rs-cert" href={cert} target="_blank" rel="noopener noreferrer"><DocIcon />{w.cert}</a>}
          {contest?.link && <a className="rs-org" href={contest.link} target="_blank" rel="noopener noreferrer">{w.organiser}<OutIcon /></a>}
        </div>
      )}
    </div>
  );
}

/** A certificate (a page with lines). */
const DocIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>
);

/** The contest in numbers, over the filters: finishers (a doubles race: teams; women and men where both raced), the fastest, the average
 *  finish and each leg's fastest. */
function Numbers({ contest, st, w }: { contest: RaceContest; st: ContestStats | undefined; w: ResultsWords }) {
  if (!st || !st.n) return null;
  const card = (key: string, label: string, val: string, sub?: string) => (
    <div key={key} className="rs-stat"><span>{label}</span><strong dir="ltr">{val}</strong>{sub && <small><bdi>{sub}</bdi></small>}</div>
  );
  const mix = !contest.team && st.g.F && st.g.M ? w.mix(st.g.F, st.g.M) : "";
  // the countries among the finishers
  const nNat = Object.keys(st.nats).length;
  return (
    <div className="rs-stats">
      {card("n", contest.pair ? w.teams : w.finN, String(st.n), mix)}
      {st.win && card("win", w.fastest, st.win.t, st.win.n)}
      {st.avg !== null && card("avg", w.avgFinish, clockText(st.avg))}
      {nNat > 1 && card("nat", w.nats, String(nNat))}
      {st.legKs.map((k) => st.legs[k] && card(`l-${k}`, `${legName(k, w)} · ${w.fastest}`, st.legs[k].best.time, st.legs[k].best.row.n))}
    </div>
  );
}

/** The viewer's links and the ask, handed to an opened row. */
type ClaimUi = {
  detail: RaceDetail; links: ResultLink[]; note: Note | null; pick: { i: number; legs: string[] } | null;
  claim: (r: RaceRow) => void; pickLeg: (i: number, leg: string) => void;
};

/** In an opened row, for a signed-in rider: theirs (on the account, or waiting), or "This is me" (a relay's legs first). */
/** A leg's laps, under the leg in an opened row (2026-12-08): time, pace, a bar (longer is faster), the place on the lap. */
function Laps({ row, contest, stats, leg, colour, w }: { row: RaceRow; contest: RaceContest | null | undefined; stats: ContestStats | null | undefined; leg: string; colour: string; w: ResultsWords }) {
  const lines = lapLines(row, contest, stats, leg);
  if (!lines.length) return null;
  const len = lapsText(row.lp[leg].length, contest?.lpm[leg] ?? 0);
  return (
    <div className="rs-laps-w">
      <p className="rs-laps-h">{w.laps}{len && <> · <bdi dir="ltr">{len}</bdi></>}</p>
      <ol className="rs-laps">
        {lines.map((x) => (
          <li key={x.n} className="rs-lap">
            <span className="rs-lap-n">{w.lapN(x.n)}{x.fastest && <> <em className="rs-best">{w.fastLap}</em></>}</span>
            <span className="rs-lap-b" aria-hidden="true"><i style={{ inlineSize: `${(x.w * 100).toFixed(0)}%`, background: colour }} /></span>
            {x.pace && <bdi className="rs-lap-p" dir="ltr">{x.pace}</bdi>}
            <bdi className="rs-lap-t" dir="ltr">{x.time}</bdi>
            {x.place !== null && <span className="rs-lap-r">{w.overall} <bdi dir="ltr">{`${x.place}/${x.of}`}</bdi></span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function ClaimBox({ row, contest, ui, w, legName }: { row: RaceRow; contest: RaceContest; ui: ClaimUi; w: ResultsWords; legName: (k: string) => string }) {
  const m = ui.links.find((x) => x.row === row.id);
  const note = ui.note && ui.note.i === row.i ? <p className={`rs-note-c${ui.note.bad ? " bad" : ""}`} role="status">{ui.note.msg}</p> : null;
  if (m) return <div className="rs-claimbox"><span className={m.status === "claimed" ? "rs-wait" : "rs-onacc"}>{m.status === "claimed" ? w.wait : w.onAcc}</span>{note}</div>;
  if (!mayClaim(ui.detail, ui.links, row)) return note ? <div className="rs-claimbox">{note}</div> : null;
  const picked = ui.pick && ui.pick.i === row.i ? ui.pick.legs : [];
  return (
    <div className="rs-claimbox">
      {contest.team && row.legs.length > 0 && (
        <div className="rs-seg rs-legpick" role="group" aria-label={w.yourLegs}>
          <span className="rs-legpick-k">{w.yourLegs}</span>
          {row.legs.map((l) => (
            <button key={l.k} type="button" aria-pressed={picked.includes(l.k)} onClick={() => ui.pickLeg(row.i, l.k)}>{legName(l.k)}</button>
          ))}
        </div>
      )}
      <button type="button" className="rs-claim" onClick={() => ui.claim(row)}>{w.thisMe}</button>
      {note}
    </div>
  );
}

/** A row of Your result or Is this you?: the place (a relay's one leg of the rider's: its place and time), the name, the
 *  contest and bib, the rider's legs of a relay, and Waiting for approval while staff decide. */
function YouRow({ r, m, c, w, locale, onOpen, plain }: { r: RaceRow; m: ResultLink | null; c: RaceContest | undefined; w: ResultsWords; locale: string; onOpen: () => void; plain?: boolean }) {
  const legs = c?.team && m ? r.legs.filter((l) => m.legs.includes(l.k)) : [];
  const one = legs.length === 1 ? legs[0] : null;
  return (
    <button type="button" className={`rs-mine${plain ? " rs-mine-plain" : ""}`} onClick={onOpen}>
      <span className="rs-mine-place" dir="ltr">{(one ? one.place : r.r) ?? "—"}</span>
      <span className="rs-mine-tx">
        <strong><bdi>{r.n}</bdi></strong>
        <span><bdi>{c ? contestName(c, locale) : ""}</bdi>{r.b && <> · {w.bib(r.b)}</>}</span>
        {legs.length > 0 && (
          <span className="rs-mine-legs">{w.yourLegs}: {legs.map((l, n) => <span key={l.k}>{n ? " · " : ""}{legName(l.k, w)} <bdi dir="ltr">{l.time}</bdi></span>)}</span>
        )}
        {m?.status === "claimed" && <span className="rs-wait">{w.wait}</span>}
      </span>
      <bdi className="rs-time" dir="ltr">{one ? one.time : r.t}</bdi>
    </button>
  );
}
