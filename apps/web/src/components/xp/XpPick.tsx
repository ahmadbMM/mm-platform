"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Ic } from "@/components/experiences/BookIcons";
import Ltr from "@/components/site/Ltr";
import { mdtHref } from "@/lib/booking-draft";
import "./xp-app.css";

// The booking app's "Choose your ride" (its session-cards-grid under sess-day headings, round two; the owner's pick E-B,
// 2026-12-20): a kind's dates under their day, each a big card to pick - a radio with its tick, the time large, the
// kind's drawing along it as the app draws it - with an (i) beside it that opens that date's Details in a pop-up in the
// middle of the screen. Picking a date is picking its card, never a Book button a row: the app's Continue bar then
// names the day and time picked and goes on to that date's booking (its address on this site, the booking app's date
// for a kind it still books, the race's own registration in a new tab, its waitlist, or "Join the Community" for a
// members' date to anyone who is not one: lib/xp/kind-view.ts xpDateAct, unchanged). A date that cannot be picked
// (not open yet, fully booked with no waitlist, one the visitor already holds) says why in words and keeps its
// "Remind me" bell, and is passed over by the arrows. Nothing is picked for the visitor on a kind's own address; on
// a date's own address that date is picked, as the app opens on the date it was handed.
// A circuit's nights (the owner's pick 36, 2026-12-25) are one row each: the date on a tile at the start, its colour along the
// edge, the time beside it, the (i) and the tick at the end; two sessions of one day share its tile.
// The bar is the app's (mm-reg-foot): it floats at the screen's foot while the dates are on the screen and settles
// under the last one (position: sticky, so it never covers the footer). It is the one bar the owner allows at the foot.

export type XpPickItem = {
  id: string;
  /** The day the card is listed under: its key, its near word ("Today", drawn green) and the rest ("Sunday · 20 Dec"). */
  day: string; near: string | null; dayRest: string;
  /** The time, large; the day and time the bar says once it is picked. */
  time: string; barDay: string;
  /** The date's own name across the kind's drawing (every themed kind but the circuit's time slots), or null. */
  band: string | null;
  /** The date on its tile (a circuit night's row): its short weekday, day number and short month. */
  tile?: { dow: string; n: string; month: string };
  /** What the card says under the time: its status in words, the Members mark, its price where dates differ. */
  sub: ReactNode;
  /** A control beside the card (the "Remind me" bell of a date not open yet). */
  extra?: ReactNode;
  /** Where Continue goes once it is picked, and its words; no `go` when the card cannot be picked. */
  go?: { href: string; label: string; out?: boolean };
  /** The date's Details pop-up. */
  info: { title: string; rows: { k: string; label: string; value: ReactNode }[]; text?: string };
};

export type XpPickProps = {
  items: readonly XpPickItem[];
  /** The date picked when the page opens: the address' own date, when it can be picked. */
  picked: string | null;
  kind: string;
  /** The id of the heading the cards are labelled by. */
  labelledBy: string;
  words: { cont: string; details: string; close: string; chooseDate: string };
  rtl: boolean;
  /** The booking app's "Several dates" (its _mdtSwHtml, circuit nights only): the dates that may be ticked together
   *  (lib/booking-draft.ts mdtOk), at most `max`, and the switch's words. Absent, or under two dates: no switch. While it
   *  is on the cards are ticks, and Continue opens the first date's booking with the others in its address (?more=).
   *  `on`: the ones ticked as the page opens (?pick=), the switch on with them; `keep`: the ticks stay in the page's own
   *  address, so the booking's Back and Change, the phone's Back and a reload find them. */
  multi?: { ids: readonly string[]; max: number; label: string; on?: readonly string[]; keep?: boolean };
};

