"use client";

import { useEffect, useState } from "react";
import { t100Parts } from "@/lib/t100";

// The timer on the T100 card (the booking app's _t1CdHtml / _t1Tick): days and hours to the race weekend, on the last day
// hours and minutes, then "Race weekend is here"; no seconds (the owner's pick 77, 2026-12-30). The server draws it at its
// own clock; the browser takes over, and draws it again as each minute left goes by.
type Words = { aria: string; d: string; h: string; m: string; now: string };
export default function T100Timer({ at, first, w }: { at: number; first: number; w: Words }) {
  const [now, setNow] = useState(first);
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (t < at) id = setTimeout(tick, ((at - t) % 60_000) + 50); // just past the minute
    };
    id = setTimeout(tick, 0);
    return () => clearTimeout(id);
  }, [at]);
  if (now >= at) return <span className="t1h-now">{w.now}</span>;
  return (
    <span className="t1h-cd" role="timer" aria-label={w.aria}>
      {t100Parts(at, now).map(({ u, n }) => (
        <span key={u} className="t1h-c"><b dir="ltr" suppressHydrationWarning>{String(n).padStart(2, "0")}</b><span>{w[u]}</span></span>
      ))}
    </span>
  );
}
