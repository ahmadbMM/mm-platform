import type { KeyboardEvent } from "react";

/** A language list drawn as an ARIA menu (role="menu" with menuitemradio items; the header's globe and
 *  bikes/LangToggle.tsx) answers the keys that role promises (full review 2026-12-24, web-a11y-8): Arrow Down and Up go
 *  to the next and the previous item and round the ends, Home and End to the first and the last. Tab still works. */
export function menuKeys(e: KeyboardEvent<HTMLElement>) {
  const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
  if (!step && e.key !== "Home" && e.key !== "End") return;
  const all = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitemradio"]'));
  if (!all.length) return;
  e.preventDefault();
  const at = all.indexOf(document.activeElement as HTMLElement);
  const to = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : at < 0 ? (step > 0 ? 0 : all.length - 1) : (at + step + all.length) % all.length;
  all[to].focus();
}

/** The menu just opened: the language in use takes the focus (else the first), so the arrows start from it. */
export function menuFocus(menu: HTMLElement | null) {
  (menu?.querySelector<HTMLElement>('[role="menuitemradio"][aria-checked="true"]') ?? menu?.querySelector<HTMLElement>('[role="menuitemradio"]'))?.focus({ preventScroll: true });
}
