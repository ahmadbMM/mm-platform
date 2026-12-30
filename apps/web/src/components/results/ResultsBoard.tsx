"use client";

import { Fragment, memo, useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import {
  behindAgeFirst, behindFirst, certUrl, clockText, contestName, contestStats, lapCountText, lapLines, lapsText, legKeys, legShares, searchRows, strongestLeg,
  CHIP_SORT, ageRank, countryList, countryOf, rowClock, sortTime, mayClaim, readClaim, viewRows, vsAverage, contestTab, groupContest, groupName, podiumSteps, raceGroups, countryName, type ClaimError, type ResultLink,
  BOARD_PAGE, boardSorts, kmMark, mergeRows, placeAt, readRowsPage, type SortDir,
  clockIn, moreFilters, moreOn, type BoardMore,
  type BoardView, type ContestStats, type RaceContest, type RaceDetail, type RaceGender, type RaceRow, type ShownRow,
} from "@/lib/results";
import { OutIcon, SearchIcon } from "./ResultView";
import { T, legName, type ResultsWords } from "./Results.text";
import CompareDialog from "./CompareDialog";
import { CrossIcon } from "./RaceBits";
import type { RrWords } from "./ResultsRework.words";
import { glide } from "@/lib/motion";
import { lostSignal, netCode, netSay } from "@/lib/net-words";

// A post's results board (the user, 2026-12-06, KAUST Triathlon: "best UI to show and display the results and allow
// people to search by name and by bib number"; lib/results.ts readDetail): /results?id=N for a post with the race's whole
// results, below the post itself. From the top: the signed-in rider's own result (Your result: the rows whose name has the
// account's words, found on the server - page.tsx), the search (a name's word starts or a bib, in every contest at once,
// each hit labelled with its contest), the contests as tabs, the gender and age-group filters (individual contests only)
// and the sort (Finish or a leg), the podium (the view's first three) and every finisher. A finisher's row
// opens to the share of time on each leg, the legs' times, paces and places, the ranks, the gap to the winner and the
// organiser's own page. The rows are memoised, so typing re-draws only the list; the names are <bdi> and the times
// left-to-right in an Arabic page.
// The fuller board (the user, 2026-12-06: "include all the details you can in the results page ... legs timings and
// everything"; the booking app's rider-results.js _rsbStatsHtml, _rsbList, _rsbRowHtml, _rsbDetail): the contest in numbers
// over the filters (the fastest, the average finish, each leg's fastest); on a wide screen the list is a table
// with every leg's time, the finish and the gap to the winner in columns, the sorted one marked; an opened finisher shows
// the places with the gap to the age group's first and the finish against the average, each leg against the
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
// the same division. A doubles contest (pair) ranks teams, stands a team on each
// step of the podium (three teams or more), and says "with {partner}" on each row and, opened, the team's label too. A row
// that did not finish (DNF, DSQ) is listed last with a dash. The gender filter shows only where both raced.
// A run's timing sections (the user, 2026-12-07, Masafat's 10K-JED; the booking app's _rsbLegName, _rsbDetail): the legs
// s1..s8 are named "Split 1" ... wherever a leg is named and coloured apart; an opened finisher has a second row of facts
// after the summary; a race ranked by its chip time gives a row's gun time (gt): its finish is then said as Chip time.
// A run's own details (the user, 2026-12-07, on the Def'e 5K: "extract all possible results and details and info you can";
// the booking app's rider-results.js, rentals migration 20261207210000; lib/results.ts): a contest whose rows have a chip
// time gets a Chip time column and a sort by it, and its finish is then named Gun time; a pace gets a Pace column; more
// than one country a nationality filter (the places are then 1, 2, 3 ... among that country's);
// a row names its country under the name, and opened it lists the gun and chip time, the pace, the time of day it started
// and finished (the contest's gun time of day) and the nationality, in the running race's one list of facts: the gun time
// and the nationality are said once, whichever fields carry them (a row's country is its nat, else its c).
// A lap race (2026-12-08, a cycling criterium; the booking app's rider-results.js, rentals migration 20261208210000;
// lib/results.ts): a contest whose rows have their laps (lc) gets a Laps column after the Pace, and an opened row says
// its laps ("5 of 7" when the contest has its own) before the pace; a lapped rider (a DNF) lists after one with more laps.
// No head counts (the user, 2026-12-08: "the full race board still shows finisher counts and "place of N"", the owner's
// rule: customers never see head counts; the booking app's rider-results.js the same day): no "N finishers" / "N teams"
// line, no Finishers / Teams card (nor its women and men), no Nationalities card, no "(n)" in the age-group or nationality
// filter, a place never "of N" (overall, gender, age group, a leg's, a lap's; not even the organiser's own field on a big
// race), no "Top N%". A plain place stays.
// A post without any of these is drawn as before.
// Every column sorts, the filters behind one button, a hundred rows at a time (the user, 2026-12-08, on the Riyadh
// Marathon's 29,002 finishers: "this is a major race make sure to add sorts on all columns available and to add all
// filters possible but under a filter button, apply this to this race and all races uploaded before are uploading and will
// be uploaded in the future"; the booking app's _rsbSorts, _rsbPlace, _rsbView, _rsbBigView, _rsbFetch, _rsbList): every
// race's board, from its own data. One Filters button (closed at first, with the count of the filters that are on) opens
// the gender, the age group and the nationality (never with a count), Sort by (every column the contest has: place,
// name, bib, gender, age group, nationality, the times, the pace, each leg) and the Order, ascending or descending; Clear
// filters when one is on. On a wide screen a column's name is a button: it sorts by that column, the other way round on
// the second press, with an arrow. Rows without the sorted value come last either way. A hundred rows are drawn, Show
// more adds a hundred. A big race (detail.big, rentals 20261208230000) keeps its rows in the database: the page has its
// fastest, its average and the viewer's own rows, and reads each view a page at a time, sorted, filtered and searched there
// (/api/account/results/rows), the search once the typing rests; a row opened from Your result leads the list until its
// page is here. A kilometre mark (km21.1) is a leg named "21.1 km", coloured by its turn and never the strongest leg; a
// contest with more than five legs keeps them out of the columns and the numbers (they stay in an opened row and in Sort
// by); an opened row also says the speed, the two halves, the time of day at the start and the finish, and each leg's
// time at that point.
// The rework (the user, 2026-12-10: "make all results searchable by a master search and an inner search inside each
// race, add more filters and categorizations"; the owner's picks; the booking app's rider-results.js; rentals migration
// 20261210220000): under the race's top (page.tsx: banner, title, star, chips) the board leads with the podium, then the
// search and Filters. Filters has more, each only when the race has that data (lib/results.ts moreFilters): a team or
// club's words, the finish time from / to, the pace from / to ("1:30:00", "45:00", or minutes alone), finished or did
// not finish; a big race hands them to the database (tmin, tmax, pmin, pmax, st, tm), and only one that has the rework.
// Compare: an opened row has Compare; the first one pressed is marked ("Comparing with <name>", a chip under the search
// with a cross that cancels it, never a bar at the bottom), Compare on a second row opens the two side by side in a
// centred pop-up (CompareDialog.tsx); the mark stays when the pop-up closes, so one finisher is compared against several.
// The Filters badge counts each value set (a From and a To are two), as the booking app's.

/** Each leg's colour on the bar: swim blue, bike the brand's green, run orange; a race's other legs the rest. */
const SPLIT_COLOURS = ["#2f6fd6", "#1f9a5a", "#e07a26", "#8b5cf6", "#0e959a", "#c2410c", "#be185d", "#64748b"];
const LEG_COLOURS: Record<string, string> = {
  swim: "#1f6fb2", bike: "#077a4b", run: "#d9822b",
  // a run's timing sections, as the booking app colours them
  ...Object.fromEntries(SPLIT_COLOURS.map((c, i) => [`s${i + 1}`, c])),
};
const MORE_COLOURS = ["#7b4fb5", "#b8453a", "#3c8c8c", "#8a7a2b", "#57605a"];
/** A leg's colour: by its name, a kilometre mark by its turn in the contest's own order (the sections' eight colours, round
 *  again after the eighth), any other leg one of the rest. */
const legColour = (k: string, all: string[], order: string[] = []) => (kmMark(k)
  ? SPLIT_COLOURS[Math.max(0, order.indexOf(k)) % SPLIT_COLOURS.length]
  : LEG_COLOURS[k] ?? MORE_COLOURS[Math.max(0, all.filter((x) => !LEG_COLOURS[x] && !kmMark(x)).indexOf(k)) % MORE_COLOURS.length]);
/** What a sort is called (the Sort by list): the column's own name. */
const sortName = (k: string, w: ResultsWords, team: boolean, st: ContestStats | undefined) => (
  k === "finish" ? w.place : k === "name" ? (team ? w.team : w.name) : k === "bib" ? w.bibNo : k === "g" ? w.gender : k === "ag" ? w.ageGroup
    : k === "nat" ? w.nat : k === "t" ? (st?.ct ? w.gun : st?.gt ? w.chip : w.time) : k === CHIP_SORT ? w.chip : k === "gt" ? w.gun : k === "p" ? w.pace : k === "lc" ? w.lapsC : legName(k, w));
/** A sort that shows a time of its own beside the finish: a leg, the chip time or the gun time. */
const isLegSort = (sort: string, legs: string[]) => sort === CHIP_SORT || sort === "gt" || legs.includes(sort);
/** The legs a wide screen gives a column (and the numbers a card) each: every one, unless the race has more than five (a
 *  marathon's timing mats stay in the opened row and in Sort by). */
const columnLegs = (legs: string[]) => (legs.length > 5 ? [] : legs);
/** A doubles partner, said beside the athlete ("with Olivia Sutton"). */
const withText = (row: RaceRow, w: ResultsWords) => (row.w ? w.withP(row.w) : "");

const ChevronIcon = () => (
  <svg className="rs-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
);
/** Filters (three lines, each shorter). */
const FilterIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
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
  /** the rework's words (page.tsx hands them over in the page's language) */
  rw: RrWords;
  /** the database has the rework: a big race's further filters are asked of it only then */
  rework?: boolean;
};
/** The further filters as they are typed (the times as text). */
type Flt = { tmin: string; tmax: string; pmin: string; pmax: string; st: "" | "fin" | "dnf"; tm: string };
const NO_FLT: Flt = { tmin: "", tmax: "", pmin: "", pmax: "", st: "", tm: "" };
/** Compare, handed to an opened row: the row marked so far, and the press. */
type CmpUi = { on: number | null; pick: (i: number) => void; label: string };
/** A text with its "{0}" filled by a node (a name, kept in its own direction). */
const fill = (text: string, node: ReactNode): ReactNode => { const [a, b = ""] = text.split("{0}"); return <>{a}{node}{b}</>; };
const CompareIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 20V9M12 20V4M19 20v-7" /></svg>
);
/** A note under a row's "This is me": what the ask came to. */
type Note = { i: number; bad: boolean; msg: string };
const CLAIM_ERR: Record<ClaimError, keyof ResultsWords> = { taken: "eTaken", declined: "eDeclined", limit: "eLimit", one: "eOne", legs: "eLegs", gone: "gone", members: "gone", signin: "errLoad", generic: "errLoad" };
/** A big race's page as the database sorted and filtered it: the view it answers (key), its rows by number so far, how many
 *  the view has, whether more are on their way and whether the last ask failed. */
