"use client";

import { useEffect, useState } from "react";
import { t100Parts } from "@/lib/t100";

// The timer on Home's T100 card (the booking app's _t1CdHtml / _t1Tick): days, hours, minutes and seconds to the race
// weekend, then "Race weekend is here". The server draws it at its own clock; the browser takes over each second.
type Words = { aria: string; d: string; h: string; m: string; s: string; now: string };
export default function T100Timer({ at, first, w }: { at: number; first: number; w: Words }) {
  const [now, setNow] = useState(first);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const start = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => { clearTimeout(start); clearInterval(id); };
  }, []);
  if (now >= at) return <span className="t1h-now">{w.now}</span>;
  const names = [w.d, w.h, w.m, w.s];
  return (
    <span className="t1h-cd" role="timer" aria-label={w.aria}>
      {t100Parts(at, now).map((v, i) => (
        <span key={i} className="t1h-c"><b dir="ltr" suppressHydrationWarning>{String(v).padStart(2, "0")}</b><span>{names[i]}</span></span>
      ))}
    </span>
  );
}
