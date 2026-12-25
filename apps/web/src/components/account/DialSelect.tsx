"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { dialOptions } from "@/lib/emergency";

// The dial-code picker of every phone box (the booking app's select[data-cc-named], UX round 2026-12-08): the list names
// its countries in the reader's language, "Egypt +20", Saudi Arabia first and again in its place, never Israel
// (lib/emergency.ts dialOptions). The closed box has room for the code alone, so each option reads "+20" until the
// picker is touched or focused, and its name with the code while it is open. The names are the browser's own, so the
// list is drawn once the page is up (the server draws +966 alone). Each option carries its names (data-n, data-en) for the
// search pop-up every country picker opens (components/site/CountrySearch.tsx).
const never = () => () => {};

type Props = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "value" | "onChange" | "children"> & {
  locale: string;
  value: string;
  onChange: (code: string) => void;
  /** Codes to list before the rest: the countries a number typed looks like (SignupFix.tsx likelyDials). */
  first?: string[];
};

export default function DialSelect({ locale, value, onChange, first, onFocus, onBlur, ...rest }: Props) {
  const onClient = useSyncExternalStore(never, () => true, () => false);
  const all = useMemo(() => (onClient ? dialOptions(locale) : [{ value: "+966", label: "+966", name: "", en: "", iso: "" }]), [onClient, locale]);
  const lead = (first ?? []).flatMap((c) => all.find((o) => o.value === c) ?? []);
  const dials = lead.length ? [...lead, ...all.filter((o) => !lead.includes(o))] : all;
  const [named, setNamed] = useState(false);
  const on = () => setNamed(true);
  return (
    <select {...rest} value={value}
      onPointerDown={on} onTouchStart={on} onKeyDown={on}
      onFocus={(e) => { on(); onFocus?.(e); }}
      onBlur={(e) => { setNamed(false); onBlur?.(e); }}
      onChange={(e) => { setNamed(false); onChange(e.target.value); }}>
      {dials.map((o, i) => <option key={`${i}-${o.value}`} value={o.value} data-n={o.name || undefined} data-en={o.en || undefined} data-iso={o.iso || undefined}>{named && o.name ? o.label : o.value}</option>)}
    </select>
  );
}