type Page = { key: string; rows: number[]; total: number; busy: boolean; bad: boolean | "offline" };

export default function ResultsBoard({ detail, rid, links: links0 = null, ask = [], legacyMine = [], want = null, rw, rework = false }: Props) {
  const w = useLocalize(T);
  const locale = useTxLocale();
  const uid = useId();
  const big = !!detail.big;
  // the board's rows: the post's own, and for a big race every row the database has handed over since (one object a row,
  // by its id, so an opened row stays open)
  const [reg, setReg] = useState<RaceRow[]>(detail.rows);
  const regRef = useRef<RaceRow[]>(detail.rows);
  const d = useMemo<RaceDetail>(() => (reg === detail.rows ? detail : { ...detail, rows: reg }), [detail, reg]);
  const wantRow = want ? detail.rows.find((r) => r.id === want) : undefined;
  const [k, setK] = useState(wantRow?.k ?? detail.contests[0]?.k ?? "");
  const [g, setG] = useState<RaceGender>("");
  const [ag, setAg] = useState("");
  const [nat, setNat] = useState("");
  // the further filters: as typed, and as they rest (the list follows once the typing stops)
  const [flt, setFlt] = useState<Flt>(NO_FLT);
  const [fr, setFr] = useState<Flt>(NO_FLT);
  useEffect(() => {
    const t = setTimeout(() => setFr(flt), 350);
    return () => clearTimeout(t);
  }, [flt]);
  // Compare: the row marked first, and the two a pop-up shows
  const [cmp, setCmp] = useState<number | null>(null);
  const [pair, setPair] = useState<[number, number] | null>(null);
  const [sort, setSort] = useState("finish");
  const [dir, setDir] = useState<SortDir>("asc");
  const [q, setQ] = useState("");
  // a big race is searched by the database: once the typing rests
  const [qRested, setQRested] = useState("");
  const [lim, setLim] = useState(BOARD_PAGE);
  const [fOpen, setFOpen] = useState(false);
  // the row asked for (Your result, ?row=) leads the list while its page is not here
  const [pin, setPin] = useState<number | null>(wantRow ? wantRow.i : null);
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set(wantRow ? [wantRow.i] : []));
  const [links, setLinks] = useState<ResultLink[] | null>(links0);
  const [note, setNote] = useState<Note | null>(null);
  const [pick, setPick] = useState<{ i: number; legs: string[] } | null>(null);
  const [pg, setPg] = useState<Page | null>(null);
  const [again, setAgain] = useState(0); // "Try again" after a first page that did not come: the same page is asked once more
  const claiming = useRef(false);
  const typed = useDeferredValue(q.trim());
  const query = big ? qRested : typed;
  useEffect(() => {
    if (!big) return;
    const t = setTimeout(() => setQRested(q.trim()), 300);
    return () => clearTimeout(t);
  }, [big, q]);

  const contests = useMemo(() => new Map(detail.contests.map((c) => [c.k, c])), [detail]);
  const stats = useMemo(() => contestStats(detail), [detail]);
  const contest = contests.get(k) ?? detail.contests[0];
  const st = stats.get(contest.k);
  const groups = useMemo(() => Object.keys(st?.ag ?? {}).sort((a, b) => a.localeCompare(b, "en", { numeric: true })), [st]);
  const legs = useMemo(() => st?.legKs ?? [], [st]);
  const allLegs = useMemo(() => (big ? [...new Set(detail.contests.flatMap((c) => stats.get(c.k)?.legKs ?? []))] : legKeys(detail.rows)), [big, detail, stats]);
  // the gender filter only where both women and men finished
  const genders = !contest.team && !!st?.g.F && !!st.g.M;
  const ages = !contest.team && groups.length > 1;
  // the races in groups: the pills, and the chosen group's contests as the tabs
  const grps = useMemo(() => raceGroups(detail), [detail]);
  const tabs = useMemo(() => (grps.length ? detail.contests.filter((c) => c.grp === contest.grp) : detail.contests), [detail, grps, contest.grp]);
  const chip = !!st?.ct, paced = !!st?.p, lapped = !!st?.lc;
  const nats = useMemo(() => (contest.team ? [] : countryList(st, locale)), [contest.team, st, locale]);
  const natOn = nats.length > 1 && nats.some((x) => x.k === nat) ? nat : "";
  const gOn: RaceGender = genders ? g : "", agOn = ages && groups.includes(ag) ? ag : "";
  const sorts = useMemo(() => boardSorts(contest, st), [contest, st]);
  const sortBy = sorts.includes(sort) ? sort : "finish";
  const dirOn: SortDir = sortBy === sort ? dir : "asc";
  // the filters that are on (the button's count): what narrows the list, never how it is ordered
  const has = useMemo(() => moreFilters(reg, contest, st, big, rework), [reg, contest, st, big, rework]);
  const moreV = useMemo<BoardMore>(() => ({
    tmin: has.time ? clockIn(fr.tmin) : null, tmax: has.time ? clockIn(fr.tmax) : null,
    pmin: has.pace ? clockIn(fr.pmin) : null, pmax: has.pace ? clockIn(fr.pmax) : null,
    st: has.st ? fr.st : "", tm: has.tm ? fr.tm.trim() : "",
  }), [has, fr]);
  const onN = [gOn, agOn, natOn].filter(Boolean).length + moreOn(moreV);
  const view = useMemo<BoardView>(() => ({ k: contest.k, g: gOn, ag: agOn, nat: natOn, sort: sortBy, dir: dirOn, ...moreV }), [contest.k, gOn, agOn, natOn, sortBy, dirOn, moreV]);

  // a small race: every row is here, sorted and filtered in the page
  const all = useMemo<ShownRow[]>(() => {
    if (big) return [];
    if (query) return searchRows(d, query).map((row) => ({ row, place: row.r }));
    return viewRows(d, view, locale);
  }, [big, d, query, view, locale]);
  // a big race: the page the database sorted and filtered (result_rows), kept until the view changes
  const bigKey = !big ? "" : JSON.stringify(query ? { q: query } : { k: view.k, g: view.g, ag: view.ag, nat: view.nat, sort: view.sort, dir: view.dir,
    ...Object.fromEntries(Object.entries(moreV).filter(([, x]) => x !== null && x !== "")) });
  const askPage = useCallback(async (key: string, off: number): Promise<{ total: number; rows: number[] } | "offline" | null> => {
    let a: ReturnType<typeof readRowsPage> | null = null;
    try {
      const res = await fetch("/api/account/results/rows", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ rid, ...(JSON.parse(key) as object), off }) });
      a = readRowsPage(await res.json().catch(() => null));
    } catch (e) { return lostSignal(e) ? "offline" : null; }
    if (!a || !a.ok) return null;
    const m = mergeRows(regRef.current, detail.contests, a.rows);
    if (m.rows !== regRef.current) { regRef.current = m.rows; setReg(m.rows); }
    return { total: a.total, rows: m.got.map((r) => r.i) };
  }, [rid, detail.contests]);
  useEffect(() => {
    if (!bigKey) return;
    let live = true;
    void askPage(bigKey, 0).then((a) => { const p = a === "offline" ? null : a; if (live) setPg({ key: bigKey, rows: p ? p.rows : [], total: p ? p.total : 0, busy: false, bad: a === "offline" ? a : !a }); });
    return () => { live = false; };
  }, [bigKey, askPage, again]);
  const page = pg && pg.key === bigKey ? pg : null;

  const listed = useMemo<ShownRow[]>(() => {
    if (!big) return all.slice(0, lim);
    if (!page) return [];
    return page.rows.flatMap((i, n) => { const row = reg[i]; return row ? [{ row, place: query ? row.r : placeAt(view, row, n, page.total) }] : []; });
  }, [big, all, lim, page, reg, query, view]);
  const shown = useMemo<ShownRow[]>(() => {
    const row = !query && pin !== null ? reg[pin] : undefined;
    return row && row.k === contest.k && !listed.some((x) => x.row.i === row.i) ? [{ row, place: row.r }, ...listed] : listed;
  }, [listed, query, pin, reg, contest.k]);
  const loading = big && !page, failed = !!page?.bad && !page.rows.length;
  const more = big ? !!page && page.rows.length < page.total : all.length > lim;
  const moreBusy = !!page?.busy;

  // the fastest lead: a podium (never turned round, never for a name or a bib)
  const lead = !query && dirOn === "asc" && (sortBy === "finish" || sortBy === "t" || isLegSort(sortBy, legs));
  // a doubles race stands a team on each step (partners share a place)
  const asTeams = contest.pair && !query && sortBy === "finish" && dirOn === "asc";
  const podium = useMemo(() => (lead ? podiumSteps(listed, asTeams) : []), [lead, listed, asTeams]);
  // Your result: the viewer's links (or, without links, the rows of their name); Is this you?: the rows they may still ask for
  const mineRows = useMemo(() => (links
    ? links.map((m) => ({ r: d.rows.find((x) => x.id === m.row), m })).filter((x): x is { r: RaceRow; m: ResultLink } => !!x.r)
    : legacyMine.map((i) => ({ r: d.rows[i], m: null })).filter((x): x is { r: RaceRow; m: null } => !!x.r)), [d, links, legacyMine]);
  const askList = useMemo(() => (links ? ask.map((i) => d.rows[i]).filter((r): r is RaceRow => !!r && mayClaim(d, links, r)) : []), [d, links, ask]);

  const toggle = useCallback((i: number) => setOpen((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; }), []);
  /** The list starts over: its first hundred, nothing open, nothing leading it. */
  const restart = () => { setLim(BOARD_PAGE); setOpen(new Set()); setPin(null); };
  const noSearch = () => { setQ(""); setQRested(""); };
  const noMore = () => { setFlt(NO_FLT); setFr(NO_FLT); };
  /** A further filter typed (it rests before the list follows) or pressed (at once). */
  const typeFlt = (patch: Partial<Flt>) => { setFlt((f) => ({ ...f, ...patch })); restart(); };
  const pressFlt = (patch: Partial<Flt>) => { setFlt((f) => ({ ...f, ...patch })); setFr((f) => ({ ...f, ...patch })); restart(); };
  const pickContest = (to: string) => { setK(to); setG(""); setAg(""); setNat(""); noMore(); setSort("finish"); setDir("asc"); noSearch(); restart(); };
  /** Another group: the same division there when it has one, else the group's first contest; nothing filtered or open. */
  const pickGroup = (grp: string) => {
    const to = grp === contest.grp ? undefined : groupContest(detail, grp, contest);
    if (to) pickContest(to.k);
  };
  /** A column's name, pressed: sort by it, and the other way round on the second press. */
  const sortCol = (to: string) => {
    setSort(to);
    setDir(sortBy === to && dirOn === "asc" ? "desc" : "asc");
    restart();
  };
  const clearFilters = () => { setG(""); setAg(""); setNat(""); noMore(); restart(); };
  const showMore = () => {
    if (!big) { setLim((n) => n + BOARD_PAGE); return; }
    if (!page || page.busy) return;
    const key = page.key, off = page.rows.length;
    setPg((p) => (p && p.key === key ? { ...p, busy: true } : p));
    void askPage(key, off).then((a) => setPg((p) => {
      if (!p || p.key !== key) return p;
      if (!a || a === "offline" || p.rows.length !== off) return { ...p, busy: false, bad: a === "offline" ? a : !a };
      return { ...p, busy: false, bad: false, total: a.total, rows: [...p.rows, ...a.rows.filter((i) => !p.rows.includes(i))] };
    }));
  };
  const goTo = useRef<number | null>(wantRow ? wantRow.i : null);
  /** Your result: its contest, unfiltered by place, the row open, in sight and leading the list until its page is here. */
  const openMine = (r: RaceRow) => {
    noSearch(); setK(r.k); setG(""); setAg(""); setNat(""); noMore(); setSort("finish"); setDir("asc"); setLim(BOARD_PAGE);
    setOpen((s) => new Set(s).add(r.i));
    setPin(r.i);
    goTo.current = r.i;
  };
  // the row Your result opened, in sight and in focus once the list shows it (the search clears a moment later: deferred)
  useEffect(() => {
    const el = goTo.current === null ? null : document.getElementById(`${uid}r${goTo.current}`);
    if (!el) return;
    goTo.current = null;
    el.scrollIntoView({ block: "center", behavior: glide() });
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
    let a: ReturnType<typeof readClaim>, lost = "";
    try {
      const res = await fetch("/api/account/results/links", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ do: "claim", rid, row: r.id, legs }) });
      a = readClaim(await res.json().catch(() => null));
    } catch (e) { a = { ok: false, error: "generic" }; lost = netCode(e); }
    claiming.current = false;
    if (a.ok) {
      const done = a;
      setLinks((L) => (L && !L.some((m) => m.row === r.id) ? [...L, { link: done.link, row: r.id, legs, status: done.status }] : L));
      setPick(null);
      setNote({ i: r.i, bad: false, msg: a.status === "linked" ? w.onAcc : w.claimSent });
    } else {
      setNote({ i: r.i, bad: true, msg: netSay(w[CLAIM_ERR[a.error]] as string, lost) });
    }
  }, [links, contests, pick, rid, w]);
  const pickLeg = useCallback((i: number, leg: string) => {
    setNote(null);
    setPick((p) => { const cur = p && p.i === i ? p.legs : []; return { i, legs: cur.includes(leg) ? cur.filter((x) => x !== leg) : [...cur, leg] }; });
  }, []);
  /** Compare on an opened row: the first marks it, the same again takes the mark back, a second opens the two. */
  const pickCmp = useCallback((i: number) => {
    if (cmp === null) setCmp(i);
    else if (cmp === i) setCmp(null);
    else setPair([cmp, i]);
  }, [cmp]);
  const cmpUi = useMemo<CmpUi>(() => ({ on: cmp, pick: pickCmp, label: rw.compare }), [cmp, pickCmp, rw.compare]);
  const cmpRow = cmp !== null ? reg[cmp] : undefined;
  const claimUi: ClaimUi | null = useMemo(() => (links ? { detail: d, links, note, pick, claim, pickLeg } : null), [d, links, note, pick, claim, pickLeg]);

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

  // the wide table's columns: a column per leg (columnLegs), and one for the sort when it has none of its own (a
  // marathon's kilometre mark, the gun time beside a chip-time finish)
  const legSort = !query && isLegSort(sortBy, legs);
  const colLegs = columnLegs(legs);
  const cols = query ? [] : legs.includes(sortBy) && !colLegs.includes(sortBy) ? [...colLegs, sortBy] : colLegs;
  const gunCol = !query && sortBy === "gt";
  const gridCols = `44px minmax(0,1fr) ${cols.map(() => "84px").join(" ")}${chip ? " 84px" : ""}${gunCol ? " 84px" : ""}${paced ? " 104px" : ""}${lapped ? " 56px" : ""} 92px 84px 16px`;
  /** A column's name as a button that sorts by it: the arrow and aria-sort say which way. */
  const head = (key: string, label: string, start = false) => {
    const on = sortBy === key;
    return (
      <span key={key} role="columnheader" aria-sort={on ? (dirOn === "desc" ? "descending" : "ascending") : undefined} className={`${start ? "rs-hc-s" : "rs-c"}${on ? " rs-c-on" : ""}`}>
        <button type="button" className="rs-hb" onClick={() => sortCol(key)}>{label}{on && <span className="rs-ar" aria-hidden="true">{dirOn === "desc" ? "↓" : "↑"}</span>}</button>
      </span>
    );
  };

  /** A filter between two times: From and To, each as a time typed ("1:30:00", "45:00", or minutes alone). */
  const range = (label: string, lo: "tmin" | "pmin", hi: "tmax" | "pmax", eg: string) => (
    <div className="rs-fl rs-range" role="group" aria-label={label}>
      <span className="rs-fk">{label}</span>
      {([[lo, rw.from], [hi, rw.to]] as const).map(([key, name]) => (
        <label key={key} className="rs-rg">
          <span>{name}</span>
          <input type="text" dir="ltr" value={flt[key]} placeholder={eg} maxLength={9} autoComplete="off"
            aria-invalid={!!flt[key].trim() && clockIn(flt[key]) === null} onChange={(e) => typeFlt({ [key]: e.target.value })} />
        </label>
      ))}
    </div>
  );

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

      <div id={`${uid}p`} className="rs-pn" role={detail.contests.length > 1 ? "tabpanel" : undefined}
        aria-labelledby={detail.contests.length > 1 ? `${uid}t${contest.k}` : undefined}>
        {/* the top of the board (2026-12-10): the podium, then the search and Filters */}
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

        <div className="rs-search">
          <label htmlFor={`${uid}q`} className="rs-vh">{w.search}</label>
          <SearchIcon />
          <input dir="auto" id={`${uid}q`} type="search" value={q} onChange={(e) => { setQ(e.target.value); setLim(BOARD_PAGE); }} placeholder={w.search}
            autoComplete="off" spellCheck={false} enterKeyHint="search" maxLength={60} />
        </div>
        {cmpRow && (
          <p className="rs-cmpchip" role="status">
            <span>{fill(rw.comparing, <bdi>{cmpRow.n}</bdi>)}</span>
            <button type="button" aria-label={rw.cancel} title={rw.cancel} onClick={() => setCmp(null)}><CrossIcon /></button>
          </p>
        )}
        {/* everything that narrows or orders the list sits behind one button (its count: the filters that are on) */}
        {!query && (
          <div className="rs-ctl">
            <button type="button" className="rs-fbtn" aria-expanded={fOpen} aria-controls={`${uid}f`} onClick={() => setFOpen((v) => !v)}>
              <FilterIcon />{w.filters}{onN > 0 && <span className="rs-fn" dir="ltr">{onN}</span>}
            </button>
            <div id={`${uid}f`} className="rs-fm" hidden={!fOpen}>
              {genders && (
                <div className="rs-fl">
                  <span className="rs-fk">{w.gender}</span>
                  <div className="rs-seg" role="group" aria-label={w.gender}>
                    {([["", w.allG], ["F", w.women], ["M", w.men]] as const).map(([x, label]) => (
                      <button key={x || "all"} type="button" aria-pressed={gOn === x} onClick={() => { setG(x); restart(); }}>{label}</button>
                    ))}
                  </div>
                </div>
              )}
              {ages && (
                <label className="rs-fl rs-sel rs-ag">
                  <span className="rs-fk">{w.ageGroup}</span>
                  <select value={agOn} onChange={(e) => { setAg(e.target.value); restart(); }}>
                    <option value="">{w.allAg}</option>
                    {groups.map((x) => <option key={x} value={x}>{x}</option>)}
                  </select>
                </label>
              )}
              {nats.length > 1 && (
                <label className="rs-fl rs-sel rs-nat">
                  <span className="rs-fk">{w.nat}</span>
                  <select value={natOn} onChange={(e) => { setNat(e.target.value); restart(); }}>
                    <option value="">{w.allNat}</option>
                    {nats.map((x) => <option key={x.k} value={x.k}>{x.name}</option>)}
                  </select>
                </label>
              )}
              {has.tm && (
                <label className="rs-fl rs-sel rs-tm">
                  <span className="rs-fk">{rw.teamClub}</span>
                  <input dir="auto" placeholder=" " type="search" value={flt.tm} maxLength={60} autoComplete="off" spellCheck={false} onChange={(e) => typeFlt({ tm: e.target.value })} />
                </label>
              )}
              {has.time && range(rw.finTime, "tmin", "tmax", "1:30:00")}
              {has.pace && range(w.pace, "pmin", "pmax", "5:00")}
              {has.st && (
                <div className="rs-fl">
                  <span className="rs-fk">{rw.status}</span>
                  <div className="rs-seg rs-st" role="group" aria-label={rw.status}>
                    {([["", w.allG], ["fin", rw.finished], ["dnf", rw.dnf]] as const).map(([x, label]) => (
                      <button key={x || "all"} type="button" aria-pressed={flt.st === x} onClick={() => pressFlt({ st: x })}>{label}</button>
                    ))}
                  </div>
                </div>
              )}
              <label className="rs-fl rs-sel rs-sortsel">
                <span className="rs-fk">{w.sortBy}</span>
                <select value={sortBy} onChange={(e) => { setSort(e.target.value); setDir(dirOn); restart(); }}>
                  {sorts.map((x) => <option key={x} value={x}>{sortName(x, w, contest.team, st)}</option>)}
                </select>
              </label>
              <div className="rs-fl">
                <span className="rs-fk">{w.order}</span>
                <div className="rs-seg rs-dir" role="group" aria-label={w.order}>
                  {([["asc", w.asc], ["desc", w.desc]] as const).map(([x, label]) => (
                    <button key={x} type="button" aria-pressed={dirOn === x} onClick={() => { setSort(sortBy); setDir(x); restart(); }}>{label}</button>
                  ))}
                </div>
              </div>
              {onN > 0 && <button type="button" className="rs-clear" onClick={clearFilters}>{w.clear}</button>}
            </div>
          </div>
        )}
        {!query && <Numbers st={st} w={w} />}

        {loading ? <p className="rs-note" role="status">{w.loading}</p> : failed ? (
          <>
            <p className="rs-note" role="alert">{netSay(w.errLoad, page?.bad)}</p>
            <button type="button" className="rs-more" onClick={() => { setPg(null); setAgain((n) => n + 1); }}>{w.retry}</button>
          </>
        ) : (
          <p className="rs-count" aria-live="polite">{shown.length === 0 && query ? w.noMatch : ""}</p>
        )}

        {shown.length > 0 && (
          <div className={`rs-table${query ? "" : " rs-wide"}`} style={query ? undefined : ({ "--rs-cols": gridCols } as CSSProperties)}>
            {/* the columns' names, on a wide screen only (the rows carry every column there): each one sorts */}
            {!query && (
              <div className="rs-hrow" role="table" aria-label={w.sortBy}>
                <div className="rs-hrow-r" role="row">
                  {head("finish", w.place, true)}{head("name", contest.team ? w.team : w.name, true)}
                  {cols.map((x) => head(x, legName(x, w)))}
                  {chip && head(CHIP_SORT, w.chip)}
                  {gunCol && head("gt", w.gun)}
                  {paced && head("p", w.pace)}
                  {lapped && head("lc", w.lapsC)}
                  {head("t", chip ? w.gun : w.finish)}
                  <span role="columnheader" className="rs-c">{w.behind}</span><span aria-hidden="true" />
                </div>
              </div>
            )}
            <List shown={shown} open={open} toggle={toggle} contests={contests} stats={stats} label={!!query}
              sort={query ? "finish" : sortBy} legSort={legSort} cols={cols} chip={!query && chip} gun={gunCol} paced={!query && paced} lapped={!query && lapped}
              allLegs={allLegs} w={w} locale={locale} uid={uid} claimUi={claimUi} cmpUi={cmpUi} />
          </div>
        )}
        {!!page?.bad && page.rows.length > 0 && !moreBusy && <p className="rs-note" role="alert">{netSay(w.errLoad, page?.bad)}</p>}
        {more && !loading && (
          <button type="button" className="rs-more" disabled={moreBusy} aria-busy={moreBusy || undefined} onClick={showMore}>{w.more}</button>
        )}
      </div>
      {pair && reg[pair[0]] && reg[pair[1]] && (
        <CompareDialog a={reg[pair[0]]} b={reg[pair[1]]} contests={contests} w={w} rw={rw} locale={locale} onClose={() => setPair(null)} />
      )}
    </section>
  );
}

