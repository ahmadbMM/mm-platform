"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import { ArrowIcon } from "@/components/site/Icons";
import { SearchIcon } from "./ResultView";
import { RaceThumb, StarIcon, postFav } from "./RaceBits";
import { T } from "./Results.text";
import { sportName, type RrWords } from "./ResultsRework.words";
import { withVia, type Via } from "@/lib/race-news";
import {
  NO_MENUS, filterPosts, groupPosts, menuOptions, menuPosts, metaLine, pick, readSearch, resultDate, resultHref, resultRowHref, searchText, titleOf,
  type FinisherHit, type PostMenus, type ResultCard, type Sport,
} from "@/lib/results";
import { lostSignal, netSay } from "@/lib/net-words";

// Results > Races (micromobility.sa/results; the user's pick of 2026-12-08), reworked on 2026-12-10 (the user: "make all
// results searchable by a master search and an inner search inside each race, add more filters and categorizations ... a
// massive rework and enhacement on this page and the results page that shows to the customers too"; the owner's picks:
// compact rows by year, four menus, Races and Finishers tabs, a favourites group on top; the booking app's
// rider-results.js; rentals migration 20261210220000):
//   - a race is a compact row: its small picture (else its sport's icon on a tile), its title, one line "Sport · City ·
//     date" (the event and the date for a race that names neither), "Your result" on one the account ran in, a star and
//     a chevron. It opens the race's page (/results?id=N) as before.
//   - the rows sit under their years, the newest first, the races without a date last; the starred ones in a Favourites
//     group above the years and not again under their year. The star stars the race at once (/api/account/results/fav)
//     and goes back when the database refuses.
//   - four menus over the list: Sport, Year, Organiser, City, each from the races present, each with All; they combine,
//     and narrow the Finishers to the races they leave. A menu no race has a value for is not drawn. Undated races go
//     last under "Other".
//   - the master search over the menus. From two letters (or a bib's digits) two tabs, never with a count: Races (the
//     races whose title, event, organiser, city or sport hold every word, in either language) and Finishers (a name, team
//     or bib in every race: /api/account/results/search, asked once the typing rests, an answer to an older search
//     dropped). A finisher opens its race's board on that row. "Type more to narrow" when there are others.
// A database before the rework (no card names a sport, none says whether it is a favourite): the Year menu and the races'
// own search alone, no star and no Finishers; a database that loses a function on the way hides that part.
// No count of people anywhere (the owner's rule).
export type RacesWords = { find: string; none: string };
type Hits = { q: string; rows: FinisherHit[]; more: boolean; bad: boolean | "offline" };

