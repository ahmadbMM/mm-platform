"use client";

import { useRef, useState } from "react";
import { postFav, StarIcon } from "./RaceBits";

// The star on the top of a race (the Results rework, 2026-12-10; the booking app's rider-results.js): the race as a
// favourite of the account's, at once and taken back when the database refuses. Not drawn on a database without
// favourites.
export default function FavStar({ rid, fav, add, del }: { rid: number; fav: boolean; add: string; del: string }) {
  const [on, setOn] = useState(fav);
  const [gone, setGone] = useState(false);
  const busy = useRef(false);
  if (gone) return null;
  const toggle = () => {
    if (busy.current) return;
    busy.current = true;
    const to = !on;
    setOn(to);
    void postFav(rid, to).then((a) => {
      busy.current = false;
      if (a === "ok") return;
      setOn(!to);
      if (a === "absent") setGone(true);
      if (a === "signin") window.location.reload();
    });
  };
  return (
    <button type="button" className={`rs-star rs-star-top${on ? " on" : ""}`} aria-pressed={on} aria-label={on ? del : add} title={on ? del : add} onClick={toggle}>
      <StarIcon on={on} size={22} />
    </button>
  );
}
