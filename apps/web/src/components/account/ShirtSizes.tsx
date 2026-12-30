"use client";

import "@/components/account/pop-styles";
import { SHIRT_SIZES, type ShirtSize } from "@/lib/shirt";

// The six sizes as buttons, one pressed (lib/shirt.ts): the same letters in every language, read left to right.
export default function ShirtSizes({ value, onPick, labelledBy, disabled, bad }: {
  value: ShirtSize | null; onPick: (s: ShirtSize) => void; labelledBy: string; disabled?: boolean; bad?: boolean;
}) {
  return (
    <div className={`sh-sizes${bad ? " sh-bad" : ""}`} role="group" aria-labelledby={labelledBy}>
      {SHIRT_SIZES.map((s) => (
        <button key={s} type="button" aria-pressed={value === s} disabled={disabled} onClick={() => onPick(s)}>{s}</button>
      ))}
    </div>
  );
}
