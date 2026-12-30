"use client";

import "./xp-book.css";
import type { KeyboardEvent, ReactNode } from "react";
import { Ic } from "@/components/experiences/BookIcons";
import type { BikeType } from "@/lib/booking";
import { radioKey, tabStop } from "@/lib/radio-keys";

// The bikes as pictures (the owner's pick 16, 2026-12-25; the booking app's bk-tiles): each type's picture, name and price,
// three to a row, a last row of one or two sharing its width, in one order (lib/xp/party.ts BIKE_ORDER). Waitlist stands
// where the price was on a full type; a type that cannot be picked is grey and says Full. One (i) beside the label opens
// every bike side by side in one pop-up, with who each is for and its own Choose, where each type had a pop-up of its
// own. No frame size is said. The pictures are small (320 by 200) and read as they come near the screen.
export const BIKE_IMG: Readonly<Record<string, { img: string; easy?: true }>> = { Hybrid: { img: "hybrid", easy: true }, Road: { img: "road" }, Mountain: { img: "mountain" }, Kids: { img: "kids" }, "Road Carbon": { img: "road-carbon" } };
export const bikeSrc = (name: string) => `/site/experiences/bikes/${name}.webp`;

function BikePic({ type }: { type: string }) {
  const b = BIKE_IMG[type];
  return (
    <span className={`xpb-pic${b ? "" : " own"}`} aria-hidden="true">
      {b ? <img src={bikeSrc(`${b.img}-s`)} width={320} height={200} alt="" loading="lazy" decoding="async" /> : <Ic name="bike" size={34} />}
    </span>
  );
}

export type BikeOption = { type: BikeType; name: string; /** Its price, Waitlist or Full; none on a free ride. */ price?: ReactNode; shut?: boolean; /** Shown in the comparison with nothing to choose. */ look?: true };

export function BikeTiles({ options, value, labelledBy, describedBy, invalid, rtl, onPick }: {
  options: readonly BikeOption[]; value: string; labelledBy: string; describedBy?: string; invalid?: boolean; rtl: boolean; onPick: (t: BikeType) => void;
}) {
  const last = options.length % 3, open = (o: BikeOption) => !o.shut || o.type === value;
  // never a tile that cannot be picked: the tab stop is one that may be chosen
  const stop = tabStop([...options], (o) => o.type === value, open);
  const keys = (e: KeyboardEvent<HTMLElement>) => {
    const ty = radioKey(e, rtl)?.dataset.ty, o = options.find((x) => x.type === ty);
    if (o && open(o)) onPick(o.type);
  };
  return (
    <div className="xpb-tiles" role="radiogroup" aria-labelledby={labelledBy} aria-describedby={describedBy} aria-invalid={invalid || undefined} onKeyDown={keys}>
      {options.map((o, i) => {
        const on = o.type === value, shut = !open(o), w = last && i >= options.length - last ? ` w${last}` : "";
        return (
          <button key={o.type} type="button" className={`bk-pill xpb-tile${w}${on ? " on" : ""}${shut ? " shut" : ""}`} role="radio" aria-checked={on} aria-disabled={shut || undefined}
            tabIndex={i === stop ? 0 : -1} data-ty={o.type} onClick={() => { if (!shut) onPick(o.type); }}>
            <BikePic type={o.type} />
            <span className="xpb-tile-t"><span className="bk-pill-n">{o.name}</span>{o.price && <span className="bk-pill-p">{o.price}</span>}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Every bike the rider is offered, side by side, inside the steps' own pop-up; one that is closed has no Choose, nor the Kids bike
 *  beside a rider past its height. */
export function BikeCompare({ options, info, bestFor, choose, onPick }: {
  options: readonly BikeOption[]; info: Readonly<Record<string, { level: string; good: string } | undefined>>; bestFor: string; choose: string; onPick: (t: BikeType) => void;
}) {
  return (
    <ul className="xpb-cmp">
      {options.filter((o) => BIKE_IMG[o.type]).map((o) => {
        const b = info[o.type];
        return (
          <li key={o.type} className={o.shut ? "shut" : undefined} data-ty={o.type}>
            <BikePic type={o.type} />
            <h3>{o.name}</h3>
            {b && <span className={`bk-level${BIKE_IMG[o.type].easy ? " easy" : ""}`}>{b.level}</span>}
            {b && <p><b>{bestFor}</b> {b.good}</p>}
            {o.price && <span className="xpb-cmp-p">{o.price}</span>}
            {!o.shut && !o.look && <button type="button" className="bk-btn2" aria-label={`${choose} · ${o.name}`} onClick={() => onPick(o.type)}>{choose}</button>}
          </li>
        );
      })}
    </ul>
  );
}
