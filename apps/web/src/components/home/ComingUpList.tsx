"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";

const SHOWN = 3;

/** The first three of the dates sent that are not over by the visitor's own clock: Home can be answered from a copy drawn
 *  minutes before, or hours while the site is down (lib/page-cache.ts), when the first of them was still ahead.
 *  `until`: when each is over (epoch ms). */
export default function ComingUpList({ title, items }: { title: string; items: { id: string; until: number; row: ReactNode }[] }) {
  const [now, setNow] = useState(0);
  useEffect(() => { const id = setTimeout(() => setNow(Date.now()), 0); return () => clearTimeout(id); }, []);
  const up = items.filter((x) => x.until > now).slice(0, SHOWN);
  if (!up.length) return null;
  return (
    <section className="hm-up" aria-labelledby="hm-up-h">
      <h2 id="hm-up-h">{title}</h2>
      <ul>{up.map((x) => <Fragment key={x.id}>{x.row}</Fragment>)}</ul>
    </section>
  );
}
