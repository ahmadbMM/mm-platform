"use client";

import { useEffect, useState } from "react";
import { arrivalBikes, type Arrival } from "@/lib/breakfast-arrival";
import { bfArrivalWords } from "./BfArrival.words";

/** On the breakfast pass, how riders arrive: read once the pass is on the page (its photo is no part of the list of
 *  sessions). A venue that has given nothing, or an answer that does not come, leaves the pass as it is. */
export default function BfArrival({ session, locale }: { session: string; locale: string }) {
  const [a, setA] = useState<Arrival | null>(null);
  useEffect(() => {
    const ctl = new AbortController();
    fetch(`/api/account/breakfast-arrival?s=${encodeURIComponent(session)}`, { credentials: "same-origin", signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Partial<Arrival> | null) => { if (d && Array.isArray(d.ticks)) setA(d as Arrival); })
      .catch(() => undefined);
    return () => ctl.abort();
  }, [session]);
  if (!a) return null;
  const w = bfArrivalWords(locale);
  const bikes = arrivalBikes(a, locale);
  return (
    <div className="tk-bfa">
      {a.photo && <img src={a.photo} alt={w.entrance} />}
      {bikes && <p className="tk-rt-k">{w.bikes}</p>}
      {bikes && <p className="tk-bfa-b"><bdi>{bikes}</bdi></p>}
      {a.ticks.length > 0 && (
        <ul className="tk-bfa-t">
          {a.ticks.map((k) => <li key={k}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>{w[k]}</li>)}
        </ul>
      )}
    </div>
  );
}
