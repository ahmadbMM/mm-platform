"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useL } from "@/i18n/TxProvider";
import { rainAny, rainWatch, type RainWindow } from "@/lib/rain-warning";

// The rain warning (lib/rain-warning.ts): amber with black words and a drawn warning sign, at the top of every page under
// the header (RainBand, in PageShell and HomePage) while any session's warning is on and, as a box, on a booking's ticket
// that is still ahead while its own session's is (TicketCard, `card`); its rules are in the frame's stylesheet (site.css),
// which every page that draws it has from its first download. The server hands it the warnings' moments (`windows`: the
// ones on or still to come) and whether it drew the warning itself (`drawn`), so the browser first draws what the server
// drew; from then on the browser's own clock brings it at the moment a warning starts and takes it away at the moment
// the last one ends, on a page left open as on one kept at the edge since before either.

const Sign = ({ size }: { size: number }) => (
  <svg className="mm-rain-sign" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
    <path d="M12 3.4 21.6 20H2.4L12 3.4Z" fill="currentColor" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
    <path className="mm-rain-mark" d="M12 9.4v5.4" fill="none" strokeWidth="2.2" strokeLinecap="round" />
    <circle className="mm-rain-dot" cx="12" cy="17.7" r="1.3" />
  </svg>
);

/** `card`: the box on a ticket, in place of the band across the page. */
export default function RainWarning({ windows, drawn, card = false }: { windows: readonly RainWindow[]; drawn: boolean; card?: boolean }) {
  const tx = useL();
  // the moments as one word: the same warnings in a new list (every drawing hands one) keep the same timer
  const at = windows.map((w) => `${w.f}:${w.u}`).join(",");
  const ws = useMemo<RainWindow[]>(() => (at ? at.split(",").map((p) => { const [f, u] = p.split(":").map(Number); return { f, u }; }) : []), [at]);
  // hears each start and each end, and the page coming back to the front (a phone's timers sleep with its screen)
  const hear = useCallback((fn: () => void) => {
    const stop = rainWatch(ws, fn);
    document.addEventListener("visibilitychange", fn);
    return () => { stop(); document.removeEventListener("visibilitychange", fn); };
  }, [ws]);
  const on = useSyncExternalStore(hear, () => rainAny(ws, Date.now()), () => drawn);
  if (!on) return null;
  return (
    <div className={card ? "mm-rain mm-rain-card" : "mm-rain"} role={card ? "note" : "status"} data-rain={card ? "card" : "page"}>
      <div className="mm-rain-in">
        <Sign size={card ? 24 : 30} />
        <p className="mm-rain-tx">
          <strong>{tx("Rain warning: ride slowly today", "تنبيه أمطار: يُرجى تخفيف السرعة اليوم")}</strong>
          <span>{tx("The circuit is wet from the rain. Do not speed today. Stay on the road as much as possible and avoid the coloured areas: they hold a lot of water and may be slippery.", "الحلبة مبتلة بسبب المطر. يُرجى عدم الإسراع اليوم، والبقاء على الطريق قدر الإمكان، والابتعاد عن المناطق الملوّنة: فيها ماء كثير وقد تكون زلقة.")}</span>
        </p>
      </div>
    </div>
  );
}
