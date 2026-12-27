"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { useL } from "@/i18n/TxProvider";
import { RAIN_UNTIL, rainNow } from "@/lib/rain-warning";

// The rain warning (lib/rain-warning.ts): amber with black words and a drawn warning sign, at the top of every page under
// the header (PageShell, HomePage) and, as a box, on every booking's ticket that is still ahead (TicketCard, `card`);
// its rules are in the frame's stylesheet (site.css), which every page that draws it has from its first download.
// The layout says whether the page was drawn with it (RainProvider), so the browser first draws what the server drew;
// from then on the browser's own clock takes it away at the hour it ends, on a page left open as on one kept at the
// edge since before it.

const Drawn = createContext(false);

/** Whether the server drew the warning (lib/rain-warning.ts rainDrawn), for everything under the layout. */
export function RainProvider({ on, children }: { on: boolean; children: ReactNode }) {
  return <Drawn.Provider value={on}>{children}</Drawn.Provider>;
}

// Hears the hour the warning ends, and the page coming back to the front (a phone's timers sleep with its screen).
const hear = (fn: () => void) => {
  const left = RAIN_UNTIL - Date.now();
  const id = left > 0 ? setTimeout(fn, Math.min(left + 500, 2 ** 31 - 1)) : undefined;
  document.addEventListener("visibilitychange", fn);
  return () => { clearTimeout(id); document.removeEventListener("visibilitychange", fn); };
};

const Sign = ({ size }: { size: number }) => (
  <svg className="mm-rain-sign" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
    <path d="M12 3.4 21.6 20H2.4L12 3.4Z" fill="currentColor" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
    <path className="mm-rain-mark" d="M12 9.4v5.4" fill="none" strokeWidth="2.2" strokeLinecap="round" />
    <circle className="mm-rain-dot" cx="12" cy="17.7" r="1.3" />
  </svg>
);

/** `card`: the box on a ticket, in place of the band across the page. */
export default function RainWarning({ card = false }: { card?: boolean }) {
  const tx = useL();
  const drawn = useContext(Drawn);
  const on = useSyncExternalStore(hear, () => drawn && rainNow(Date.now()), () => drawn);
  if (!on) return null;
  return (
    <div className={card ? "mm-rain mm-rain-card" : "mm-rain"} role={card ? "note" : "status"} data-rain={card ? "card" : "page"}>
      <div className="mm-rain-in">
        <Sign size={card ? 24 : 30} />
        <p className="mm-rain-tx">
          <strong>{tx("Rain warning: ride slowly today", "تنبيه أمطار: خفّف سرعتك اليوم")}</strong>
          <span>{tx("The circuit is wet from the rain. Do not speed today. Stay on the road as much as possible and avoid the coloured areas: they hold a lot of water and may be slippery.", "الحلبة مبتلة بسبب المطر. لا تسرع اليوم. ابقَ على الطريق قدر الإمكان وتجنب المناطق الملوّنة، ففيها ماء كثير وقد تكون زلقة.")}</span>
        </p>
      </div>
    </div>
  );
}
