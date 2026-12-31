"use client";

import "./xp-book.css";
import type { ReactNode } from "react";
import { Ic } from "@/components/experiences/BookIcons";
import type { SavedRider, XpPartyRider } from "@/lib/booking-xp";

// Who is coming, ticked from the riders the account keeps (the owner's pick XK03-B, 2026-12-01: "booking = ticking who
// is coming"), on a ride with bikes that takes several riders on one account (a circuit night). The account holder
// leads as "You" with their saved height; then each saved rider as a row - name, height, usual bike type - ticked to
// bring them; then the riders added here, each kept on the account once the booking is made. A ticked row unfolds to
// its answers for THIS booking (the booking steps' own height box and bike type pills, handed in as `fields`, so the
// prices, the info pop-up and the Kids rule are theirs), with Remove on a saved or an added rider. At the account's
// allowance every unticked box and "Add rider" rest, and say nothing more (XG14). A rider never reads a frame size
// here: only the height they gave.
export type XpRider = SavedRider;

export type XpRidersProps = {
  /** The riders of this booking, in the list's order (lib/booking-xp.ts orderRiders): the ticked ones. */
  riders: readonly XpPartyRider[];
  saved: readonly SavedRider[];
  /** The connected friends (lib/friends.ts), listed before the saved riders and marked with `friend`; My Account removes them. */
  friends?: readonly SavedRider[];
  friend?: string;
  /** How many riders the account may still book on this date. */
  cap: number;
  /** The account holder's saved height, said on their row while they are not ticked. */
  height: number | null;
  /** The row that is unfolded, by its place among `riders`; -1 for none. */
  open: number;
  onOpen: (i: number) => void;
  words: { you: string; rider: string; add: string; remove: string; change: string; cm: string };
  typeName: (type: string) => string;
  /** A ticked rider's price where the date has one. */
  price?: (i: number) => ReactNode;
  /** A ticked rider's answers: the name of one added here, the height, the bike type. */
  fields: (i: number) => ReactNode;
  onYou: (on: boolean) => void;
  onSaved: (r: SavedRider, on: boolean) => void;
  onAdd: () => void;
  /** A rider added here leaves the list. */
  onDrop: (i: number) => void;
  /** A saved rider is asked to be removed from the account (the caller confirms first). */
  onRemove: (r: SavedRider) => void;
};

export default function XpRiders({ riders, saved, friends = [], friend, cap, height, open, onOpen, words, typeName, price, fields, onYou, onSaved, onAdd, onDrop, onRemove }: XpRidersProps) {
  const atCap = riders.length >= cap;
  const meta = (h: string | number | null, type: string | null, pal?: string) => {
    const parts = [pal ? <span key="f">{pal}</span> : null, h ? <bdi key="h">{h} {words.cm}</bdi> : null, type ? <span key="t">{typeName(type)}</span> : null].filter(Boolean);
    return parts.length ? <span className="xpb-rd-m">{parts.map((p, n) => <span key={n}>{n > 0 && " · "}{p}</span>)}</span> : null;
  };
  const row = (key: string, name: string, m: ReactNode, i: number, tick: (on: boolean) => void, remove: (() => void) | null) => {
    const on = i >= 0;
    const isOpen = on && open === i;
    return (
      <li key={key} className={`xpb-rd${on ? " on" : ""}`} data-rider={key}>
        <div className="xpb-rd-row">
          <label className="xpb-rd-tick">
            <input type="checkbox" checked={on} disabled={!on && atCap} onChange={(e) => tick(e.target.checked)} />
            <span className="xpb-rd-txt"><span className="xpb-rd-n">{name}</span>{m}</span>
          </label>
          {on && price && <span className="xpb-rd-p">{price(i)}</span>}
          {on && (
            <button type="button" className="xpb-rd-open" aria-expanded={isOpen} aria-controls={`bk-rb-${i}`} aria-label={`${words.change} · ${name}`} onClick={() => onOpen(isOpen ? -1 : i)}>
              <Ic name="go" size={18} className={`sx6-chev${isOpen ? " on" : ""}`} />
            </button>
          )}
        </div>
        {isOpen && (
          <div id={`bk-rb-${i}`} className="xpb-rd-body">
            {fields(i)}
            {remove && <button type="button" className="xpb-rd-rm" onClick={remove}>{words.remove}</button>}
          </div>
        )}
      </li>
    );
  };
  const youAt = riders.findIndex((r) => r.you);
  const you = youAt >= 0 ? riders[youAt] : null;
  return (
    <div className="xpb-riders">
      <ul className="xpb-rd-list">
        {row("you", words.you, you ? meta(you.height, you.type) : meta(height, null), youAt, onYou, null)}
        {[...friends, ...saved].map((s, n) => {
          const i = riders.findIndex((r) => r.sid === s.id);
          const r = i >= 0 ? riders[i] : null, pal = n < friends.length;
          return row(s.id, s.name, r ? meta(r.height, r.type, pal ? friend : undefined) : meta(s.heightCm, s.bikeType, pal ? friend : undefined), i, (on) => onSaved(s, on), pal ? null : () => onRemove(s));
        })}
        {riders.map((r, i) => (r.fresh ? row(`new-${i}`, r.name.trim() || `${words.rider} ${i + 1}`, meta(r.height, r.type), i, (on) => { if (!on) onDrop(i); }, () => onDrop(i)) : null))}
      </ul>
      <button type="button" className="xpb-rd-add" disabled={atCap} onClick={onAdd}><Ic name="plus" size={18} />{words.add}</button>
    </div>
  );
}
