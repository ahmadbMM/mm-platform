import type { ReactNode } from "react";
import { hasKindArt } from "@/lib/kind-theme";
import "./xp-app.css";
import "./xp-book.css";

// The ride on top of the booking steps (the owner's pick 35, 2026-12-25; the booking app's _stripHtml): one band in the
// kind's own colour and on its drawing, with its name, when it is, "2 of 3", Change (the kind's dates) and a mark per step
// along its foot. It stands where the step's short name, the bar and the large title stood; those are read by a screen
// reader alone (XpSteps, and the step's own h1). A kind with no drawing gets a plain band. From 900 px it heads the summary
// beside the steps. The kinds whose pages in the booking app have a head of their own keep the steps' head as it was.
const OWN: readonly string[] = ["snd96", "defe5k", "rm10k", "yoga", "ktri", "t100r", "ktbus", "paint", "farm", "arena", "blood"];
export const hasStrip = (kind: string): boolean => !OWN.includes(kind);

export type XpStripProps = {
  kind: string;
  name: string;
  /** The second line: the day and time, how many dates, or the place before a date is picked. */
  when: ReactNode;
  /** This step's place (0 first) of how many; `of` is "{0} of {1}". None where the steps are not counted. */
  at?: number; n?: number; of: string;
  change?: { href: string; label: string } | null;
};

export default function XpStrip({ kind, name, when, at = -1, n = 0, of, change }: XpStripProps) {
  const count = at >= 0 && n > 0;
  return (
    <div className={`xpb-strip xa-k ev-${kind}`}>
      {hasKindArt(kind) && <span className="k-art xpb-strip-art" aria-hidden="true" />}
      <p className="xpb-strip-h"><strong>{name}</strong>{count && <span className="xpb-strip-p" aria-hidden="true">{of.replace("{0}", String(at + 1)).replace("{1}", String(n))}</span>}</p>
      <div className="xpb-strip-l"><span className="xpb-strip-w">{when}</span>{change && <a className="xpb-change" href={change.href}>{change.label}</a>}</div>
      {count && <span className="xpb-strip-b" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} className={i <= at ? "on" : undefined} />)}</span>}
    </div>
  );
}

/** Every step's name for a screen reader, the current one marked, where the strip shows only the count. */
export function XpStepsSaid({ names, at, of }: { names: readonly string[]; at: number; of: string }) {
  return (
    <div className="mm-sr" role="group" aria-label={of.replace("{0}", String(at + 1)).replace("{1}", String(names.length))} data-step={at + 1} data-steps={names.length}>
      <ol>{names.map((x, k) => <li key={k} aria-current={k === at ? "step" : undefined}>{x}</li>)}</ol>
    </div>
  );
}
