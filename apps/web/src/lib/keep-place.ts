// The place on the page across a change of language. The header's language links draw the whole page again in the other
// language (i18n/routing.ts: the address is the same one), which began it at its very top. The link leaves a note in
// this tab of the heading being read (markPlace), and the page in its new language goes to the same heading, once
// (returnToPlace). The heading and not the exact line: no two languages take the same room. The words differ too, so a
// heading is known by its place: the nth of the nearest element with an id, or of the page or the footer.
const KEY = "mm-place";
/** A note older than this is another visit's: the switch never loaded, or opened elsewhere. */
export const PLACE_MS = 30_000;
/** A page read this little is still at its start, and stays there. */
const TOP = 120;
/** Under the header a heading is still seen from here down. */
const EDGE = 40;
const HOLD_MS = 4000;
/** What a visitor moves a page with. */
const MOVES = ["wheel", "touchstart", "touchmove", "pointerdown", "keydown"] as const;

type Note = { p: string; t: number; in: string; n: number };

/** The shut answer or section a heading is folded in, the outermost one; null when nothing hides it. */
function shut(h: Element): Element | null {
  let at: Element | null = null;
  for (let d = h.closest("summary") ? null : h.closest("details:not([open])"); d; d = d.parentElement?.closest("details:not([open])") ?? null) at = d;
  return at;
}

/** Notes the heading being read: the first one in the upper half of the screen, else the last one above it. */
export function markPlace(): void {
  try {
    sessionStorage.removeItem(KEY);
    if (window.scrollY < TOP) return;
    const line = window.innerHeight / 2;
    let head: Element | null = null;
    for (const h of Array.from(document.querySelectorAll("main :is(h1,h2,h3), footer :is(h1,h2,h3)"))) {
      if (!h.getClientRects().length || shut(h)) continue;
      const top = h.getBoundingClientRect().top;
      if (top <= line) head = h;
      if (top >= EDGE) break;
    }
    const own = head?.parentElement?.closest("[id]");
    const box = own?.closest("main, footer") ? own : head?.closest("main, footer");
    if (!head || !box) return;
    const note: Note = { p: location.pathname, t: Date.now(), in: box.id ? `#${CSS.escape(box.id)}` : box.tagName.toLowerCase(), n: Array.from(box.querySelectorAll("h1,h2,h3")).indexOf(head) };
    sessionStorage.setItem(KEY, JSON.stringify(note));
  } catch { /* no storage: the page begins at its top, as before */ }
}

/** Goes to the noted heading, once (to its section's row, where the section is shut again): as soon as it is there, and holds
 *  it while what stands above it still arrives, until the visitor moves or leaves the page or four seconds pass. The header calls it as it is first drawn in a language (SiteNav.tsx). */
export function returnToPlace(): void {
  let m: Note | null = null;
  try { m = JSON.parse(sessionStorage.getItem(KEY) ?? "null"); sessionStorage.removeItem(KEY); } catch { /* no storage, no note */ }
  if (!m || m.p !== location.pathname || Date.now() - m.t > PLACE_MS) return;
  // a new page begins at its top: one that is not there was moved by the visitor before this ran (an address with a #part, by itself)
  if (window.scrollY > 0 && !location.hash) return;
  const { p, in: where, n } = m, end = Date.now() + HOLD_MS;
  let on = true, y = -1, spot = 0;
  const off = () => { on = false; for (const e of MOVES) removeEventListener(e, off, true); };
  for (const e of MOVES) addEventListener(e, off, { capture: true, passive: true });
  const go = () => {
    if (!on) return;
    if (Date.now() > end || location.pathname !== p) { off(); return; }
    const h = document.querySelector(where)?.querySelectorAll("h1,h2,h3")[n];
    const to = h && (shut(h) ?? h);
    if (to?.getClientRects().length) {
      const now = to.getBoundingClientRect().top + window.scrollY;
      // the page was moved and nothing above the heading changed: the visitor's doing (a scroll bar, a tap on the status bar).
      // Not in the first second, when the page itself still begins at its top.
      if (y >= 0 && window.scrollY !== y && Math.abs(now - spot) < 1 && Date.now() > end - HOLD_MS + 1000) { off(); return; }
      to.scrollIntoView({ block: "start", behavior: "instant" });
      y = window.scrollY; spot = now;
    }
    requestAnimationFrame(go);
  };
  go();
}
