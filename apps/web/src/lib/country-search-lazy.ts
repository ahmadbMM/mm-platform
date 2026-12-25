// When the country pickers' search pop-up is fetched (components/site/CountrySearch.tsx): its code and the dial codes'
// list, 17 KB, rode in every page, and most pages have no such picker. Now they come when the keyboard or a finger first
// lands in a form that holds one, so they are there before the picker itself is reached; and a first tap (or key) on a
// picker that is quicker than they are is held - the browser's own list stays closed - and opens the pop-up as soon as
// they are in. When they cannot be fetched the browser's own list opens instead, from that tap on.
// Once they are in, the pop-up's own listeners (lib/country-search-shared.ts install) answer, and these stand aside.

/** The pop-up, installed (lib/country-search-shared.ts), as far as this file uses it. */
export type CountrySearch = { open(sel: HTMLSelectElement): void };

const isIso = (o: Element) => !!o.getAttribute("data-iso");
const isCode = (o: HTMLOptionElement) => !!o.getAttribute("data-cc") || /\+\d{1,4}\b/.test(o.value) || /\+\d{1,4}\b/.test(o.textContent ?? "") || (/^\d{1,4}$/.test(o.value) && isIso(o));
/** Whether the pop-up serves this element: its own rule (country-search.js kind), asked before its code is here. A list
 *  of twenty or more with Saudi Arabia among its first five, or nearly all of it dial codes or countries. */
export function isCountryPicker(el: Element | null | undefined): el is HTMLSelectElement {
  const s = el as HTMLSelectElement | null | undefined;
  if (!s || s.tagName !== "SELECT" || s.disabled || s.multiple || s.hasAttribute("data-no-search") || s.options.length < 20) return false;
  const all = Array.from(s.options), most = all.length - 2;
  return all.slice(0, 5).some((o) => o.value === "Saudi Arabia") || all.filter(isCode).length >= most || all.filter(isIso).length >= most;
}

/** A tap waits this long for the code; later than that the rider has moved on, and the next one opens it at once. */
const HOLD_MS = 4000;

/** Fetches the pop-up when it is about to be needed. `fetchIt` brings its code and installs it. */
export function searchOnDemand(doc: Document, fetchIt: () => Promise<CountrySearch>): () => void {
  let here = false, failed = false;
  let asked: Promise<CountrySearch | null> | null = null;
  const load = () => (asked ??= fetchIt().then((s) => { here = true; return s; }, () => { asked = null; failed = true; return null; }));
  const picker = (e: Event) => { const s = (e.target as Element | null)?.closest?.("select"); return isCountryPicker(s) ? s : null; };
  const open = (sel: HTMLSelectElement) => {
    const at = Date.now();
    void load().then((s) => {
      if (!sel.isConnected || Date.now() - at > HOLD_MS) return;
      if (s) s.open(sel);
      else try { sel.showPicker(); } catch { /* the next tap opens the browser's own list */ }
    });
  };

  // near: a field of a form with a picker in it, or a picker on its own
  const near = (e: Event) => {
    if (here) return;
    const t = e.target as Element | null;
    if (isCountryPicker(t) || Array.from((t?.closest?.("form") ?? doc).querySelectorAll("select")).some(isCountryPicker)) void load();
  };
  // a tap that is not a scroll, as the pop-up itself tells one: stopping its touchend keeps the phone's own list closed
  let tap: { sel: HTMLSelectElement; x: number; y: number } | null = null;
  const touchstart = (e: TouchEvent) => {
    const sel = here || failed ? null : picker(e);
    tap = sel && e.touches[0] ? { sel, x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    if (tap) void load();
  };
  const touchend = (e: TouchEvent) => {
    const t = tap, c = e.changedTouches[0];
    tap = null;
    if (!t || !c || failed || Math.abs(c.clientX - t.x) > 10 || Math.abs(c.clientY - t.y) > 10) return;
    e.preventDefault();
    open(t.sel);
  };
  const mousedown = (e: MouseEvent) => {
    const sel = here || failed || e.button !== 0 ? null : picker(e);
    if (sel) { e.preventDefault(); open(sel); }
  };
  const keydown = (e: KeyboardEvent) => {
    const sel = here || failed ? null : picker(e);
    if (sel && (e.key === "Enter" || e.key === " " || e.key === "F4" || (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp")))) { e.preventDefault(); open(sel); }
  };

  doc.addEventListener("focusin", near);
  doc.addEventListener("touchstart", touchstart, { capture: true, passive: true });
  doc.addEventListener("touchend", touchend, { capture: true, passive: false });
  doc.addEventListener("mousedown", mousedown, true);
  doc.addEventListener("keydown", keydown, true);
  return () => {
    doc.removeEventListener("focusin", near);
    doc.removeEventListener("touchstart", touchstart, true);
    doc.removeEventListener("touchend", touchend, true);
    doc.removeEventListener("mousedown", mousedown, true);
    doc.removeEventListener("keydown", keydown, true);
  };
}