type ListProps = {
  shown: ShownRow[]; open: ReadonlySet<number>; toggle: (i: number) => void; contests: Map<string, RaceContest>;
  stats: Map<string, ContestStats>; label: boolean; cols: string[]; allLegs: string[]; w: ResultsWords; locale: string; uid: string;
  /** what the view is sorted by ("finish" in a search), and whether that is a leg, the chip or the gun time */
  sort: string; legSort: boolean;
  /** the table has a Chip time / a Gun time / a Pace / a Laps column (never in a search) */
  chip: boolean; gun: boolean; paced: boolean; lapped: boolean;
  claimUi: ClaimUi | null; cmpUi: CmpUi;
};
const List = memo(function List(p: ListProps) {
  if (!p.shown.length) return null;
  return (
    <ul className="rs-rows">
      {p.shown.map(({ row, place }) => (
        <Row key={row.i} row={row} place={place} open={p.open.has(row.i)} toggle={p.toggle} contest={p.contests.get(row.k)}
          stats={p.stats.get(row.k)} label={p.label} sort={p.sort} legSort={p.legSort} cols={p.cols} chip={p.chip} gun={p.gun} paced={p.paced} lapped={p.lapped} allLegs={p.allLegs} w={p.w} locale={p.locale} uid={p.uid}
          claimUi={p.open.has(row.i) ? p.claimUi : null} cmpUi={p.open.has(row.i) ? p.cmpUi : null} />
      ))}
    </ul>
  );
});

