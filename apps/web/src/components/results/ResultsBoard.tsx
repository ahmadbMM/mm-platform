"use client";

import { memo, useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import {
  ageGroups, behindAgeFirst, behindFirst, certUrl, clockText, contestName, contestStats, legKeys, legShares, searchRows, strongestLeg,
  topPercent, viewRows, vsAverage,
  type BoardView, type ContestStats, type RaceContest, type RaceDetail, type RaceGender, type RaceRow, type ShownRow,
} from "@/lib/results";
import { OutIcon, SearchIcon } from "./ResultView";
import { T, type ResultsWords } from "./Results.text";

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

/** Each leg's colour on the bar: swim blue, bike the brand's green, run orange; a race's other legs the rest. */
const LEG_COLOURS: Record<string, string> = { swim: "#1f6fb2", bike: "#077a4b", run: "#d9822b" };
const MORE_COLOURS = ["#7b4fb5", "#b8453a", "#3c8c8c", "#8a7a2b", "#57605a"];
const legColour = (k: string, all: string[]) => LEG_COLOURS[k] ?? MORE_COLOURS[Math.max(0, all.filter((x) => !LEG_COLOURS[x]).indexOf(k)) % MORE_COLOURS.length];
const legName = (k: string, w: ResultsWords) =>
  k === "swim" ? w.swim : k === "bike" ? w.bike : k === "run" ? w.run : k.charAt(0).toUpperCase() + k.slice(1);
const countText = (n: number, w: ResultsWords) => (n === 1 ? w.finisher1 : w.finishers(n));

const ChevronIcon = () => (
  <svg className="rs-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
);

export default function ResultsBoard({ detail, mine = [] }: { detail: RaceDetail; mine?: number[] }) {
  const w = useLocalize(T);
  const locale = useTxLocale();
  const uid = useId();
  const [k, setK] = useState(detail.contests[0]?.k ?? "");
  const [g, setG] = useState<RaceGender>("");
  const [ag, setAg] = useState("");
  const [sort, setSort] = useState("finish");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set());
  const query = useDeferredValue(q.trim());

  const contests = useMemo(() => new Map(detail.contests.map((c) => [c.k, c])), [detail]);
  const stats = useMemo(() => contestStats(detail), [detail]);
  const contest = contests.get(k) ?? detail.contests[0];
  const ofContest = useMemo(() => detail.rows.filter((r) => r.k === contest.k), [detail, contest.k]);
  const groups = useMemo(() => ageGroups(ofContest), [ofContest]);
  const groupsOfG = useMemo(() => (g ? ageGroups(ofContest.filter((r) => r.g === g)) : groups), [ofContest, groups, g]);
  const legs = useMemo(() => legKeys(ofContest), [ofContest]);
  const allLegs = useMemo(() => legKeys(detail.rows), [detail]);
  const genders = useMemo(() => (["F", "M"] as const).filter((x) => ofContest.some((r) => r.g === x)), [ofContest]);
  const filters = !contest.team && (genders.length > 0 || groups.length > 0);
  const sortBy = legs.includes(sort) ? sort : "finish";
  const shown = useMemo<ShownRow[]>(() => {
    if (query) return searchRows(detail, query).map((row) => ({ row, place: row.r }));
    const v: BoardView = { k: contest.k, g, ag, sort: sortBy };
    return viewRows(detail, v);
  }, [detail, query, contest.k, g, ag, sortBy]);
  const podium = query ? [] : shown.slice(0, 3);
  const mineRows = useMemo(() => mine.map((i) => detail.rows[i]).filter((r): r is RaceRow => !!r), [detail, mine]);

  const toggle = useCallback((i: number) => setOpen((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; }), []);
  const pickContest = (to: string) => { setK(to); setG(""); setAg(""); setQ(""); };
  const goTo = useRef<number | null>(null);
  /** Your result: its contest, unfiltered by finish, the row open and in sight. */
  const openMine = (r: RaceRow) => {
    setQ(""); setK(r.k); setG(""); setAg(""); setSort("finish");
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

  // the contests as a tab list is worked: one stop for Tab, the arrow keys (mirrored right to left), Home and End
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = detail.contests.length, at = detail.contests.indexOf(contest);
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const step = e.key === "ArrowRight" ? (rtl ? -1 : 1) : e.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0;
    const to = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : step ? (at + step + n) % n : -1;
    if (to < 0) return;
    e.preventDefault();
    pickContest(detail.contests[to].k);
    e.currentTarget.querySelectorAll<HTMLElement>("[role=tab]")[to]?.focus();
  };

  return (
    <section className="rs-board" aria-labelledby={`${uid}h`}>
      <h2 id={`${uid}h`} className="rs-vh">{w.title}</h2>
      {mineRows.length > 0 && (
        <div className="rs-mine-list">
          {mineRows.map((r) => {
            const c = contests.get(r.k);
            return (
              <button key={r.i} type="button" className="rs-mine" onClick={() => openMine(r)}>
                <span className="rs-mine-k">{w.yours}</span>
                <span className="rs-mine-place" dir="ltr">{r.r ?? "—"}</span>
                <span className="rs-mine-tx">
                  <strong><bdi>{r.n}</bdi></strong>
                  <span>{c ? contestName(c, locale) : ""}</span>
                </span>
                <bdi className="rs-time" dir="ltr">{r.t}</bdi>
              </button>
            );
          })}
        </div>
      )}

      <div className="rs-search">
        <label htmlFor={`${uid}q`} className="rs-vh">{w.search}</label>
        <SearchIcon />
        <input id={`${uid}q`} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={w.search}
          autoComplete="off" spellCheck={false} enterKeyHint="search" maxLength={60} />
      </div>

      {detail.contests.length > 1 && (
        <div className="rs-tabs" role="tablist" aria-label={w.contests} onKeyDown={onTabKey}>
          {detail.contests.map((c) => (
            <button key={c.k} id={`${uid}t${c.k}`} type="button" role="tab" aria-selected={!query && c.k === contest.k}
              aria-controls={`${uid}p`} tabIndex={c.k === contest.k ? 0 : -1} onClick={() => pickContest(c.k)}>
              {contestName(c, locale)}
            </button>
          ))}
        </div>
      )}

      <div id={`${uid}p`} role={detail.contests.length > 1 ? "tabpanel" : undefined}
        aria-labelledby={detail.contests.length > 1 ? `${uid}t${contest.k}` : undefined}>
        {!query && <Numbers contest={contest} st={stats.get(contest.k)} w={w} />}
        {!query && (filters || legs.length > 0) && (
          <div className="rs-filters">
            {filters && genders.length > 0 && (
              <div className="rs-seg" role="group" aria-label={w.gender}>
                {([["", w.allG], ["F", w.women], ["M", w.men]] as const).filter(([x]) => !x || genders.includes(x)).map(([x, label]) => (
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
            {legs.length > 0 && (
              <div className="rs-seg rs-sort" role="group" aria-label={w.sortBy}>
                {["finish", ...legs].map((x) => (
                  <button key={x} type="button" aria-pressed={sortBy === x} onClick={() => setSort(x)}>{x === "finish" ? w.finish : legName(x, w)}</button>
                ))}
              </div>
            )}
          </div>
        )}

        <p className="rs-count" aria-live="polite">{shown.length === 0 && query ? w.noMatch : countText(shown.length, w)}</p>

        {podium.length > 0 && (
          <ol className="rs-podium" aria-label={w.podium}>
            {podium.map(({ row, place }, i) => (
              <li key={row.i} className={`rs-pod rs-pod-${i + 1}`}>
                <span className="rs-pod-place" dir="ltr">{place ?? i + 1}</span>
                <strong><bdi>{row.n}</bdi></strong>
                <bdi className="rs-time" dir="ltr">{sortBy === "finish" ? row.t : row.legs.find((l) => l.k === sortBy)?.time ?? ""}</bdi>
              </li>
            ))}
          </ol>
        )}

        {shown.length > 0 && (
          <div className={`rs-table${query ? "" : " rs-wide"}`} style={query ? undefined : ({ "--rs-cols": `44px minmax(0,1fr) ${legs.map(() => "84px").join(" ")} 92px 84px 16px` } as CSSProperties)}>
            {!query && (
              <div className="rs-hrow" aria-hidden="true">
                <span>{w.place}</span><span>{contest.team ? w.team : w.name}</span>
                {legs.map((x) => <span key={x} className={`rs-c${sortBy === x ? " rs-c-on" : ""}`}>{legName(x, w)}</span>)}
                <span className={`rs-c${sortBy === "finish" ? " rs-c-on" : ""}`}>{w.finish}</span><span className="rs-c">{w.behind}</span><span />
              </div>
            )}
            <List shown={shown} open={open} toggle={toggle} contests={contests} stats={stats} label={!!query}
              leg={query ? "finish" : sortBy} cols={query ? [] : legs} allLegs={allLegs} w={w} locale={locale} uid={uid} />
          </div>
        )}
      </div>
    </section>
  );
}

type ListProps = {
  shown: ShownRow[]; open: ReadonlySet<number>; toggle: (i: number) => void; contests: Map<string, RaceContest>;
  stats: Map<string, ContestStats>; label: boolean; leg: string; cols: string[]; allLegs: string[]; w: ResultsWords; locale: string; uid: string;
};
const List = memo(function List(p: ListProps) {
  if (!p.shown.length) return null;
  return (
    <ul className="rs-rows">
      {p.shown.map(({ row, place }) => (
        <Row key={row.i} row={row} place={place} open={p.open.has(row.i)} toggle={p.toggle} contest={p.contests.get(row.k)}
          stats={p.stats.get(row.k)} label={p.label} leg={p.leg} cols={p.cols} allLegs={p.allLegs} w={p.w} locale={p.locale} uid={p.uid} />
      ))}
    </ul>
  );
});

type RowProps = {
  row: RaceRow; place: number | null; open: boolean; toggle: (i: number) => void; contest: RaceContest | undefined;
  stats: ContestStats | undefined; label: boolean; leg: string; cols: string[]; allLegs: string[]; w: ResultsWords; locale: string; uid: string;
};
// A finisher's row: on a phone (and in a search) the place, the name, bib and age group, and one time - the sorted leg's
// when the view is sorted by a leg, else the finish; in the wide table also each leg's time, the finish and the gap.
const Row = memo(function Row({ row, place, open, toggle, contest, stats, label, leg, cols, allLegs, w, locale, uid }: RowProps) {
  const id = `${uid}r${row.i}`;
  const time = leg === "finish" ? row.t : row.legs.find((l) => l.k === leg)?.time ?? "—";
  const sub = [row.b && w.bib(row.b), row.ag || (contest?.team ? w.team : "")].filter(Boolean).join(" · ");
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
        <bdi className={`rs-time rs-time-main${leg === "finish" ? " rs-c-on" : ""}`} dir="ltr">{time}</bdi>
        {leg !== "finish" && <span className="rs-c rs-c-fin" dir="ltr">{row.t}</span>}
        {!label && <span className="rs-c rs-c-gap" dir="ltr">{gap}</span>}
        <ChevronIcon />
      </button>
      {open && <RowDetail row={row} contest={contest} stats={stats} allLegs={allLegs} w={w} id={`${id}d`} />}
    </li>
  );
});

// A finisher opened: the ranks and gaps, Top N% and the finish against the average, the share of time on each leg, each
// leg's pace, time, places and gap to the field's average (the strongest marked), the certificate and the organiser's page.
function RowDetail({ row, contest, stats, allLegs, w, id }: { row: RaceRow; contest: RaceContest | undefined; stats: ContestStats | undefined; allLegs: string[]; w: ResultsWords; id: string }) {
  const shares = legShares(row);
  const team = !!contest?.team;
  const gap = behindFirst(row, stats), gapAg = team ? "" : behindAgeFirst(row, stats);
  const nAg = row.ag ? stats?.ag[row.ag] ?? 0 : 0;
  const ranks: [string, string][] = [];
  if (row.r !== null) ranks.push([w.overall, stats ? `${row.r}/${stats.n}` : String(row.r)]);
  if (!team && row.g && row.gr !== null) ranks.push([w.gender, `${row.gr}/${stats?.g[row.g] ?? "?"}`]);
  if (!team && row.ag && row.ar !== null) ranks.push([w.ageGroup, `${row.ar}/${nAg || "?"}`]);
  if (gap) ranks.push([w.behind, gap]);
  if (gapAg) ranks.push([w.behindAg, gapAg]);
  const top = topPercent(row.r, stats?.n ?? 0);
  const dAvg = vsAverage(row.secs, stats?.avg ?? null, stats?.n ?? 0);
  const strong = strongestLeg(row);
  const cert = certUrl(contest, row);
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
              </li>
            );
          })}
        </ul>
      )}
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

/** The contest in numbers, over the filters: finishers (women and men in an individual contest), the fastest, the average
 *  finish and each leg's fastest. */
function Numbers({ contest, st, w }: { contest: RaceContest; st: ContestStats | undefined; w: ResultsWords }) {
  if (!st || !st.n) return null;
  const card = (key: string, label: string, val: string, sub?: string) => (
    <div key={key} className="rs-stat"><span>{label}</span><strong dir="ltr">{val}</strong>{sub && <small><bdi>{sub}</bdi></small>}</div>
  );
  const mix = !contest.team && (st.g.F || st.g.M) ? w.mix(st.g.F ?? 0, st.g.M ?? 0) : "";
  return (
    <div className="rs-stats">
      {card("n", w.finN, String(st.n), mix)}
      {st.win && card("win", w.fastest, st.win.t, st.win.n)}
      {st.avg !== null && card("avg", w.avgFinish, clockText(st.avg))}
      {st.legKs.map((k) => st.legs[k] && card(`l-${k}`, `${legName(k, w)} · ${w.fastest}`, st.legs[k].best.time, st.legs[k].best.row.n))}
    </div>
  );
}
