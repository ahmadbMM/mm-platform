"use client";

import { useState } from "react";
import { birthBox, birthFromParts } from "@/lib/learn";

/** What is typed so far, read back from a value: a date (YYYY-MM-DD), or the parts as typed ("31/2/1990"). */
const partsOf = (value: string) => {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value), raw = iso ? null : /^(\d{0,2})\/(\d{0,2})\/(\d{0,4})$/.exec(value);
  return iso ? { d: String(+iso[3]), m: String(+iso[2]), y: iso[1] } : raw ? { d: raw[1], m: raw[2], y: raw[3] } : { d: "", m: "", y: "" };
};
/** Whether a value is a date rather than parts still being typed. */
export const isDob = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

/** A person's own birth date as three typed boxes (the booking app's dobFieldHtml; the owner, 2026-12-30, option 38): the
 *  number pad, the phone's birthday autofill, Arabic digits read. `onChange` hears YYYY-MM-DD once the three make a real
 *  date, "" while all are empty, and the parts as typed ("31/2/1990") in between, so the caller can say what is wrong
 *  (isDob). `onLeave` hears the same when the three are left with a year typed, not on the way from one box to the next. */
export default function DobBoxes({ idBase, value, onChange, onLeave, words, disabled, invalid, labelId, describedBy, className }: {
  idBase: string; value: string; onChange: (v: string) => void; onLeave: (v: string) => void; words: { day: string; month: string; year: string };
  disabled?: boolean; invalid?: boolean; labelId?: string; describedBy?: string; className: string;
}) {
  const [p, setP] = useState(() => partsOf(value));
  const valueOf = (n: typeof p) => { const v = birthFromParts(n.d, n.m, n.y); return v === "bad" ? `${n.d}/${n.m}/${n.y}` : v; };
  const box = (k: "d" | "m" | "y", max: number, label: string, fill: string) => (
    <label className="dob-part">
      <span>{label}</span>
      <input id={`${idBase}-${k}`} type="text" inputMode="numeric" maxLength={max} value={p[k]} autoComplete={fill} disabled={disabled}
        aria-invalid={invalid || undefined} aria-describedby={invalid ? describedBy : undefined}
        onChange={(e) => { const n = { ...p, [k]: birthBox(e.target.value, max) }; setP(n); onChange(valueOf(n)); }} />
    </label>
  );
  return (
    <div className={`${className} dob-boxes`} role="group" aria-labelledby={labelId} data-dob
      onBlur={(e) => { if (p.y && !e.currentTarget.contains(e.relatedTarget)) onLeave(valueOf(p)); }}>
      {box("d", 2, words.day, "bday-day")}{box("m", 2, words.month, "bday-month")}{box("y", 4, words.year, "bday-year")}
    </div>
  );
}