type RowProps = {
  row: RaceRow; place: number | null; open: boolean; toggle: (i: number) => void; contest: RaceContest | undefined;
  stats: ContestStats | undefined; label: boolean; cols: string[]; allLegs: string[]; w: ResultsWords; locale: string; uid: string;
  sort: string; legSort: boolean; chip: boolean; gun: boolean; paced: boolean; lapped: boolean;
  /** the viewer's links and the ask, for an opened row only (null: signed out, or closed) */
  claimUi: ClaimUi | null;
  /** Compare, for an opened row only */
  cmpUi: CmpUi | null;
};
// A finisher's row: on a phone (and in a search) the place, the name, bib, age group, country and doubles partner, and one time - the
// sorted leg's (or the chip or gun time) when the view is sorted by it, else the finish; in the wide table also each leg's time,
// a run's chip time and pace, a lap race's laps, the finish and the gap.
const Row = memo(function Row({ row, place, open, toggle, contest, stats, label, sort, legSort, cols, chip, gun, paced, lapped, allLegs, w, locale, uid, claimUi, cmpUi }: RowProps) {
  const id = `${uid}r${row.i}`;
  const time = legSort ? sortTime(row, sort) || "—" : row.t;
  const co = countryOf(row);
  const sub = [row.b && w.bib(row.b), row.ag || (contest?.team ? w.team : ""), co && countryName(co, locale), withText(row, w)].filter(Boolean).join(" · ");
  const gap = label ? "" : behindFirst(row, stats);
  return (
    <li className={`rs-row${open ? " open" : ""}`}>
      <button id={id} type="button" className={`rs-row-b${legSort ? " rs-ls" : ""}`} aria-expanded={open} aria-controls={`${id}d`} onClick={() => toggle(row.i)}>
        <span className={`rs-place${place !== null && place <= 3 ? ` p${place}` : ""}`} dir="ltr">{place ?? "—"}</span>
        <span className="rs-row-tx">
          <strong><bdi>{row.n}</bdi></strong>
          <span className="rs-row-m">
            {sub && <bdi>{sub}</bdi>}
            {label && contest && <span className="rs-row-c">{contestName(contest, locale)}</span>}
          </span>
        </span>
        {cols.map((k) => (
          <span key={k} className={`rs-c rs-c-leg${sort === k ? " rs-c-on" : ""}`} dir="ltr">{row.legs.find((l) => l.k === k)?.time ?? ""}</span>
        ))}
        {chip && <span className={`rs-c rs-c-leg${sort === CHIP_SORT ? " rs-c-on" : ""}`} dir="ltr">{row.ct}</span>}
        {gun && <span className="rs-c rs-c-leg rs-c-on" dir="ltr">{row.gt}</span>}
        {paced && <span className={`rs-c rs-c-pace${sort === "p" ? " rs-c-on" : ""}`} dir="ltr">{row.p}</span>}
        {lapped && <span className={`rs-c rs-c-lc${sort === "lc" ? " rs-c-on" : ""}`} dir="ltr">{row.lc ?? ""}</span>}
        <bdi className={`rs-time rs-time-main${legSort ? "" : " rs-c-on"}`} dir="ltr">{time}</bdi>
        {legSort && <span className="rs-c rs-c-fin" dir="ltr">{row.t}</span>}
        {!label && <span className="rs-c rs-c-gap" dir="ltr">{gap}</span>}
        <ChevronIcon />
      </button>
      {open && <RowDetail row={row} contest={contest} stats={stats} allLegs={allLegs} w={w} locale={locale} id={`${id}d`} claimUi={claimUi} cmpUi={cmpUi} />}
    </li>
  );
});

