import type { MouseEvent } from "react";

/** A tap on a modal dialog's backdrop: the click is the dialog's own AND lands outside its box. A dialog with padding
 *  is its own target in that padding and in the gaps between its parts too, and a tap there is not one outside
 *  (bug hunt 2026-11-18: the share picture's pop-up closed under a thumb aiming at its button). */
export function onBackdrop(e: MouseEvent<HTMLDialogElement>): boolean {
  if (e.target !== e.currentTarget) return false;
  const r = e.currentTarget.getBoundingClientRect();
  const out = (x: number, y: number) => x < r.left || x > r.right || y < r.top || y > r.bottom;
  // The press began there too: a drag that selects the text of a field and is let go outside the box is a click on the
  // dialog itself, and closing on it lost everything typed (full review 2026-12-24).
  if (press && (press.target !== e.currentTarget || !out(press.x, press.y))) return false;
  return out(e.clientX, e.clientY);
}

/** Where the last press began (its target and point), heard before any dialog's click. */
let press: { target: EventTarget | null; x: number; y: number } | null = null;
if (typeof document !== "undefined") {
  document.addEventListener("pointerdown", (e) => { press = { target: e.target, x: e.clientX, y: e.clientY }; }, true);
}