export default function XpPick({ items, picked, kind, labelledBy, words, rtl, multi }: XpPickProps) {
  // the dates ticked while "Several dates" is on, in the list's order (null: the switch is off)
  const [many, setMany] = useState<string[] | null>(() => { const on = items.map((x) => x.id).filter((id) => multi?.on?.includes(id)); return on.length ? on : null; });
  const [sel, setSel] = useState<string | null>(() => many?.[0] ?? (picked && items.some((x) => x.id === picked && x.go) ? picked : null));
  const mdtOn = !!multi && multi.ids.length > 1;
  const tickable = (id: string) => !!multi && multi.ids.includes(id);
  // a date can be ticked now, or its tick taken off
  const canTick = (id: string) => tickable(id) && (!!many?.includes(id) || (many?.length ?? 0) < (multi?.max ?? 0));
  const setSwitch = () => {
    if (many) { setSel(many[0] ?? null); setMany(null); return; }
    // a date that cannot be one of several (a waitlist, a session for one gender) leaves the bar with the switch
    const first = sel && tickable(sel) ? sel : null;
    setSel(first); setMany(first ? [first] : []);
  };
  const tick = (id: string) => {
    if (!many || !canTick(id)) return;
    const on = many.includes(id);
    const next = items.map((x) => x.id).filter((x) => (x === id ? !on : many.includes(x)));
    setMany(next); setSel(next[0] ?? null);
  };
  const [info, setInfo] = useState<XpPickItem | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const keep = !!multi?.keep, ticked = many?.join(",") ?? "";
  useEffect(() => {
    if (!keep) return;
    try {
      const u = new URL(window.location.href);
      if ((u.searchParams.get("pick") ?? "") === ticked) return;
      if (ticked) u.searchParams.set("pick", ticked); else u.searchParams.delete("pick");
      window.history.replaceState(window.history.state, "", u.toString());
    } catch { /* ticked again by hand */ }
  }, [keep, ticked]);
  const can = items.filter((x) => x.go && (!many || canTick(x.id)));
  const stop = sel ?? can[0]?.id ?? null; // the one radio Tab reaches (roving tabindex); it reaches every tick that can be set
  const cur = items.find((x) => x.id === sel) ?? null;

  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (info && !d.open) d.showModal();
    if (!info && d.open) d.close();
  }, [info]);

  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = e.key;
    const fwd = k === "ArrowDown" || k === (rtl ? "ArrowLeft" : "ArrowRight");
    const back = k === "ArrowUp" || k === (rtl ? "ArrowRight" : "ArrowLeft");
    if (!fwd && !back && k !== "Home" && k !== "End") return;
    if (!can.length) return;
    // only a date's own card answers the arrows: never its Details button nor the reminder's pop-up inside the group
    const role = (e.target as HTMLElement).getAttribute("role");
    if (role !== "radio" && role !== "checkbox") return;
    e.preventDefault();
    const at = can.findIndex((x) => x.id === (many ? (e.target as HTMLElement).dataset.id : sel ?? (e.target as HTMLElement).dataset.id));
    const next = k === "Home" ? 0 : k === "End" ? can.length - 1 : at < 0 ? 0 : (at + (fwd ? 1 : -1) + can.length) % can.length;
    const id = can[next].id;
    // ticks: the arrows move the focus alone (Space ticks); a radio group picks as it moves
    if (!many) setSel(id);
    document.getElementById(`xa-c-${id}`)?.focus();
  };
  const open = (x: XpPickItem, el: HTMLElement) => { opener.current = el; setInfo(x); };
  const shut = () => { setInfo(null); opener.current?.focus(); };

  const days: { day: string; near: string | null; rest: string; list: XpPickItem[] }[] = [];
  for (const x of items) {
    const last = days[days.length - 1];
    if (last && last.day === x.day) last.list.push(x);
    else days.push({ day: x.day, near: x.near, rest: x.dayRest, list: [x] });
  }

  return (
    <div className="xa-pick" data-kind={kind}>
      {mdtOn && (
        <p className="xa-mdt">
          <button type="button" id="xa-mdt-sw" className={`xa-mdt-sw${many ? " on" : ""}`} aria-pressed={!!many} onClick={setSwitch}>
            <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><rect x="3" y="4.5" width="14" height="12" rx="2" /><path d="M3 8.5h14M7 2.8v3.4M13 2.8v3.4" /></svg>
            <span>{multi!.label}</span>
          </button>
        </p>
      )}
      <div className={`xa-days${items[0]?.tile ? " dt" : ""}`} role={many ? "group" : "radiogroup"} aria-labelledby={labelledBy} onKeyDown={keys}>
        {days.map((d) => {
          const tile = d.list[0].tile;
          const rows = d.list.map((x) => {
            const on = many ? many.includes(x.id) : x.id === sel;
            // with ticks: a date that cannot be one of several, or past the eight, cannot be ticked now
            const off = !x.go || (!!many && !canTick(x.id));
            return (
              <div key={x.id} className={`xa-wrap${off ? " off" : ""}`} data-session={x.id}>
                <button type="button" id={`xa-c-${x.id}`} role={many ? "checkbox" : "radio"} aria-checked={on} aria-disabled={off || undefined} tabIndex={(many ? !off : x.id === stop) ? 0 : -1} data-id={x.id}
                  aria-labelledby={`xa-d-${d.day} xa-t-${x.id}`} aria-describedby={x.sub ? `xa-s-${x.id}` : undefined}
                  className={`xa-card ev-${kind}${x.band ? " has-band" : ""}${on ? " on" : ""}`} onClick={() => { if (many) tick(x.id); else if (x.go) setSel(x.id); }}>
                  {x.band && <><span className="k-art xa-band" aria-hidden="true" /><span className="xa-band-t" aria-hidden="true">{x.band}</span></>}
                  {tile && d.near && <span className="xa-near" aria-hidden="true">{d.near}</span>}
                  <span className="xa-card-head">
                    <span className="xa-card-time" id={`xa-t-${x.id}`}><Ltr>{x.time}</Ltr></span>
                    {x.go && !(many && off) && <span className="xa-tick" aria-hidden="true"><svg viewBox="0 0 12 12" width="14" height="14"><path d="M2.5 6.2l2.3 2.3 4.7-5" /></svg></span>}
                  </span>
                  {x.sub && <span className="xa-card-sub" id={`xa-s-${x.id}`}>{x.sub}</span>}
                  {!tile && <span className="k-art xa-motif" aria-hidden="true" />}
                </button>
                <button type="button" className="xa-i" aria-haspopup="dialog" aria-label={`${words.details} · ${x.info.title}`} onClick={(e) => open(x, e.currentTarget)}><Ic name="info" size={20} /></button>
                {x.extra && <span className="xa-extra">{x.extra}</span>}
              </div>
            );
          });
          const h = <h3 className={tile ? "mm-sr" : "xa-day-h"} id={`xa-d-${d.day}`}>{d.near && <><strong>{d.near}</strong> · </>}{d.rest}</h3>;
          return tile ? (
            <div key={d.day} className={`xa-day xa-dt${rows.length === 1 ? " one" : ""}`}>
              {h}
              <span className="xa-dt-d" aria-hidden="true"><span>{tile.dow}</span><b>{tile.n}</b><span>{tile.month}</span></span>
              <div className="xa-dt-l">{rows}</div>
            </div>
          ) : <div key={d.day} className="xa-day">{h}<div className="xa-day-list">{rows}</div></div>;
        })}
      </div>

      <div className={`xa-bar${cur ? " has-sum" : ""}`} data-bar="continue">
        {cur && (many && many.length > 1
          ? <div className="xa-bar-sum"><span>{multi!.label}</span><strong><bdi dir="ltr">{many.length}</bdi></strong></div>
          : <div className="xa-bar-sum"><span>{cur.barDay}</span><strong><Ltr>{cur.time}</Ltr></strong></div>)}
        {cur?.go
          ? <a className="xa-go xp-go" href={many && many.length > 1 ? mdtHref(cur.go.href, many.slice(1)) : cur.go.href} {...(cur.go.out ? { target: "_blank", rel: "noopener" } : {})}>{cur.go.label}</a>
          : <button type="button" className="xa-go" disabled>{words.cont}</button>}
      </div>

      <dialog ref={dlg} className="xa-dlg" aria-labelledby="xa-dlg-t" onClose={() => { if (info) shut(); }} onClick={(e) => { if (e.target === e.currentTarget) shut(); }}>
        {info && (
          <div className="xa-dlg-in">
            <p className="xa-dlg-k">{words.details}</p>
            <h2 className="xa-dlg-t" id="xa-dlg-t">{info.info.title}</h2>
            <button type="button" className="xa-dlg-x" aria-label={words.close} onClick={shut}><Ic name="close" size={20} /></button>
            {info.info.rows.length > 0 && (
              <dl className="xa-dlg-rows">{info.info.rows.map((r) => <div key={r.k} data-row={r.k}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl>
            )}
            {info.info.text && <p className="xa-dlg-p">{info.info.text}</p>}
            <div className="xa-dlg-acts">
              {info.go && (!many || canTick(info.id)) && <button type="button" className="xa-go" onClick={() => { const id = info.id; setInfo(null); if (!many) setSel(id); else if (!many.includes(id)) tick(id); requestAnimationFrame(() => document.getElementById(`xa-c-${id}`)?.focus()); }}>{words.chooseDate}</button>}
              <button type="button" className="xa-btn2" onClick={shut}>{words.close}</button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