// A finisher opened: the places (never "of N") and gaps, the finish against the average, the share of time on each leg, each
// leg's pace, time, places and gap to the field's average (the strongest marked), the certificate and the organiser's page.
function RowDetail({ row, contest, stats, allLegs, w, locale, id, claimUi, cmpUi }: { row: RaceRow; contest: RaceContest | undefined; stats: ContestStats | undefined; allLegs: string[]; w: ResultsWords; locale: string; id: string; claimUi: ClaimUi | null; cmpUi: CmpUi | null }) {
  const shares = legShares(row);
  const team = !!contest?.team;
  const gap = behindFirst(row, stats), gapAg = team ? "" : behindAgeFirst(row, stats);
  const ranks: [string, string][] = [];
  // a place alone, never "of N" (no head counts for customers, 2026-12-08)
  if (row.r !== null) ranks.push([w.overall, String(row.r)]);
  if (!team && row.g && row.gr !== null) ranks.push([w.gender, String(row.gr)]);
  const agRank = team ? "" : ageRank(row);
  if (agRank) ranks.push([w.ageGroup, agRank]);
  if (gap) ranks.push([w.behind, gap]);
  if (gapAg) ranks.push([w.behindAg, gapAg]);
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
  // a big run's own: the speed, the two halves, and the time of day the organiser gives (else worked out from the gun's)
  if (row.sp) facts.push([w.speed, row.sp, true]);
  if (row.h1) facts.push([w.h1, row.h1, true]);
  if (row.h2) facts.push([w.h2, row.h2, true]);
  const startAt = row.st || clock.start, finAt = row.ft || clock.finish;
  if (startAt) facts.push([w.startAt, startAt, true]);
  if (finAt) facts.push([w.finAt, finAt, true]);
  if (co) facts.push([w.nat, countryName(co, locale), false]);
  const vs = (d: number) => <span className={d < 0 ? "rs-up" : "rs-down"}>{(d < 0 ? w.faster : w.slower)(clockText(Math.abs(d)))}</span>;
  return (
    <div className="rs-det" id={id}>
      {ranks.length > 0 && (
        <dl className="rs-ranks">
          {ranks.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><bdi dir="ltr">{v}</bdi></dd></div>)}
        </dl>
      )}
      {dAvg !== null && <p className="rs-sum">{vs(dAvg)}</p>}
      {(row.tm || row.cl || row.w) && (
        <p className="rs-sum rs-pair">
          {[row.tm, row.cl, withText(row, w)].filter(Boolean).map((x, n) => <Fragment key={n}>{n ? " · " : ""}<bdi>{x}</bdi></Fragment>)}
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
            {shares.map((s) => <span key={s.k} style={{ inlineSize: `${(s.share * 100).toFixed(2)}%`, background: legColour(s.k, allLegs, contest?.legs) }} />)}
          </div>
          <ul className="rs-legend">
            {shares.map((s) => (
              <li key={s.k}><span className="rs-sw" style={{ background: legColour(s.k, allLegs, contest?.legs) }} />{legName(s.k, w)} <bdi dir="ltr">{Math.round(s.share * 100)}%</bdi></li>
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
            if (l.place !== null) bits.push(<span key="o">{w.overall} <bdi dir="ltr">{l.place}</bdi></span>);
            if (!team && l.agPlace !== null) bits.push(<span key="a">{w.ageGroup} <bdi dir="ltr">{l.agPlace}</bdi></span>);
            if (d !== null) bits.push(<span key="d">{vs(d)}</span>);
            if (l.cum) bits.push(<span key="c">{w.atMat} <bdi dir="ltr">{l.cum}</bdi></span>);
            return (
              <li key={l.k} className="rs-leg">
                <span className="rs-leg-n">
                  <span className="rs-sw" style={{ background: legColour(l.k, allLegs, contest?.legs) }} />{legName(l.k, w)}
                  {strong === l.k && <> <em className="rs-best">{w.best}</em></>}
                </span>
                {l.pace && <span className="rs-leg-p"><span className="rs-vh">{w.pace} </span><bdi dir="ltr">{l.pace}</bdi></span>}
                <bdi className="rs-leg-t" dir="ltr">{l.time}</bdi>
                {bits.length > 0 && <span className="rs-leg-r">{bits.flatMap((b, n) => (n ? [" · ", b] : [b]))}</span>}
                <Laps row={row} contest={contest} stats={stats} leg={l.k} colour={legColour(l.k, allLegs, contest?.legs)} w={w} />
              </li>
            );
          })}
        </ul>
      )}
      {cmpUi && (row.secs !== null || row.legs.length > 0) && (
        <div className="rs-cmpbox">
          <button type="button" className="rs-claim rs-cmpbtn" aria-pressed={cmpUi.on === row.i} onClick={() => cmpUi.pick(row.i)}><CompareIcon />{cmpUi.label}</button>
        </div>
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

/** The contest in numbers, over the filters: the fastest, the average finish and each leg's fastest (a race of more than
 *  five legs: none of them). No count of people (finishers, teams, women and men, nationalities): customers never see head
 *  counts (2026-12-08). */
function Numbers({ st, w }: { st: ContestStats | undefined; w: ResultsWords }) {
  if (!st || !st.n) return null;
  const card = (key: string, label: string, val: string, sub?: string) => (
    <div key={key} className="rs-stat"><span>{label}</span><strong dir="ltr">{val}</strong>{sub && <small><bdi>{sub}</bdi></small>}</div>
  );
  return (
    <div className="rs-stats">
      {st.win && card("win", w.fastest, st.win.t, st.win.n)}
      {st.avg !== null && card("avg", w.avgFinish, clockText(st.avg))}
      {columnLegs(st.legKs).map((k) => st.legs[k] && card(`l-${k}`, `${legName(k, w)} · ${w.fastest}`, st.legs[k].best.time, st.legs[k].best.name))}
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
  // the units in the page's language (full review 2026-12-24): each <bdi> takes its direction from its own words
  const lines = lapLines(row, contest, stats, leg, w.paceKm);
  if (!lines.length) return null;
  const len = lapsText(row.lp[leg].length, contest?.lpm[leg] ?? 0, { km: w.kmAt, m: w.mAt });
  return (
    <div className="rs-laps-w">
      <p className="rs-laps-h">{w.laps}{len && <> · <bdi>{len}</bdi></>}</p>
      <ol className="rs-laps">
        {lines.map((x) => (
          <li key={x.n} className="rs-lap">
            <span className="rs-lap-n">{w.lapN(x.n)}{x.fastest && <> <em className="rs-best">{w.fastLap}</em></>}</span>
            <span className="rs-lap-b" aria-hidden="true"><i style={{ inlineSize: `${(x.w * 100).toFixed(0)}%`, background: colour }} /></span>
            {x.pace && <bdi className="rs-lap-p">{x.pace}</bdi>}
            <bdi className="rs-lap-t" dir="ltr">{x.time}</bdi>
            {x.place !== null && <span className="rs-lap-r">{w.overall} <bdi dir="ltr">{x.place}</bdi></span>}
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
