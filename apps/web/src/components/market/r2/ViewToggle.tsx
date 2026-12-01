"use client";

import { useLocalize } from "@/i18n/TxProvider";
import { T as W } from "../w1.text";
import "../r2.css";
import { setMkView, useMkView, type MkView } from "./store";

// The grid or rows switch beside Sort on the browse page (round 2, K01-A): rows put the photo at the start and the
// details beside it. The choice is kept in this browser.
const ICON: Record<MkView, string> = {
  grid: "M4.4 4.4h6v6h-6zM13.6 4.4h6v6h-6zM4.4 13.6h6v6h-6zM13.6 13.6h6v6h-6z",
  rows: "M4.4 5h5.2v5.2H4.4zM4.4 13.8h5.2V19H4.4zM12.4 6.4h7.2M12.4 9h4.6M12.4 15.2h7.2M12.4 17.8h4.6",
};

export default function ViewToggle() {
  const w = useLocalize(W);
  const view = useMkView();
  return (
    <div className="mk-r2-view" role="group" aria-label={w.view}>
      {(["grid", "rows"] as const).map((v) => (
        <button key={v} type="button" aria-pressed={view === v} aria-label={v === "grid" ? w.viewGrid : w.viewRows} title={v === "grid" ? w.viewGrid : w.viewRows} onClick={() => setMkView(v)}>
          <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <path d={ICON[v]} />
          </svg>
        </button>
      ))}
    </div>
  );
}
