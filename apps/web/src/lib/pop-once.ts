// One pop-up a visit (the lead, 2026-12-08, as the booking app's S._popOnce): once the collection's pop-up
// (components/merch/MerchPop.tsx) or a survey's (components/survey/SurveyPop.tsx) has been shown on this page load, the
// other waits for the next visit. Kept in the page's memory only: a reload or a later visit starts afresh, and the one
// that waited is not marked shown, so it shows then.
let shown = false;

/** Whether one of the once-only pop-ups has already been shown on this page load. */
export const popShown = () => shown;
/** One is being shown now. */
export const markPopShown = () => { shown = true; };

// Two pop-ups at once (full review 2026-12-24, web-components15-4). An account gate (.rg-gate: the rating, the waiver,
// the race question ...) mounts after its own loads, so one can come up over a once-only pop-up already open. It skips
// what the pop-up made inert, so the pop-up giving the page back as it closes would leave the page scrollable and
// focusable behind the gate.
const otherGate = (own: Element | null) => Array.from(document.querySelectorAll(".rg-gate")).some((g) => g !== own);

/** `fn` is called once when another pop-up comes up while `own` (this pop-up's .rg-gate) is open; returns the stop. */
export function onOtherGate(own: Element | null, fn: () => void): () => void {
  const mo = new MutationObserver(() => { if (otherGate(own)) { mo.disconnect(); fn(); } });
  mo.observe(document.body, { childList: true, subtree: true });
  return () => mo.disconnect();
}

/** A pop-up closing gives back what it made inert and the page's scroll lock: at once when no other pop-up is up
 *  (true), else once the last of them has gone (false: the focus stays with the pop-up that is up). */
export function releasePage(own: Element | null, made: Element[]): boolean {
  const free = () => { for (const sib of made) sib.removeAttribute("inert"); document.documentElement.classList.remove("rg-lock"); };
  if (!otherGate(own)) { free(); return true; }
  const mo = new MutationObserver(() => { if (!otherGate(own)) { mo.disconnect(); free(); } });
  mo.observe(document.body, { childList: true, subtree: true });
  return false;
}