export default function RacesList({ list, w, rw, sports, via = "menu" }: { list: ResultCard[]; w: RacesWords; rw: RrWords; sports: Record<Sport, string>; via?: Via }) {
  const locale = useTxLocale();
  const tw = useLocalize(T);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"races" | "fin">("races");
  const [menus, setMenus] = useState<PostMenus>(NO_MENUS);
  const [favs, setFavs] = useState<ReadonlySet<number>>(() => new Set(list.filter((c) => c.fav === true).map((c) => c.id)));
  const [noFav, setNoFav] = useState(false);
  const [noFin, setNoFin] = useState(false);
  const [hits, setHits] = useState<Hits | null>(null);
  const busy = useRef(new Set<number>());
  const rework = useMemo(() => list.some((c) => c.rework), [list]);
  const starOk = !noFav && list.some((c) => c.fav !== null);
  const opts = useMemo(() => menuOptions(list, locale), [list, locale]);
  const ask = searchText(q);
  const tabs = rework && !noFin && !!ask;
  const onFin = tabs && tab === "fin";

  // the finishers: asked once the typing rests, and an answer to a search that is no longer the one typed is dropped
  const seq = useRef(0);
  useEffect(() => {
    if (!onFin) return;
    const mine = ++seq.current;
    const t = setTimeout(() => {
      void (async () => {
        let body: unknown = null, status = 0, bad: Hits["bad"] = true;
        try {
          const res = await fetch("/api/account/results/search", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: ask }) });
          status = res.status;
          body = await res.json().catch(() => null);
        } catch (e) { if (lostSignal(e)) bad = "offline"; } // said below
        if (mine !== seq.current) return;
        if (body && typeof body === "object" && (body as { error?: unknown }).error === "absent") { setNoFin(true); return; }
        const a = readSearch(body);
        if (!a.ok && (a.error === "signin" || status === 401)) { window.location.reload(); return; }
        setHits(a.ok ? { q: ask, rows: a.rows, more: a.more, bad: false } : { q: ask, rows: [], more: false, bad });
      })();
    }, 300);
    return () => clearTimeout(t);
  }, [onFin, ask]);
  const found = onFin && hits && hits.q === ask ? hits : null;
  // the menus also narrow the finishers: only the races they leave
  const menuOn = !!(menus.sport || menus.year || menus.organiser || menus.city);
  const kept = useMemo(() => new Set(menuPosts(list, menus).map((c) => c.id)), [list, menus]);
  const foundRows = found ? (menuOn ? found.rows.filter((h) => kept.has(h.rid)) : found.rows) : [];

  const star = (id: number) => {
    if (busy.current.has(id)) return;
    busy.current.add(id);
    const to = !favs.has(id);
    const set = (on: boolean) => setFavs((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
    set(to);
    void postFav(id, to).then((a) => {
      busy.current.delete(id);
      if (a === "ok") return;
      set(!to);
      if (a === "absent") setNoFav(true);
      if (a === "signin") window.location.reload();
    });
  };

  const shown = useMemo(() => menuPosts(filterPosts(list, q, sports), menus), [list, q, sports, menus]);
  const groups = useMemo(() => groupPosts(shown, starOk ? favs : new Set<number>()), [shown, favs, starOk]);
  const menu = (key: keyof PostMenus, label: string, options: [string, string][]) => (
    <label className="rs-menu">
      <span>{label}</span>
      <select value={options.some(([k]) => k === menus[key]) ? menus[key] : ""} onChange={(e) => setMenus((m) => ({ ...m, [key]: e.target.value }))}>
        <option value="">{rw.all}</option>
        {options.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
      </select>
    </label>
  );
  const row = (c: ResultCard) => {
    const line = c.sport || c.city || c.cityAr
      ? [c.sport && sportName(c.sport, rw), pick(locale, c.city, c.cityAr), resultDate(c.date, locale)].filter(Boolean).join(" · ")
      : metaLine(c, locale);
    const on = favs.has(c.id);
    return (
      <li key={c.id} className={`rs-rw${starOk ? " rs-rw-star" : ""}`}>
        <Link className={`rs-item rs-cr${c.ran ? " mine" : ""}`} href={withVia(resultHref(c.id), via)}>
          <RaceThumb thumb={c.thumb} sport={c.sport} />
          <span className="rs-item-tx">
            <strong dir="auto">{titleOf(c, locale)}</strong>
            {line && <span className="rs-item-m"><bdi>{line}</bdi></span>}
          </span>
          {c.ran && <span className="rs-tag">{rw.yours}</span>}
          <ArrowIcon size={16} className="rs-go" />
        </Link>
        {starOk && (
          <button type="button" className={`rs-star${on ? " on" : ""}`} aria-pressed={on} aria-label={on ? rw.favDel : rw.favAdd} title={on ? rw.favDel : rw.favAdd} onClick={() => star(c.id)}>
            <StarIcon on={on} />
          </button>
        )}
      </li>
    );
  };

  // a menu is drawn only when a race has a value for it
  const menuBar = (opts.sports.length > 0 || opts.years.length > 0 || opts.organisers.length > 0 || opts.cities.length > 0) && (
    <div className="rs-menus">
      {opts.sports.length > 0 && menu("sport", rw.sport, opts.sports.map((s) => [s, sportName(s, rw)]))}
      {opts.years.length > 0 && menu("year", rw.year, opts.years.map((y) => [String(y), String(y)]))}
      {opts.organisers.length > 0 && menu("organiser", rw.organiser, opts.organisers.map((o) => [o.k, o.name]))}
      {opts.cities.length > 0 && menu("city", rw.city, opts.cities.map((o) => [o.k, o.name]))}
    </div>
  );

  return (
    <div className="rs-races">
      <label className="rs-find">
        <SearchIcon size={18} />
        <span className="rs-sr">{rework ? rw.findAll : w.find}</span>
        <input dir="auto" type="search" value={q} placeholder={rework ? rw.findAll : w.find} maxLength={80} autoComplete="off" spellCheck={false} enterKeyHint="search" onChange={(e) => setQ(e.target.value)} />
      </label>
      {tabs && (
        <div className="rs-seg rs-stabs" role="group" aria-label={rework ? rw.findAll : w.find}>
          <button type="button" aria-pressed={!onFin} onClick={() => setTab("races")}>{rw.races}</button>
          <button type="button" aria-pressed={onFin} onClick={() => setTab("fin")}>{rw.finishers}</button>
        </div>
      )}
      {menuBar}
      {onFin ? (
        !found ? <p className="rs-note" role="status">{tw.loading}</p>
          : found.bad ? <p className="rs-note" role="alert">{netSay(tw.errLoad, found.bad)}</p>
            // the menus narrow only the 40 the search sent: when none of those is in the races kept but there were more,
            // "no finisher" would be false, so it asks for more letters (full review 2026-12-24, web-components15-2)
            : foundRows.length === 0 ? <p className="rs-note" role="status">{menuOn && found.more ? rw.typeMore : rw.noFin}</p> : (
              <>
                <ul className="rs-list rs-hits">
                  {foundRows.map((h) => (
                    <li key={`${h.rid}:${h.row}`}>
                      <Link className="rs-item rs-hit" href={withVia(resultRowHref(h.rid, h.row), via)}>
                        <span className="rs-item-tx">
                          <strong><bdi>{h.n}</bdi></strong>
                          <span className="rs-item-m"><bdi>{pick(locale, h.title, h.titleAr)}</bdi>{h.b && <> · <bdi>{tw.bib(h.b)}</bdi></>}</span>
                        </span>
                        {h.t && <bdi className="rs-time" dir="ltr">{h.t}</bdi>}
                        <ArrowIcon size={16} className="rs-go" />
                      </Link>
                    </li>
                  ))}
                </ul>
                {found.more && <p className="rs-note rs-narrow" role="status">{rw.typeMore}</p>}
              </>
            )
      ) : (
        <>
          {shown.length === 0 ? <p className="rs-note" role="status">{w.none}</p> : (
            <>
              {groups.fav.length > 0 && (
                <section className="rs-grp" aria-label={rw.favs}>
                  <h2 className="rs-yr rs-yr-fav"><StarIcon on size={16} />{rw.favs}</h2>
                  <ul className="rs-list">{groups.fav.map(row)}</ul>
                </section>
              )}
              {groups.years.map((g) => (
                <section key={g.year ?? "none"} className="rs-grp" aria-label={g.year === null ? rw.sp_other : String(g.year)}>
                  <h2 className="rs-yr">{g.year === null ? rw.sp_other : <bdi dir="ltr">{g.year}</bdi>}</h2>
                  <ul className="rs-list">{g.items.map(row)}</ul>
                </section>
              ))}
            </>
          )}
        </>
      )}
    </div>
  );
}
